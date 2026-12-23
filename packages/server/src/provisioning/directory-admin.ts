import type {
	AuthUser,
	DirectoryFailure,
	DirectoryImportSummary,
	DirectoryRefreshSummary,
	IDirectory,
	IdpRoleMapping,
	LinkedDirectoryGroup,
	NewUserDefaults,
	RequestContext
} from '@selvajs/platform';
import { ProviderError, SYSTEM_CONTEXT as S, actorFrom } from '@selvajs/platform';
import { reconcileUsers } from './groups.js';
import { resolveNewUserDefaults } from './defaults.js';
import { welcomeProvisioned } from './refresh.js';
import type { SignInDeps } from './sign-in.js';

// ============================================================================
// Overview
// ============================================================================

export type DirectoryWarning =
	/** Password sign-in is on next to the directory; `count` enabled accounts can use it. */
	| { code: 'password_login_on'; count: number }
	/** No enabled, directory-linked `instance_admin`: with password sign-in off, nobody administers. */
	| { code: 'no_directory_admin' }
	/** The new-user defaults point nowhere, or single tenancy found no `default` project. */
	| { code: 'defaults_missing' }
	| { code: 'import_conflicts'; count: number }
	| { code: 'address_conflicts'; count: number }
	/** Linked for access, but no Selva group follows it, so it grants nothing. */
	| { code: 'group_referenced_by_none'; externalIds: string[] };

export interface DirectoryOverview {
	provider: string;
	linkedGroups: (LinkedDirectoryGroup & { referencedBy: number })[];
	roleMappings: IdpRoleMapping[];
	newUserDefaults: NewUserDefaults | null;
	lastRefresh: DirectoryRefreshSummary | null;
	lastImport: DirectoryImportSummary | null;
	hasDirectoryToken: boolean;
	/** The provider offers password sign-in next to the directory. */
	passwordSignIn: boolean;
	warnings: DirectoryWarning[];
}

const USER_PAGE = 200;
const MAX_USER_PAGES = 100;

export async function directoryOverview(
	deps: SignInDeps,
	directory: IDirectory,
	actorId: string
): Promise<DirectoryOverview> {
	const linked = await directory.listLinkedGroups();
	const linkedGroups = await Promise.all(
		linked.map(async (g) => ({
			...g,
			referencedBy:
				(await deps.groups?.listGroupsByDirectory(S, directory.id, g.externalId))?.length ?? 0
		}))
	);
	const newUserDefaults = await resolveNewUserDefaults({ ...deps, directory });
	const [lastRefresh, lastImport] = await Promise.all([
		directory.lastRefresh(),
		directory.lastImport()
	]);

	const passwordSignIn = !!deps.auth.passwordAuth;
	const { passwordAccounts, directoryAdmin } = await scanAccounts(deps, directory);
	const warnings: DirectoryWarning[] = [];
	if (passwordSignIn) warnings.push({ code: 'password_login_on', count: passwordAccounts });
	if (!directoryAdmin) warnings.push({ code: 'no_directory_admin' });
	if (await defaultsMissing(deps, directory, newUserDefaults)) {
		warnings.push({ code: 'defaults_missing' });
	}
	if (lastImport?.conflicts.length) {
		warnings.push({ code: 'import_conflicts', count: lastImport.conflicts.length });
	}
	if (lastRefresh?.addressConflicts) {
		warnings.push({ code: 'address_conflicts', count: lastRefresh.addressConflicts });
	}
	const unused = linkedGroups.filter((g) => g.referencedBy === 0).map((g) => g.externalId);
	if (deps.groups && unused.length > 0) {
		warnings.push({ code: 'group_referenced_by_none', externalIds: unused });
	}

	return {
		provider: directory.id,
		linkedGroups,
		roleMappings: (await deps.auth.provisioning?.roleMappings()) ?? [],
		newUserDefaults,
		lastRefresh,
		lastImport,
		hasDirectoryToken: directory.hasDirectoryToken(actorId),
		passwordSignIn,
		warnings
	};
}

/** A saved "none" is a choice; an unfillable or dangling default is not. */
async function defaultsMissing(
	deps: SignInDeps,
	directory: IDirectory,
	resolved: NewUserDefaults | null
): Promise<boolean> {
	if (!resolved) return (await directory.getNewUserDefaults()) === undefined;
	const org = await deps.orgs.getOrg(S, resolved.orgId);
	const project = await deps.projects.getProject(S, resolved.projectId);
	return !org || !!org.deletedAt || !project || !!project.deletedAt || project.orgId !== org.id;
}

/** Enabled accounts with a password, and whether any enabled, linked one holds `instance_admin`. */
async function scanAccounts(
	deps: SignInDeps,
	directory: IDirectory
): Promise<{ passwordAccounts: number; directoryAdmin: boolean }> {
	let passwordAccounts = 0;
	let directoryAdmin = false;
	let cursor: string | undefined;
	for (let page = 0; page < MAX_USER_PAGES; page++) {
		const users = await deps.auth.listUsers({ limit: USER_PAGE, cursor });
		// Can't enumerate: no grounds for a warning.
		if (!users) return { passwordAccounts, directoryAdmin: true };
		for (const user of users.items) {
			if (user.disabled) continue;
			if (await directory.hasLocalCredential(user.id)) passwordAccounts++;
			else if (!directoryAdmin && (await directory.getLink(user.id))) {
				directoryAdmin = (await deps.permissions.getFor(S, user.id)).includes('instance_admin');
			}
		}
		cursor = users.nextCursor;
		if (!cursor) break;
	}
	return { passwordAccounts, directoryAdmin };
}

// ============================================================================
// Linked groups
// ============================================================================

