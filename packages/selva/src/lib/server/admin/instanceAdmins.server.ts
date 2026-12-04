import type { ILogger, PlatformPermission, RequestContext } from '@selvajs/platform';
import { hasPermission } from '@selvajs/platform';
import { withSoleOwnerGuard as guardSoleOwner, type UserStatusDeps } from '@selvajs/server/users';
import {
	getAuthProvider,
	getEventSink,
	getOrganizationProvider,
	getPermissionStore,
	providers
} from '../providers.server.js';
import { apiTokenResolutions } from '../apiTokens/token.server.js';
import { reconcileDeps } from '../provisioning.server.js';
import { reconcileProvisionedAccess } from '@selvajs/server/provisioning';
import { apiError, ApiErrorCode } from '../api-errors.js';

/**
 * Shared preconditions for the two routes that remove an instance admin's
 * access — `DELETE /api/admin/users/[id]` and its `disable` sibling. Both used
 * to carry their own copy; the copies agreed, which is exactly how they would
 * have drifted.
 *
 * `verb` is spliced into the 409 message ("Cannot delete/disable the last…").
 */
export async function requireCanRemoveInstanceAdmin(
	ctx: RequestContext,
	targetUserId: string,
	verb: 'delete' | 'disable'
): Promise<{ targetIsAdmin: boolean }> {
	const targetPerms = await getPermissionStore().getFor(ctx, targetUserId);
	const targetIsAdmin = targetPerms.includes('instance_admin');
	if (!targetIsAdmin) return { targetIsAdmin };

	// Same rationale as PATCH /api/admin/users/[id]: removing an admin's access
	// is a platform-scope permission change, so `manage_instance_users` alone
	// must not authorize it — otherwise an org admin holding that permission
	// could remove the admins above them.
	if (!hasPermission(ctx, 'instance_admin')) {
		apiError(
			403,
			ApiErrorCode.FORBIDDEN,
			`Only a platform admin can ${verb} another platform admin.`
		);
	}

	const others = await getPermissionStore().countInstanceAdminsExcluding(ctx, targetUserId);
	if (others === 0) {
		apiError(
			409,
			ApiErrorCode.CONFLICT,
			`Cannot ${verb} the last instance admin. Promote another user to instance admin first.`
		);
	}

	return { targetIsAdmin };
}

/**
 * A disabled admin counts as an admin but cannot sign in. The last enabled admin
 * could then be removed, `/setup` would stay closed, and no endpoint re-enables a
 * user, which locks the instance.
 */
export async function requireEnabledToBecomeAdmin(
	targetUserId: string,
	next: readonly PlatformPermission[],
	existing: readonly PlatformPermission[]
): Promise<void> {
	if (!next.includes('instance_admin') || existing.includes('instance_admin')) return;
	const target = await getAuthProvider().getUser(targetUserId);
	if (target?.disabled) {
		apiError(409, ApiErrorCode.CONFLICT, 'A disabled user cannot become an instance admin.');
	}
}

/** 409 when the target is any org's only usable owner; see `withSoleOwnerGuard` in the core. */
export async function withSoleOwnerGuard<T>(
	targetUserId: string,
	run: () => Promise<T>
): Promise<T> {
	const guarded = await guardSoleOwner(
		{ orgs: getOrganizationProvider(), auth: getAuthProvider() },
		targetUserId,
		run
	);
	if (!guarded.ok) apiError(409, ApiErrorCode.CONFLICT, soleOwnerMessage(guarded.orgName));
	return guarded.value;
}

export function soleOwnerMessage(orgName: string): string {
	return `This user is the only owner of ${orgName}. Make someone else an owner, or delete the organization first.`;
}

/** What the disable and enable cores need, wired from this app's providers. */
export function userStatusDeps(log: ILogger): UserStatusDeps {
	const auth = getAuthProvider();
	return {
		auth,
		permissions: getPermissionStore(),
		orgs: getOrganizationProvider(),
		apiTokens: providers.data.apiTokens,
		events: getEventSink(),
		tokenCache: apiTokenResolutions,
		log,
		directory: auth.directory,
		reconcile: (userId) => reconcileProvisionedAccess(reconcileDeps(log), userId)
	};
}
