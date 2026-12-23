import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { z } from 'zod';
import {
	flag,
	getDefinitionMeta,
	getProjectProvider,
	getStorageProvider
} from '#lib/server/providers.server.js';
import { deleteProjectWithBlobs } from '@selvajs/server/projects';
import { requireInstanceAdmin } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, noContent, parseBody, requireParams } from '#lib/server/api/http.js';
import { slugify } from '@selvajs/platform';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import { reconcileDeps } from '#lib/server/provisioning.server.js';

const UpdatePlatformProjectBody = z
	.object({
		name: z.string().min(1).max(128).trim(),
		description: z.string().max(2000).nullish()
	})
	.partial();

async function loadPlatformProjectOr404(id: string) {
	if (!flag('ENABLE_PLATFORM_PROJECTS')) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');
	const project = await getProjectProvider().getProject(SYSTEM_CONTEXT, id);
	if (!project || project.visibility !== 'platform') {
		apiError(404, ApiErrorCode.NOT_FOUND, 'Platform project not found');
	}
	return project;
}

export const GET: RequestHandler = apiRoute(
	'Failed to load platform project',
	async ({ params, locals }) => {
		requireInstanceAdmin(locals);
		const { id } = requireParams(params, 'id');
		return json(await loadPlatformProjectOr404(id));
	}
);

export const PATCH: RequestHandler = apiRoute(
	'Failed to update platform project',
	async ({ params, request, locals }) => {
		requireInstanceAdmin(locals);
		const { id } = requireParams(params, 'id');

		await loadPlatformProjectOr404(id);
		const input = await parseBody(request, UpdatePlatformProjectBody);

		const patch: { name?: string; slug?: string; description?: string } = {};
		if (input.name !== undefined) {
			patch.name = input.name;
			// A name with no usable letters yields '', which keeps the current slug.
			const slug = slugify(input.name);
			if (slug) patch.slug = slug;
		}
		if (input.description !== undefined) {
			patch.description = input.description ?? undefined;
		}

		await getProjectProvider().updateProject(SYSTEM_CONTEXT, id, patch);
		return noContent();
	}
);

export const DELETE: RequestHandler = apiRoute(
	'Failed to delete platform project',
	async ({ params, locals }) => {
		requireInstanceAdmin(locals);
		const { id } = requireParams(params, 'id');

		await loadPlatformProjectOr404(id);
		await deleteProjectWithBlobs(
			{
				projects: getProjectProvider(),
				definitions: getDefinitionMeta(),
				storage: getStorageProvider(),
				provisioning: reconcileDeps(locals.log)
			},
			SYSTEM_CONTEXT,
			id
		);
		return noContent();
	}
);
