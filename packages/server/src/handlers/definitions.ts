/**
 * Definition handlers: the collection, one definition's detail and metadata,
 * its live schema, cover image, and the publish channel.
 *
 * Solve and the two compute routes stay unwrapped deliberately — they stream
 * and mark their own metrics, which the `ApiResponse` envelope does not model.
 */

import { randomUUID } from 'node:crypto';
import {
	apiError,
	ApiErrorCode,
	assertScope,
	collection,
	created,
	CreateDefinitionFields,
	DefinitionImageFields,
	formText,
	noContent,
	parseBody,
	parseDefinitionListOptions,
	parseParam,
	PublishVersionBodySchema,
	readForm,
	requireCaller,
	requireUpload,
	throwZodError,
	UpdateDefinitionBodySchema
} from '../api/index.js';
import type {
	ApiHandler,
	CreateDefinitionResponse,
	DefinitionImageResponse,
	DefinitionListItem,
	DefinitionResponse,
	PageResponse,
	PublishDefinitionResponse,
	UploadForm,
	VersionSummary
} from '../api/index.js';
import {
	definitionPaths,
	toDefinitionListItem,
	toSourceDocumentId,
	type DefinitionStatus
} from '@selvajs/platform';
import { CreateDefinitionInputSchema, GuidSchema } from '@selvajs/platform/definitions';
import type { DefinitionVersion } from '@selvajs/platform';
import type { UISchema } from '@selvajs/schemas';
import { requireCanCreateDefinition, requireEditableDefinition } from '../access/index.js';
import { COVER_IMAGE_CONTENT_TYPES, GH_EXTENSIONS } from '@selvajs/platform';
import { resolveServerForOrg } from '../compute/index.js';
import {
	extractSchemaForUpload,
	getVisibleDefinition,
	listEditableDefinitionsByDocument,
	listVisibleDefinitions,
	loadVisibleDefinition,
	loadVisibleVersion,
	mayUploadToDefinition,
	resolveAccessibleProjects
} from '../definitions/index.js';
import { definitionService } from './services.js';
import { guardPlugins } from './definitionVersions.js';

const LISTABLE_STATUSES: DefinitionStatus[] = ['draft', 'published', 'archived'];

/**
 * Definitions the caller can view. Visibility is resolved into the query via
 * `projectIds`, so `limit`/`nextCursor` describe the filtered set.
 *
 * `?documentId=<guid>` narrows to definitions uploaded from that Grasshopper
 * document which the caller can upload a new version of.
 */
export const listDefinitions: ApiHandler<PageResponse<DefinitionListItem>> = async (req) => {
	const { ctx } = requireCaller(req);

	const documentParam = req.url.searchParams.get('documentId');
	const documentId = documentParam === null ? null : toSourceDocumentId(documentParam);
	if (documentParam !== null && !documentId) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'documentId must be a GUID');
	}

	const statusParam = req.url.searchParams.get('status');
	if (statusParam && !LISTABLE_STATUSES.includes(statusParam as DefinitionStatus)) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`status must be one of: ${LISTABLE_STATUSES.join(', ')}`
		);
	}

	const opts = {
		...parseDefinitionListOptions(req.url),
		projectId: req.url.searchParams.get('projectId') ?? undefined,
		statuses: statusParam ? [statusParam as DefinitionStatus] : undefined
	};
	const page = documentId
		? await listEditableDefinitionsByDocument(ctx, documentId, opts, req.deps)
		: await listVisibleDefinitions(ctx, opts, req.deps);
	return collection({ items: page.items.map(toDefinitionListItem), nextCursor: page.nextCursor });
};

function parseTags(raw: string | undefined): string[] | undefined {
	if (!raw) return undefined;
	const tags = raw
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);
	return tags.length ? tags : undefined;
}

const COVER_IMAGE_TYPES = {
	allowed: new Set(Object.values(COVER_IMAGE_CONTENT_TYPES)),
	message: 'Unsupported image type. Allowed: PNG, JPEG, WebP, GIF'
};

function requireCoverImage(form: UploadForm<'image'>, maxBytes: number): File {
	return requireUpload(form, 'image', { maxBytes, contentTypes: COVER_IMAGE_TYPES, label: 'Image' })
		.file;
}

