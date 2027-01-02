/**
 * What a solve runs on, and whether this caller may run it: the definition, its version, its
 * inputs and the compute server.
 *
 * **Share-token resolution stays outside, in the route.** The caller hands in an already-decided
 * `SolveAccess`; the definition-addressed route only ever constructs the `user` variant, so it
 * cannot inherit the anonymous branch by accident. A token lookup here would silently give it one.
 */

import { isHttpError } from '@sveltejs/kit';
import { GuidSchema } from '@selvajs/platform';
import type { ComputeServerConfig, RequestContext, ShareLink } from '@selvajs/platform';
import type { UISchema } from '@selvajs/schemas';
import { assertScope, isApiError } from '@selvajs/server/api';
import { applySavedValues, savedValuesFromRecord } from '@selvajs/server/definitions';
import { renderThrown } from '@selvajs/server/logging';
import {
	postedServerSourcedIds,
	solveInputsFromSchema,
	type ByteCacheRef,
	type SolveDefinition,
	type SolveInput
} from '@selvajs/solve/server';
import { requireCanSolve, requireCanEditDefinition, scoped } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { engine } from '#lib/server/compute/engine.server.js';
import { loadRemoteDefinition } from '#lib/server/compute/remoteDefinition.server.js';
import { flag, getStorageProvider, providers } from '#lib/server/providers.server.js';
import { serverResolver } from './serverResolver.server';

export type SolveChannel = 'live' | 'draft';

/**
 * Who is solving, and under whose authority.
 *
 * `user` — a logged-in caller; the per-definition access rules run.
 * `share` — a share-link token; the token already encodes the grant, so the
 * rules are skipped and the link's solve cap is charged instead.
 */
export type SolveAccess =
	| { kind: 'user'; ctx: RequestContext; rateLimitKey: string }
	| { kind: 'share'; ctx: RequestContext; link: ShareLink; rateLimitKey: string };

/** The part of `App.Locals` a solve reads. */
export type SolveLocals = Pick<App.Locals, 'log' | 'providers' | 'user' | 'ctx'>;

/** Ends a named phase of the solve, for the debug breakdown and `Server-Timing`. */
export type MarkPhase = (label: string) => void;

export interface SolveTarget {
	/** Null for a remote URL, which has no record, version or org. */
	guid: string | null;
	versionId: string | null;
	orgId: string | null;
	/**
	 * A stored definition solves by reference: a byte-cache ref whose bytes the scheduler loads
	 * ONLY when an upload is unavoidable (pointer-known re-solves move zero bytes). A remote one
	 * carries the fetched bytes.
	 */
	definitionSource: SolveDefinition;
	/** Names a remote definition for coalescing; a stored one is named by its ref's key. */
	definitionKey: string | undefined;
	schema: UISchema | undefined;
	/** Set for a stored version without a schema: where to read one from. */
	schemaMissingFrom: { versionId: string; ref: ByteCacheRef } | null;
	/** Null until a missing schema has been read: they can't be checked without it. */
	inputs: SolveInput[] | null;
	/** Not awaited yet: a share link is charged before a missing server can refuse the solve. */
	computeServer: Promise<ComputeServerConfig>;
}

export interface SolveTargetRequest {
	access: SolveAccess;
	/** From {@link parseDefinitionUrl}; null for a remote URL. */
	guid: string | null;
	definitionUrl: string;
	channel: SolveChannel;
	/** Explicit version pick; editor-only, never share-token accessible. */
	versionId: string | null;
	/** See `SolveParams.inputs`. */
	inputs?: unknown;
	values: Record<string, unknown>;
	/** See `SolveParams.concealAccessFailure`. */
	concealAccessFailure: boolean;
	locals: SolveLocals;
	mark: MarkPhase;
}

/** The guid of a `local:` URL, or null for a remote one this instance allows. Reads nothing. */
export function parseDefinitionUrl(definitionUrl: string): string | null {
	if (!definitionUrl.startsWith('local:')) {
		if (!flag('ALLOW_REMOTE_DEFINITIONS')) {
			apiError(403, ApiErrorCode.FORBIDDEN, 'Remote definitions are disabled on this instance.');
		}
		return null;
	}
	const guid = GuidSchema.safeParse(definitionUrl.substring(6));
	if (!guid.success) apiError(404, ApiErrorCode.NOT_FOUND, 'Definition not found.');
	return guid.data;
}

/** Throws the HTTP error for every refusal. */
export function resolveSolveTarget(request: SolveTargetRequest): Promise<SolveTarget> {
	return request.guid ? resolveStored(request, request.guid) : resolveRemote(request);
}