export type LinkGroupOutcome =
	| { kind: 'ok'; group: LinkedDirectoryGroup }
	| { kind: 'already_linked' }
	| { kind: 'token_required' }
	/** Hidden membership, or the directory refused to show the members. */
	| { kind: 'hidden' }
	| { kind: 'unreadable'; reason: DirectoryFailure };

export async function linkDirectoryGroup(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	externalId: string
): Promise<LinkGroupOutcome> {
	const linked = await directory.listLinkedGroups();
	if (linked.some((g) => g.externalId === externalId)) return { kind: 'already_linked' };
	const actorId = actorFrom(ctx);
	const result = await directory.linkGroup(actorId, externalId);
	if (!result.ok) {
		if (result.reason === 'token_required') return { kind: 'token_required' };
		if (result.reason === 'forbidden') return { kind: 'hidden' };
		return { kind: 'unreadable', reason: result.reason };
	}
	await deps.events.emit({ type: 'directory.group_linked', externalId, actorId });
	return { kind: 'ok', group: result.value };
}

export type UnlinkGroupOutcome =
	| { kind: 'ok' }
	| { kind: 'not_found' }
	/** Selva groups still follow it; unlink those first. */
	| { kind: 'referenced'; count: number };

export async function unlinkDirectoryGroup(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	externalId: string
): Promise<UnlinkGroupOutcome> {
	const linked = await directory.listLinkedGroups();
	if (!linked.some((g) => g.externalId === externalId)) return { kind: 'not_found' };
	const followers = (await deps.groups?.listGroupsByDirectory(S, directory.id, externalId)) ?? [];
	if (followers.length > 0) return { kind: 'referenced', count: followers.length };
	await directory.unlinkGroup(externalId);
	await deps.events.emit({
		type: 'directory.group_unlinked',
		externalId,
		actorId: actorFrom(ctx)
	});
	return { kind: 'ok' };
}

/** A page of directory groups for the link picker, each flagged when already linked. */
export async function searchDirectoryGroups(
	directory: IDirectory,
	actorId: string,
	query: string,
	cursor?: string
) {
	const result = await directory.searchGroups(actorId, query, cursor);
	if (!result.ok) return result;
	const linked = new Set((await directory.listLinkedGroups()).map((g) => g.externalId));
	const page = result.value;
	return {
		ok: true as const,
		value: {
			...page,
			items: page.items.map((g) => ({ ...g, linked: linked.has(g.externalId) }))
		}
	};
}

// ============================================================================
// Role mapping and new-user defaults
// ============================================================================

export type SaveMappingsOutcome = { kind: 'ok' } | { kind: 'unknown_org'; orgId: string };

/** Saves the mapping and reconciles everyone holding a role whose grants changed. */
export async function saveRoleMappings(
	deps: SignInDeps,
	ctx: RequestContext,
	mappings: readonly IdpRoleMapping[]
): Promise<SaveMappingsOutcome> {
	const provisioning = deps.auth.provisioning;
	if (!provisioning) throw new Error('saveRoleMappings needs an auth provider with provisioning');
	for (const m of mappings) {
		if (m.org && !(await deps.orgs.getOrg(S, m.org.orgId))) {
			return { kind: 'unknown_org', orgId: m.org.orgId };
		}
	}

	const before = await provisioning.roleMappings();
	const key = (m: IdpRoleMapping | undefined) =>
		m ? JSON.stringify([[...m.platformPermissions].sort(), m.org]) : null;
	const roles = new Set([...before, ...mappings].map((m) => m.appRole));
	const changed = [...roles].filter(
		(role) =>
			key(before.find((m) => m.appRole === role)) !== key(mappings.find((m) => m.appRole === role))
	);

	await provisioning.setRoleMappings(mappings);
	if (changed.length === 0) return { kind: 'ok' };
	await deps.events.emit({
		type: 'directory.role_mappings_changed',
		roles: changed,
		actorId: actorFrom(ctx)
	});
	const affected = (await Promise.all(changed.map((r) => provisioning.usersWithRole(r)))).flat();
	await reconcileUsers(deps, affected);
	return { kind: 'ok' };
}

export type SaveDefaultsOutcome = { kind: 'ok' } | { kind: 'project_not_in_org' };

export async function saveNewUserDefaults(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	defaults: NewUserDefaults | null
): Promise<SaveDefaultsOutcome> {
	if (defaults) {
		const project = await deps.projects.getProject(S, defaults.projectId);
		const org = await deps.orgs.getOrg(S, defaults.orgId);
		if (!org || !project || project.deletedAt || project.orgId !== defaults.orgId) {
			return { kind: 'project_not_in_org' };
		}
	}
	await directory.setNewUserDefaults(defaults);
	await deps.events.emit({ type: 'directory.defaults_changed', actorId: actorFrom(ctx) });
	return { kind: 'ok' };
}

// ============================================================================
// Users from the directory
// ============================================================================

export type ProvisionOutcome =
	| { kind: 'ok'; user: AuthUser; created: boolean }
	| { kind: 'failed'; reason: DirectoryFailure }
	/** The person's address belongs to another account. */
	| { kind: 'email_taken' };

/** The picker's "add": the Selva user for a directory account, made once with the defaults. */
export async function provisionDirectoryUser(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	externalId: string
): Promise<ProvisionOutcome> {
	let result;
	try {
		result = await directory.provisionUser(actorFrom(ctx), externalId);
	} catch (err) {
		if (err instanceof ProviderError && err.statusCode === 409) return { kind: 'email_taken' };
		throw err;
	}
	if (!result.ok) return { kind: 'failed', reason: result.reason };
	const { user, created } = result.value;
	if (created) await welcomeProvisioned(deps, directory, ctx, user);
	return { kind: 'ok', user, created };
}
