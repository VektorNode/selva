import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { z } from 'zod';
import { refreshFromDirectory } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, parseBody } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { failDirectory, requireDirectory } from '#lib/server/admin/directory.server.js';

const RefreshBody = z.object({ groupExternalId: z.string().min(1).optional() });

/** POST /api/admin/directory/refresh: read the linked groups now, with the caller's token. */
export const POST: RequestHandler = apiRoute(
	'Failed to refresh from the directory',
	async ({ request, locals }) => {
		requireManageInstanceUsers(locals);
		requireDirectory();
		const { groupExternalId } = await parseBody(request, RefreshBody);

		const outcome = await refreshFromDirectory(signInDeps(locals.log), locals.ctx!, {
			groupExternalId
		});
		switch (outcome.kind) {
			case 'done': {
				const { kind: _kind, ...result } = outcome;
				return json(result);
			}
			case 'token_required':
				return failDirectory('token_required');
			case 'busy':
				return apiError(409, ApiErrorCode.CONFLICT, 'A refresh is already running.');
			case 'not_found':
				return apiError(404, ApiErrorCode.NOT_FOUND, 'That group is not linked.');
		}
	}
);