async function resolveStored(request: SolveTargetRequest, guid: string): Promise<SolveTarget> {
	const { access, channel, versionId: explicitVersionId, values, locals, mark } = request;
	const { ctx } = access;

	let record;
	try {
		record = await providers.data.definitions.get(ctx, guid);
	} catch (err) {
		locals.log.error('Failed to load local definition', {
			component: 'API/Compute',
			guid,
			err: renderThrown(err)
		});
		apiError(404, ApiErrorCode.NOT_FOUND, `Definition '${guid}' not found`);
	}
	if (!record) apiError(404, ApiErrorCode.NOT_FOUND, `Definition '${guid}' not found`);
	mark('defRecord');

	// The version and the server need only the record and its project, so they are read
	// while access is checked, and awaited only after it: a caller refused access
	// learns nothing from a missing version or server.
	const versionId =
		explicitVersionId ?? (channel === 'live' ? record.liveVersionId : record.draftVersionId);
	const pendingVersion = versionId ? providers.data.definitions.getVersion(ctx, versionId) : null;
	pendingVersion?.catch(() => {});
	const project = await providers.data.projects.getProject(ctx, record.projectId);
	const orgId = project?.orgId ?? null;
	const computeServer = lookUpServer(request, orgId, record.computeServerId ?? null);
	mark('project');

	// The token of a share link already encodes the grant.
	if (access.kind === 'user') {
		try {
			assertScope(ctx, 'solve', { projectId: record.projectId, definitionId: guid });
			if (channel === 'draft' || explicitVersionId) {
				await requireCanEditDefinition(scoped(locals), record.projectId, guid, {
					project,
					definition: record
				});
			} else {
				await requireCanSolve(scoped(locals), record.projectId, project ?? undefined);
			}
		} catch (err) {
			// The guards raise `ApiError`, but `requireCanEditDefinition` may still
			// surface an `HttpError` — matching only one shape would let the
			// other's 403 leak through, confirming a guid the caller can't reach.
			const status = isApiError(err) ? err.status : isHttpError(err) ? err.status : undefined;
			if (request.concealAccessFailure && status === 403) {
				apiError(404, ApiErrorCode.NOT_FOUND, `Definition '${guid}' not found`);
			}
			throw err;
		}
	}
	mark('access');

	if (!versionId || !pendingVersion) {
		apiError(404, ApiErrorCode.NOT_FOUND, `Definition '${guid}' has no ${channel} version yet`);
	}
	const version = await pendingVersion;
	if (!version || version.definitionId !== guid) {
		apiError(404, ApiErrorCode.NOT_FOUND, `Definition '${guid}' version is missing`);
	}
	// An input the caller leaves out solves on its default. When an upload answers before Compute
	// has read the file's saved values, they are stored beside the schema, not in it.
	const schema =
		version.schema && version.savedValues
			? applySavedValues(version.schema, savedValuesFromRecord(version.savedValues))
			: version.schema;
	mark('version');

	// Keyed on the immutable version id, NEVER the fileKey — a
	// delete-latest-then-reupload can reuse a fileKey for different content.
	// A missing blob surfaces at solve time (compute_error → 500) rather than
	// an upfront 404, since it's no longer read eagerly here.
	const ref = engine.definitionRef(version.id, async () => {
		const bytes = await getStorageProvider().get(version.fileKey);
		if (!bytes) throw new Error(`Version blob missing: ${version.fileKey}`);
		return bytes;
	});
	mark('blob');

	return {
		guid,
		versionId: version.id,
		orgId,
		definitionSource: ref,
		definitionKey: undefined,
		schema,
		schemaMissingFrom: schema ? null : { versionId: version.id, ref },
		inputs: schema ? admitSolveInputs(solveInputsFromSchema(schema), values) : null,
		computeServer
	};
}

async function resolveRemote(request: SolveTargetRequest): Promise<SolveTarget> {
	const { access, definitionUrl, values, locals, mark } = request;
	// A remote URL names no project, so only an org-wide key may solve it.
	assertScope(access.ctx, 'solve');
	const inputs = readRemoteInputs(request.inputs);
	let definitionSource: SolveDefinition;
	try {
		definitionSource = await loadRemoteDefinition(definitionUrl);
	} catch (err) {
		locals.log.error('Failed to fetch remote definition', {
			component: 'API/Compute',
			definitionUrl,
			err: renderThrown(err)
		});
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'Failed to load definition.');
	}
	mark('remoteDef');

	return {
		guid: null,
		versionId: null,
		orgId: null,
		definitionSource,
		definitionKey: definitionUrl,
		schema: undefined,
		schemaMissingFrom: null,
		inputs: admitSolveInputs(inputs, values),
		computeServer: lookUpServer(request, null, null)
	};
}

function lookUpServer(
	{ access, locals }: SolveTargetRequest,
	orgId: string | null,
	definitionPin: string | null
): Promise<ComputeServerConfig> {
	const server = serverResolver.resolve(access.ctx, orgId, locals.providers.data.computeServer, {
		definitionPin
	});
	// A refusal before anyone awaits it must not surface as an unhandled rejection.
	server.catch(() => {});
	return server;
}

function readRemoteInputs(inputs: unknown): SolveInput[] {
	const valid =
		Array.isArray(inputs) &&
		inputs.every(
			(input) =>
				typeof input === 'object' &&
				input !== null &&
				typeof (input as SolveInput).id === 'string' &&
				typeof (input as SolveInput).nickname === 'string'
		);
	if (!valid) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			'A remote definitionUrl needs inputs: a list of { id, nickname, paramType }.'
		);
	}
	return inputs as SolveInput[];
}

/** `inputs` unchanged, unless `values` posts one that only the server may fill. */
export function admitSolveInputs(
	inputs: SolveInput[],
	values: Record<string, unknown>
): SolveInput[] {
	const serverOnly = postedServerSourcedIds(inputs, values);
	if (serverOnly.length > 0) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`These inputs are filled on the server and may not be posted in values: ${serverOnly.join(', ')}.`
		);
	}
	return inputs;
}
