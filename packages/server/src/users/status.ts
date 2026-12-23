import type {
	IApiTokenStore,
	IAuthProvider,
	IDirectory,
	IEventSink,
	ILogger,
	IOrgStore,
	IPlatformPermissionStore,
	RequestContext
} from '@selvajs/platform';
import { actorFrom, hasPermission } from '@selvajs/platform';
import type { ApiTokenResolutionCache } from '../http/api-token.js';
import { revokeUserApiTokens } from '../handlers/apiTokens.js';
import { setPlatformPermissions } from './permissions.js';
import { withSoleOwnerGuard } from './sole-owner.js';

export interface UserStatusDeps {
	auth: IAuthProvider;
	permissions: IPlatformPermissionStore;
	orgs: IOrgStore;
	apiTokens?: IApiTokenStore;
	events: IEventSink;
	tokenCache?: ApiTokenResolutionCache;
	log: ILogger;
	/** Wired only when the provider has a directory, to record who disabled. */
	directory?: IDirectory;
	reconcile?: (userId: string) => Promise<unknown>;
}

export type DisableOutcome =
	| { kind: 'ok' }
	| { kind: 'not_found' | 'not_supported' }
	/** Target holds instance_admin and the actor doesn't. */
	| { kind: 'admin_target' }
	| { kind: 'last_admin' }
	| { kind: 'sole_owner'; orgId: string; orgName: string };

export type EnableOutcome =
	| { kind: 'ok' }
	| { kind: 'not_found' | 'not_supported' }
	/** Enabling would bring back a platform permission and the actor lacks instance_admin. */
	| { kind: 'admin_target' };

/**
 * The one disable path: the admin route, the directory refresh and anything after them.
 * A disable that skipped a step here would leave a disabled user with working API tokens or a
 * live `instance_admin`.
 *
 * `ctx` is the actor. For a directory disable that is the admin who started the refresh, so a
 * `manage_instance_users` holder without `instance_admin` never disables an admin that way.
 */
export async function disableUser(
	deps: UserStatusDeps,
	ctx: RequestContext,
	userId: string,
	opts: { origin: 'admin' | 'directory' }
): Promise<DisableOutcome> {
	const targetIsAdmin = (await deps.permissions.getFor(ctx, userId)).includes('instance_admin');
	if (targetIsAdmin) {
		if (!hasPermission(ctx, 'instance_admin')) return { kind: 'admin_target' };
		if ((await deps.permissions.countInstanceAdminsExcluding(ctx, userId)) === 0) {
			return { kind: 'last_admin' };
		}
	}

	const guarded = await withSoleOwnerGuard(deps, userId, async () => {
		// Revoke before disabling. The local permission store cannot see the disabled flag
		// (it lives in the auth provider's file), so a disabled admin still counts as live
		// there: disable two admins in a row and the instance reaches zero enabled admins
		// with both checks having passed. Enabling does not bring a hand-set grant back.
		const prior = await deps.permissions.getFor(ctx, userId);
		if (targetIsAdmin && (await setPlatformPermissions(deps, ctx, userId, [])) === 'last_admin') {
			return 'last_admin' as const;
		}
		// A disable that did not happen must not cost the target their grant.
		const restore = async () => {
			if (targetIsAdmin) await setPlatformPermissions(deps, ctx, userId, prior);
		};
		const result = await deps.auth.disableUser(userId).catch(async (err: unknown) => {
			await restore().catch(() => {});
			throw err;
		});
		if (result !== 'ok') await restore().catch(() => {});
		return result;
	});

	if (!guarded.ok) return { kind: 'sole_owner', orgId: guarded.orgId, orgName: guarded.orgName };
	if (guarded.value !== 'ok') return { kind: guarded.value };

	// An admin's disable clears the directory's flag, so no refresh lifts it.
	if (deps.directory && (await deps.directory.getLink(userId))) {
		await deps.directory.updateLink(userId, { disabledByDirectory: opts.origin === 'directory' });
	}

	const actorId = actorFrom(ctx);
	await deps.events.emit({ type: 'user.disabled', userId, actorId });
	if (opts.origin === 'directory') {
		await deps.events.emit({ type: 'user.disabled_by_directory', userId, actorId });
	}

	await revokeUserApiTokens(
		deps.apiTokens,
		ctx,
		userId,
		{ reason: 'user_disabled', resolutionCache: deps.tokenCache },
		deps.log
	);
	return { kind: 'ok' };
}

/**
 * Lifts a disable and lets the reconcile bring back role- and group-sourced grants. Revoked
 * API tokens and a hand-set `instance_admin` stay gone.
 *
 * Disabling an admin needs `instance_admin`, so enabling someone whose IdP role maps to a
 * platform permission needs it too: otherwise enabling is the cheaper way to make an admin.
 * A sign-in's re-enable runs as system and passes.
 */
export async function enableUser(
	deps: UserStatusDeps,
	ctx: RequestContext,
	userId: string,
	opts: { origin: 'admin' | 'directory' }
): Promise<EnableOutcome> {
	const desired = (await deps.auth.provisioning?.desiredGrants(userId)) ?? [];
	if (desired.some((g) => g.scope === 'platform') && !hasPermission(ctx, 'instance_admin')) {
		return { kind: 'admin_target' };
	}

	if (!deps.auth.enableUser) return { kind: 'not_supported' };
	const result = await deps.auth.enableUser(userId);
	if (result === 'not_found' || result === 'not_supported') return { kind: result };
	if (result !== 'ok') throw new Error(`enableUser returned ${result}`);

	if (deps.directory && (await deps.directory.getLink(userId))) {
		await deps.directory.updateLink(userId, { disabledByDirectory: false });
	}
	await deps.events.emit({ type: 'user.enabled', userId, actorId: actorFrom(ctx) });
	deps.log.info('User enabled', { userId, origin: opts.origin });

	await deps.reconcile?.(userId);
	return { kind: 'ok' };
}
