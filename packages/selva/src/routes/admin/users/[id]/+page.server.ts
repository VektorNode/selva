import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { AuthUser, PlatformPermission } from '@selvajs/platform';
import type { UserAccess } from '@selvajs/server/organizations';
import {
	getAuthProvider,
	getLogger,
	getPermissionStore,
	getUserProfileStore
} from '#lib/server/providers.server.js';
import { assertManageInstanceUsers } from '#lib/server/access.server.js';
import { loadUserAccess } from '#lib/server/admin/userAccess.server.js';
import { loadEditableOrg } from '#lib/server/admin/orgPeople.server.js';

export interface UserDetail extends AuthUser {
	displayName?: string;
	platformPermissions: PlatformPermission[];
}

export const load: PageServerLoad = async ({ locals, params }) => {
	assertManageInstanceUsers(locals);
	const ctx = locals.ctx!;
	const userId = params.id;

	const authUser = await getAuthProvider().getUser(userId);
	if (!authUser) error(404, 'User not found');

	const [profiles, platformPermissions, access, editableOrg, otherAdmins] = await Promise.all([
		getUserProfileStore().getProfiles(ctx, [userId]),
		getPermissionStore().getFor(ctx, userId),
		loadUserAccess(ctx.userId, userId),
		loadEditableOrg(ctx).catch(() => null),
		// Null means "unknown": the UI then doesn't lock, and the server still
		// refuses a removal that would leave no admin (409).
		getPermissionStore()
			.countInstanceAdminsExcluding(ctx, userId)
			.catch((err: unknown): number | null => {
				getLogger().warn('Failed to count instance admins for the user detail page', {
					actorId: ctx.userId,
					userId,
					error: err instanceof Error ? err.message : String(err)
				});
				return null;
			})
	]);

	// Header-auth carries the IdP name on the identity's metadata; the profile
	// only has a value once the user sets one.
	const metadataDisplayName =
		typeof authUser.metadata?.displayName === 'string' ? authUser.metadata.displayName : undefined;

	const user: UserDetail = {
		...authUser,
		displayName: profiles[0]?.displayName ?? metadataDisplayName,
		platformPermissions
	};

	const soleInstanceAdmin =
		otherAdmins === 0 && !authUser.disabled && platformPermissions.includes('instance_admin');

	return {
		user,
		access: access satisfies UserAccess,
		soleInstanceAdmin,
		isPlatformAdmin: ctx.platformPermissions.includes('instance_admin'),
		isSelf: ctx.userId === userId,
		actorUserId: ctx.userId,
		editableOrg
	};
};
