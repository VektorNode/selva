import type { RequestHandler } from './$types';
import { unlinkDirectoryGroup } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, noContent, requireParams } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { requireDirectory } from '#lib/server/admin/directory.server.js';

/** DELETE /api/admin/directory/groups/[externalId]: unlink, once no Selva group follows it. */
export const DELETE: RequestHandler = apiRoute(
	'Failed to unlink the directory group',
	async ({ params, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const { externalId } = requireParams(params, 'externalId');

		const outcome = await unlinkDirectoryGroup(
			signInDeps(locals.log),
			directory,
			locals.ctx!,
			externalId
		);
		switch (outcome.kind) {
			case 'ok':
				return noContent();
			case 'not_found':
				return apiError(404, ApiErrorCode.NOT_FOUND, 'That group is not linked.');
			case 'referenced':
				return apiError(
					409,
					ApiErrorCode.CONFLICT,
					`${outcome.count} Selva group(s) still follow this group. Unlink them first.`
				);
		}
	}
);
