import type { RequestHandler } from './$types';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, noContent, requireParams } from '#lib/server/api/http.js';
import { disableUser } from '@selvajs/server/users';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { soleOwnerMessage, userStatusDeps } from '#lib/server/admin/instanceAdmins.server.js';

/**
 * POST /api/admin/users/[id]/disable
 *
 * docs/contributing/permissions.md §10 — disable preserves identity and attribution. The §2
 * sole-`instance_admin` invariant is enforced by `disableUser` BEFORE the auth provider
 * disables, by consulting `IPlatformPermissionStore.countInstanceAdminsExcluding`. Auth
 * providers don't own Selva-specific authorization.
 *
 * Cutoff is not instant on every provider, and this route cannot make it so:
 * `sessionRefresh.revokeSession` takes the target's session token, which an
 * admin disabling someone else does not hold. Local and header-auth re-read the
 * user each request, so they cut off on the next one. Supabase keeps accepting
 * an already-issued access token until `revalidateMs` (default 60s) — but its
 * `refreshSession` rejects disabled users, so nothing new can be minted and the
 * window is bounded by the access token's own lifetime, not the 30-day refresh
 * token.
 */
export const POST: RequestHandler = apiRoute(
	'Failed to disable user',
	async ({ params, locals }) => {
		requireManageInstanceUsers(locals);
		const { id } = requireParams(params, 'id');

		const outcome = await disableUser(userStatusDeps(locals.log), locals.ctx!, id, {
			origin: 'admin'
		});
		switch (outcome.kind) {
			case 'ok':
				return noContent();
			case 'admin_target':
				return apiError(
					403,
					ApiErrorCode.FORBIDDEN,
					'Only a platform admin can disable another platform admin.'
				);
			case 'last_admin':
				return apiError(
					409,
					ApiErrorCode.CONFLICT,
					'Cannot disable the last instance admin. Promote another user to instance admin first.'
				);
			case 'sole_owner':
				return apiError(409, ApiErrorCode.CONFLICT, soleOwnerMessage(outcome.orgName));
			case 'not_found':
				return apiError(404, ApiErrorCode.NOT_FOUND, 'User not found');
			case 'not_supported':
				return apiError(
					501,
					ApiErrorCode.INTERNAL,
					'Disabling users is not supported by this auth provider'
				);
		}
	}
);
