import type { RequestHandler } from './$types';
import { enableUser } from '@selvajs/server/users';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, noContent, requireParams } from '#lib/server/api/http.js';
import { userStatusDeps } from '#lib/server/admin/instanceAdmins.server.js';

/**
 * POST /api/admin/users/[id]/enable
 *
 * Lifts a disable. Revoked API tokens and a hand-set `instance_admin` stay gone; grants from
 * groups and IdP roles come back through the reconcile.
 */
export const POST: RequestHandler = apiRoute(
	'Failed to enable user',
	async ({ params, locals }) => {
		requireManageInstanceUsers(locals);
		const { id } = requireParams(params, 'id');

		const outcome = await enableUser(userStatusDeps(locals.log), locals.ctx!, id, {
			origin: 'admin'
		});
		switch (outcome.kind) {
			case 'ok':
				return noContent();
			case 'admin_target':
				return apiError(
					403,
					ApiErrorCode.FORBIDDEN,
					'Only a platform admin can enable someone whose role makes them an admin.'
				);
			case 'not_found':
				return apiError(404, ApiErrorCode.NOT_FOUND, 'User not found');
			case 'not_supported':
				return apiError(
					501,
					ApiErrorCode.INTERNAL,
					'Enabling users is not supported by this auth provider'
				);
		}
	}
);
