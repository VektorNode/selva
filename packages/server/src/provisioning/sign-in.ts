import type {
	AuthUser,
	DirectoryResult,
	IDirectory,
	IUserProfileStore,
	OAuthExchangeResult,
	TenancyMode
} from '@selvajs/platform';
import { SYSTEM_CONTEXT as S } from '@selvajs/platform';
import { serializeOwnerChanges } from '../handlers/ownerChanges.js';
import { enableUser, type UserStatusDeps } from '../users/status.js';
import { applyNewUserDefaults, resolveNewUserDefaults } from './defaults.js';
import { changeGroupMembers } from './groups.js';
import { reconcileProvisionedAccess, type ReconcileDeps } from './reconcile.js';

export interface SignInDeps extends ReconcileDeps, UserStatusDeps {
	userProfile: IUserProfileStore;
	tenancy: TenancyMode;
	/**
	 * The app's first-admin bootstrap and user-row seed. It stays in the app because the
	 * Supabase and email-link callbacks share it.
	 */
	bootstrap: (user: AuthUser, setupProven: boolean) => Promise<void>;
}

export type SignInOutcome = { kind: 'ok' } | { kind: 'disabled' };

/**
 * Everything after an OIDC code exchange and before the session cookie: re-enable, bootstrap,
 * new-user defaults, directory groups, reconcile. The exchange already decided who signed in.
 */
export async function completeOidcSignIn(
	deps: SignInDeps,
	result: OAuthExchangeResult,
	opts: { setupProven: boolean }
): Promise<SignInOutcome> {
	const { user } = result;
	const directory = deps.auth.directory;
	// One read: the sign-in's Graph token answers once, and the re-enable and the group sync
	// both need the answer.
	const groups = directory ? await readLinkedGroups(directory, user.id) : null;

	if (user.disabled) {
		const link = await directory?.getLink(user.id);
		const backInAGroup = groups?.ok === true && groups.value.length > 0;
		if (!link?.disabledByDirectory || !backInAGroup) return { kind: 'disabled' };
		const enabled = await enableUser(deps, S, user.id, { origin: 'directory' });
		if (enabled.kind !== 'ok') return { kind: 'disabled' };
	}

	// An address the IdP does not vouch for (a guest's) must never match
	// BOOTSTRAP_INSTANCE_ADMIN_EMAIL.
	const unverified = result.emailVerified === false;
	await deps.bootstrap(unverified ? { ...user, email: undefined } : user, opts.setupProven);

	if (result.created) await welcomeNewUser(deps, user);
	if (groups) await syncDirectoryGroups(deps, user.id, groups);
	await reconcileProvisionedAccess(deps, user.id);
	return { kind: 'ok' };
}

async function readLinkedGroups(
	directory: IDirectory,
	userId: string
): Promise<DirectoryResult<string[]>> {
	const linked = (await directory.listLinkedGroups()).map((g) => g.externalId);
	if (linked.length === 0) return { ok: true, value: [] };
	return directory.memberOf(userId, linked);
}

async function welcomeNewUser(deps: SignInDeps, user: AuthUser): Promise<void> {
	const directory = deps.auth.directory;
	if (directory) {
		const defaults = await resolveNewUserDefaults({ ...deps, directory });
		if (defaults) await applyNewUserDefaults(deps, user.id, defaults);
	}

	const displayName = user.metadata?.displayName;
	if (typeof displayName !== 'string' || !displayName.trim()) return;
	const profile = await deps.userProfile.getProfile(S, user.id);
	if (profile?.displayName) return;
	await deps.userProfile.updateProfile(S, user.id, { displayName: displayName.trim() });
}

/**
 * Brings one user's membership in the Selva groups that follow a linked directory group in line
 * with `answer`: the linked groups they are a direct member of. A failed read changes nothing;
 * a sign-in never removes anyone on a guess.
 */
export async function syncDirectoryGroups(
	deps: ReconcileDeps,
	userId: string,
	answer: DirectoryResult<string[]>
): Promise<void> {
	const directory = deps.auth.directory;
	if (!directory) return;
	if (!answer.ok) {
		deps.log.warn('Directory groups unreadable at sign-in; memberships left as they are', {
			userId,
			reason: answer.reason
		});
		return;
	}

	const inGroups = new Set(answer.value);
	if (inGroups.size > 0) await directory.updateLink(userId, { managed: true });

	const groups = deps.groups;
	if (!groups) return;
	for (const linked of await directory.listLinkedGroups()) {
		const member = inGroups.has(linked.externalId);
		for (const group of await groups.listGroupsByDirectory(S, directory.id, linked.externalId)) {
			// Read and write under one key: two sign-ins changing the same group would otherwise
			// each write back a member list without the other.
			await serializeOwnerChanges(`group:${group.id}`, async () => {
				const members = await groups.listMembers(S, group.id);
				if (members.includes(userId) === member) return;
				const next = member ? [...members, userId] : members.filter((id) => id !== userId);
				await changeGroupMembers({ ...deps, groups }, S, group, next);
			});
		}
	}
}