/** Create a definition — metadata and the Grasshopper file in one request. */
export const createDefinition: ApiHandler<CreateDefinitionResponse> = async (req) => {
	const { ctx, user } = requireCaller(req);
	const form = await readForm(req.request, CreateDefinitionFields);

	const { file, extension } = requireUpload(form, 'file', {
		maxBytes: req.deps.uploadLimits.maxDefinitionFileSize,
		extensions: GH_EXTENSIONS,
		label: 'Grasshopper (.gh or .ghx) file'
	});

	// Checked before anything is written, like the file itself.
	const imageField = form.get('image');
	const imageFile =
		imageField instanceof File && imageField.size > 0
			? requireCoverImage(form, req.deps.uploadLimits.maxImageFileSize)
			: undefined;

	let projectId = formText(form, 'projectId');
	if (!projectId) {
		// The fallback picks a project on the caller's behalf, so it must pick
		// from what the caller can already see. `listProjects` ignores its ctx on
		// the local provider, which would let the pick land on a `private`
		// project the caller is not a member of — and on an `autoJoinOnUpload`
		// project `requireCanCreateDefinition` then allows the write, so the
		// upload succeeds into a project the caller never named.
		if (!ctx.actingOrgId) apiError(400, ApiErrorCode.VALIDATION_FAILED, 'No active organization');
		const { projects } = await resolveAccessibleProjects(ctx, req.deps);
		const fallback = projects.find((p) => p.orgId === ctx.actingOrgId);
		if (!fallback) {
			apiError(400, ApiErrorCode.VALIDATION_FAILED, 'No accessible project — pass projectId.');
		}
		projectId = fallback.id;
	}

	const { project } = await requireCanCreateDefinition(req, projectId);

	// Not `parseBody` — the fields arrive as multipart, not JSON, so they are
	// assembled here and validated by the same schema.
	const parsed = CreateDefinitionInputSchema.safeParse({
		displayName: formText(form, 'displayName'),
		description: formText(form, 'description'),
		category: formText(form, 'category'),
		coverImage: formText(form, 'coverImage'),
		tags: parseTags(formText(form, 'tags')),
		projectId,
		computeServerId: formText(form, 'computeServerId')
	});
	if (!parsed.success) throwZodError(parsed.error);

	const guid = randomUUID();
	const fileData = new Uint8Array(await file.arrayBuffer());

	// Validate-and-cache gate: extract the schema from compute BEFORE any
	// write, so compute being down or the file having no Schema output rejects
	// the upload with nothing persisted.
	const server = await resolveServerForOrg(ctx, project.orgId, req.deps.computeServer, {
		definitionPin: parsed.data.computeServerId ?? null
	});
	const { schema, inventory, savedValues, savedValuesLater } = await extractSchemaForUpload(
		fileData,
		server
	);
	guardPlugins(inventory, formText(form, 'acceptMissingPlugins') === 'true');

	const service = definitionService(req.deps);
	const { record, version } = await service.create(
		ctx,
		{
			guid,
			projectId: parsed.data.projectId,
			ownerId: user.id,
			fileExt: extension.slice(1) as 'gh' | 'ghx',
			originalFilename: file.name,
			computeServerId: parsed.data.computeServerId,
			displayName: parsed.data.displayName.trim(),
			description: parsed.data.description,
			category: parsed.data.category,
			tags: parsed.data.tags,
			coverImage: parsed.data.coverImage
		},
		fileData,
		schema,
		inventory,
		savedValues ?? savedValuesLater
	);

	let coverImage = record.coverImage;
	if (imageFile) {
		try {
			coverImage = await service.saveCoverImage(
				ctx,
				guid,
				new Uint8Array(await imageFile.arrayBuffer())
			);
		} catch (err) {
			// A failed request must leave nothing behind: the client's retry would
			// create a second definition next to this one.
			await service.delete(ctx, guid);
			throw err;
		}
	}

	const { inventory: _inventory, ...listed } = version;
	return created({ guid, version: listed, coverImage });
};

/** `schema` is a large blob, served on demand by `/versions/{versionId}/schema`. */
function versionSummary(v: DefinitionVersion): VersionSummary {
	return {
		id: v.id,
		versionNumber: v.versionNumber,
		uploadedAt: v.uploadedAt,
		uploadedBy: v.uploadedBy,
		changeNote: v.changeNote
	};
}

/**
 * The record plus its live and draft version summaries. `canEdit` says whether
 * the caller can upload a version and make one live, scope included for a key.
 */
