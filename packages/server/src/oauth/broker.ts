/**
 * The broker behind the OAuth server when the auth provider issues its own tokens: every
 * renewal of a client's token goes through the IdP and then through the same access checks.
 */

import { createHash } from 'node:crypto';
import {
	CLIENT_OPTION_PERMISSION,
	SYSTEM_CONTEXT,
	type DirectoryResult,
	type IAuthProvider,
	type IBearerAuth,
	type IDirectory,
	type ILogger,
	type IPlatformPermissionStore,
	type IProvisioning,
	type VerifiedBearer
} from '@selvajs/platform';
import type { ClientKind, OAuthBroker } from './index.js';

// ============================================================================
// Issued-token list
// ============================================================================

export interface IssuedToken {
	kind: ClientKind;
	clientId: string;
	userId: string;
	/** Stable across renewals: becomes `apiScope.tokenId`. */
	connectionId: string;
	/** Epoch ms: the token's own expiry. */
	expiresAt: number;
}

/**
 * Which client kind each handed-out token is for. Microsoft documents that a token carries every
 * consented scope, so `scp` alone can't tell an MCP token from a Grasshopper one; the broker
 * knows the client when it hands the token out, and notes it here.
 *
 * In memory, one per process, ids only. After a restart it is empty: every client gets one 401
 * and renews. On several replicas a token would be known to the one that issued it only.
 */
export interface IssuedTokenList {
	remember(tokenId: string, token: IssuedToken): void;
	/** Null for an id never noted, or one whose token has expired. */
	lookup(tokenId: string): IssuedToken | null;
}

export function createIssuedTokenList(
	options: { max?: number; now?: () => number } = {}
): IssuedTokenList {
	const max = options.max ?? 50_000;
	const now = options.now ?? Date.now;
	const entries = new Map<string, IssuedToken>();
	return {
		remember(tokenId, token) {
			const t = now();
			for (const [id, entry] of entries) if (entry.expiresAt <= t) entries.delete(id);
			entries.delete(tokenId);
			while (entries.size >= max) entries.delete(entries.keys().next().value!);
			entries.set(tokenId, token);
		},
		lookup(tokenId) {
			const entry = entries.get(tokenId);
			if (!entry) return null;
			if (entry.expiresAt <= now()) {
				entries.delete(tokenId);
				return null;
			}
			return entry;
		}
	};
}

/**
 * A UUID from SHA-256 over provider, user and client. UUID-shaped because events copy it into
 * `token_id`, a uuid column in the Supabase sink. Names no person on its own.
 */
export function connectionIdFor(providerId: string, userId: string, clientId: string): string {
	const h = createHash('sha256').update(`${providerId}\n${userId}\n${clientId}`).digest('hex');
	const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// ============================================================================
// Admission
// ============================================================================

export interface BrokerDeps {
	bearer: IBearerAuth;
	issued: IssuedTokenList;
	auth: Pick<IAuthProvider, 'getUser' | 'touchLastLogin'>;
	permissions: Pick<IPlatformPermissionStore, 'getFor'>;
	provisioning?: Pick<IProvisioning, 'recordRoles'>;
	directory?: Pick<IDirectory, 'getLink' | 'memberOf'>;
	linkedGroupIds: () => Promise<string[]>;
	/** `syncDirectoryGroups` bound to its deps. */
	syncDirectoryGroups: (userId: string, groups: DirectoryResult<string[]>) => Promise<void>;
	/** `reconcileProvisionedAccess` bound to its deps. */
	reconcile: (userId: string) => Promise<unknown>;
	log: ILogger;
}

export type AdmitOutcome =
	| { ok: true }
	| { ok: false; reason: 'user_missing' | 'user_disabled' | 'not_in_directory' | 'not_allowed' };

/** Roles in, a reconcile if they changed, the group read, then the checks a request runs. */
export async function admitUser(
	deps: BrokerDeps,
	bearer: VerifiedBearer,
	kind: ClientKind,
	opts: { readGroups: boolean }
): Promise<AdmitOutcome> {
	const { userId } = bearer;
	if (deps.provisioning && (await deps.provisioning.recordRoles(userId, bearer.roles))) {
		try {
			await deps.reconcile(userId);
		} catch {
			// The stored permissions still decide below.
			deps.log.warn('Broker reconcile failed', { component: 'oauth-broker', userId });
		}
	}

	const user = await deps.auth.getUser(userId);
	if (!user) return { ok: false, reason: 'user_missing' };
	if (user.disabled) return { ok: false, reason: 'user_disabled' };

	if (opts.readGroups && deps.directory) {
		const groups = await deps.directory.memberOf(userId, await deps.linkedGroupIds());
		if (groups.ok && groups.value.length === 0) {
			// Disabling stays with the refresh, which has an admin as actor.
			return { ok: false, reason: 'not_in_directory' };
		}
		if (groups.ok) {
			await deps.syncDirectoryGroups(userId, groups);
		} else {
			// A Graph outage ends nobody's connection.
			deps.log.warn('Broker group read failed', {
				component: 'oauth-broker',
				userId,
				reason: groups.reason
			});
		}
	}

	const held = await deps.permissions.getFor(SYSTEM_CONTEXT, userId);
	if (!held.includes('instance_admin') && !held.includes(CLIENT_OPTION_PERMISSION[kind])) {
		return { ok: false, reason: 'not_allowed' };
	}
	return { ok: true };
}

/**
 * The one place that decides whether a renewal reads the user's groups: only for someone who
 * came in through a linked group, and only while any group is linked.
 */
export async function groupReadDue(deps: BrokerDeps, userId: string): Promise<boolean> {
	if (!deps.directory) return false;
	const link = await deps.directory.getLink(userId);
	if (!link?.managed) return false;
	return (await deps.linkedGroupIds()).length > 0;
}

export function createOAuthBroker(deps: BrokerDeps): OAuthBroker {
	return {
		async redeem({ clientId, kind, userId, refreshToken }) {
			const due = await groupReadDue(deps, userId);
			const refreshed = await deps.bearer.refresh(refreshToken, kind, { forDirectory: due });
			if (!refreshed.ok) {
				deps.log.info('Broker renewal refused', {
					component: 'oauth-broker',
					userId,
					clientKind: kind,
					reason: refreshed.reason
				});
				return refreshed.reason === 'unavailable'
					? {
							ok: false,
							error: 'temporarily_unavailable',
							description: 'The sign-in service is unavailable. Try again shortly.'
						}
					: { ok: false, error: 'invalid_grant', description: 'Sign in again.' };
			}
			const { bearer } = refreshed.value;
			if (bearer.userId !== userId) {
				deps.log.warn('Broker renewal for another user', {
					component: 'oauth-broker',
					userId,
					reason: 'user_mismatch'
				});
				return { ok: false, error: 'invalid_grant', description: 'Sign in again.' };
			}
			const admitted = await admitUser(deps, bearer, kind, { readGroups: due });
			if (!admitted.ok) {
				deps.log.info('Broker renewal not admitted', {
					component: 'oauth-broker',
					userId,
					clientKind: kind,
					reason: admitted.reason
				});
				return { ok: false, error: 'invalid_grant', description: 'Sign in again.' };
			}
			deps.issued.remember(bearer.tokenId, {
				kind,
				clientId,
				userId,
				connectionId: connectionIdFor(deps.bearer.id, userId, clientId),
				expiresAt: Date.parse(bearer.expiresAt)
			});
			return {
				ok: true,
				accessToken: refreshed.value.accessToken,
				expiresIn: refreshed.value.expiresIn,
				refreshToken: refreshed.value.refreshToken
			};
		}
	};
}