export const getDefinition: ApiHandler<DefinitionResponse> = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx } = requireCaller(req);

	const visible = await loadVisibleDefinition(ctx, guid, req.deps);
	if (!visible) apiError(404, ApiErrorCode.NOT_FOUND, 'Definition not found');
	const { record } = visible;

	const meta = req.deps.definitionMeta;
	const [liveVersion, draftVersion] = await Promise.all([
		record.liveVersionId ? meta.getVersion(ctx, record.liveVersionId) : null,
		record.draftVersionId ? meta.getVersion(ctx, record.draftVersionId) : null
	]);

	return {
		body: {
			...record,
			sourceDocumentId: record.sourceDocumentId ?? null,
			canEdit: mayUploadToDefinition(ctx, visible, req.deps),
			liveVersion: liveVersion ? versionSummary(liveVersion) : null,
			draftVersion: draftVersion ? versionSummary(draftVersion) : null
		}
	};
};

/** Soft-delete the definition; versions and blobs are wiped with it. */
export const deleteDefinition: ApiHandler = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx } = await requireEditableDefinition(req, guid);

	await definitionService(req.deps).delete(ctx, guid);
	return noContent();
};

/** Metadata only. New versions POST to `/versions`. */
export const updateDefinition: ApiHandler = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx, record } = await requireEditableDefinition(req, guid);
	const patch = await parseBody(req.request, UpdateDefinitionBodySchema);
	// Moving needs the same rights on the destination as uploading there, and a
	// key scoped to the source project must not carry the definition out of it.
	if (patch.projectId && patch.projectId !== record.projectId) {
		assertScope(ctx, 'write', { projectId: patch.projectId });
		await requireCanCreateDefinition(req, patch.projectId);
	}

	await definitionService(req.deps).updateMeta(ctx, guid, patch);
	return noContent();
};

/**
 * Convenience alias for the live version's schema — the call a client makes
 * before solving. The canonical location is `/versions/{versionId}/schema`;
 * this resolves the `live` pointer for you.
 */
export const getDefinitionSchema: ApiHandler<UISchema> = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx } = requireCaller(req);

	const record = await getVisibleDefinition(ctx, guid, req.deps);
	if (!record) apiError(404, ApiErrorCode.NOT_FOUND, 'Definition not found');
	if (!record.liveVersionId) {
		apiError(404, ApiErrorCode.NOT_FOUND, 'This definition has no published version');
	}

	const version = await loadVisibleVersion(ctx, guid, record.liveVersionId, req.deps);
	if (!version?.schema) {
		apiError(404, ApiErrorCode.NOT_FOUND, 'No schema cached for the live version');
	}
	return { body: version.schema };
};

/**
 * Advance the live channel. Body `{ versionId? }` targets a specific version
 * (rollback or forward-roll); omit it to promote the current draft.
 */
export const publishDefinition: ApiHandler<PublishDefinitionResponse> = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { versionId } = await parseBody(req.request, PublishVersionBodySchema, { missingAs: {} });

	const { ctx } = await requireEditableDefinition(req, guid);
	return { body: { version: await definitionService(req.deps).publish(ctx, guid, versionId) } };
};

/** Upload a cover image. */
export const uploadDefinitionImage: ApiHandler<DefinitionImageResponse> = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx } = await requireEditableDefinition(req, guid);

	const file = requireCoverImage(
		await readForm(req.request, DefinitionImageFields),
		req.deps.uploadLimits.maxImageFileSize
	);

	const data = new Uint8Array(await file.arrayBuffer());
	return {
		body: { coverImage: await definitionService(req.deps).saveCoverImage(ctx, guid, data) }
	};
};

/** The cover image's bytes, by the same visibility rule as the definition. */
export const getDefinitionImage: ApiHandler = async (req) => {
	const guid = parseParam(req.params.guid, GuidSchema, 'GUID');
	const { ctx } = requireCaller(req);

	const record = await getVisibleDefinition(ctx, guid, req.deps);
	if (!record) apiError(404, ApiErrorCode.NOT_FOUND, 'Definition not found');
	const bytes = record.coverImage ? await req.deps.storage.get(definitionPaths.image(guid)) : null;
	if (!bytes) apiError(404, ApiErrorCode.NOT_FOUND, 'This definition has no cover image');

	return new Response(Buffer.from(bytes), {
		headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=60' }
	});
};
