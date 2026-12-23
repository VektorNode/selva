import type {
	AuthUser,
	DirectoryFailure,
	DirectoryMember,
	IDirectory,
	LinkedDirectoryGroup,
	RequestContext
} from '@selvajs/platform';
import { ProviderError, SYSTEM_CONTEXT as S, actorFrom } from '@selvajs/platform';
import { serializeOwnerChanges } from '../handlers/ownerChanges.js';
import { disableUser, enableUser } from '../users/status.js';
import { applyNewUserDefaults, resolveNewUserDefaults } from './defaults.js';
import { changeGroupMembers } from './groups.js';
import type { SignInDeps } from './sign-in.js';

export type HeldBackReason = 'last_admin' | 'sole_owner' | 'admin_target';

export interface RefreshResult {
	scope: 'all' | 'group';
	created: string[];
	disabled: string[];
	enabled: string[];
	heldBack: { userId: string; reason: HeldBackReason }[];
	failedGroups: { externalId: string; reason: DirectoryFailure }[];
	/** Users whose address in the directory is held by another account. */
	addressConflicts: string[];
	/** Group members no Selva user could be made for: their address belongs to another account. */
	notProvisioned: { externalId: string; reason: 'email_taken' | DirectoryFailure }[];
}

export type RefreshOutcome =
	| ({ kind: 'done' } & RefreshResult)
	/** The actor has no directory token: nothing was written. */
	| { kind: 'token_required' }
	/** Another refresh is running in this process. */
	| { kind: 'busy' }
	/** No directory, or the one group asked for isn't linked. */
	| { kind: 'not_found' };

let running = false;

/**
 * Reads every linked directory group (or one) with the actor's delegated token and brings Selva
 * in line: names, users, addresses, group members, then enables and disables.
 *
 * Disabling is the only step that acts on absence, so it runs only on a full refresh that read
 * every linked group: a user missing from one group may sit in another, and a failed read is
 * never evidence.
 */
export async function refreshFromDirectory(
	deps: SignInDeps,
	ctx: RequestContext,
	opts: { groupExternalId?: string } = {}
): Promise<RefreshOutcome> {
	const directory = deps.auth.directory;
	if (!directory) return { kind: 'not_found' };
	if (running) return { kind: 'busy' };
	running = true;
	try {
		return await refresh(deps, directory, ctx, opts);
	} finally {
		running = false;
	}
}

async function refresh(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	opts: { groupExternalId?: string }
): Promise<RefreshOutcome> {
	const actorId = actorFrom(ctx);
	const linked = await directory.listLinkedGroups();
	const scope = opts.groupExternalId ? 'group' : 'all';
	const targets = opts.groupExternalId
		? linked.filter((g) => g.externalId === opts.groupExternalId)
		: linked;
	if (opts.groupExternalId && targets.length === 0) return { kind: 'not_found' };

	const result: RefreshResult = {
		scope,
		created: [],
		disabled: [],
		enabled: [],
		heldBack: [],
		failedGroups: [],
		addressConflicts: [],
		notProvisioned: []
	};

	// 1. Names, then members. The first call tells whether the actor's token is there at all.
	const read = new Map<string, DirectoryMember[]>();
	for (const [i, group] of targets.entries()) {
		const failure = await readGroup(directory, actorId, group, read);
		if (failure === 'token_required' && i === 0) return { kind: 'token_required' };
		if (failure) result.failedGroups.push({ externalId: group.externalId, reason: failure });
	}

	// 2. A Selva user for everyone read.
	const userIds = new Map<string, string>();
	const usernames = new Map<string, string>();
	for (const member of new Set([...read.values()].flat())) {
		if (userIds.has(member.externalId)) continue;
		const userId = await userFor(deps, directory, ctx, member.externalId, result);
		if (!userId) continue;
		userIds.set(member.externalId, userId);
		if (member.username) usernames.set(userId, member.username);
	}
	const seen = new Set(userIds.values());

	// 3. Managed, and the address follows the sign-in name. A conflict is tried again after the
	// loop: two users swapping or reusing an address settle in whichever order they were read.
	const retry: string[] = [];
	for (const userId of seen) {
		await directory.updateLink(userId, { managed: true });
		const username = usernames.get(userId);
		if (username && (await directory.followAddress(userId, username)) === 'conflict') {
			retry.push(userId);
		}
	}
	for (const userId of retry) {
		if ((await directory.followAddress(userId, usernames.get(userId)!)) === 'conflict') {
			result.addressConflicts.push(userId);
		}
	}

	// 4. Selva groups that follow a read directory group get exactly its members.
	if (deps.groups) {
		for (const [externalId, members] of read) {
			const next = members.flatMap((m) => userIds.get(m.externalId) ?? []);
			const followers = await deps.groups.listGroupsByDirectory(S, directory.id, externalId);
			for (const group of followers) {
				await serializeOwnerChanges(`group:${group.id}`, () =>
					changeGroupMembers({ ...deps, groups: deps.groups! }, ctx, group, next)
				);
			}
		}
	}

	// 5. Back in a group: lift a disable the directory made.
	for (const userId of seen) {
		const link = await directory.getLink(userId);
		if (!link?.disabledByDirectory || !(await deps.auth.getUser(userId))?.disabled) continue;
		const outcome = await enableUser(deps, ctx, userId, { origin: 'directory' });
		if (outcome.kind === 'ok') result.enabled.push(userId);
		else if (outcome.kind === 'admin_target')
			result.heldBack.push({ userId, reason: outcome.kind });
	}

	// 6. Out of every group: disable, on a complete full read only.
	const complete = scope === 'all' && targets.length > 0 && result.failedGroups.length === 0;
	if (complete) {
		for (const link of await directory.listLinks()) {
			if (!link.managed || seen.has(link.userId)) continue;
			const user = await deps.auth.getUser(link.userId);
			if (!user || user.disabled) continue;
			const outcome = await disableUser(deps, ctx, link.userId, { origin: 'directory' });
			if (outcome.kind === 'ok') result.disabled.push(link.userId);
			else if (
				outcome.kind === 'admin_target' ||
				outcome.kind === 'last_admin' ||
				outcome.kind === 'sole_owner'
			) {
				result.heldBack.push({ userId: link.userId, reason: outcome.kind });
			}
		}
	}

	// 7. Counts only; who was affected is in the audit log.
	await directory.setLastRefresh({
		at: new Date().toISOString(),
		by: actorId,
		scope,
		created: result.created.length,
		disabled: result.disabled.length,
		enabled: result.enabled.length,
		heldBack: result.heldBack.length,
		failed: result.failedGroups.length,
		addressConflicts: result.addressConflicts.length
	});
	await deps.events.emit({
		type: 'directory.refreshed',
		actorId,
		scope,
		created: result.created.length,
		disabled: result.disabled.length,
		enabled: result.enabled.length,
		heldBack: result.heldBack.length
	});
	deps.log.info('Directory refreshed', {
		actorId,
		scope,
		groups: targets.length,
		failedGroups: result.failedGroups.length
	});
	return { kind: 'done', ...result };
}

/** Re-reads the name (the directory wins), then the members. Null on success. */
async function readGroup(
	directory: IDirectory,
	actorId: string,
	group: LinkedDirectoryGroup,
	into: Map<string, DirectoryMember[]>
): Promise<DirectoryFailure | null> {
	const named = await directory.linkGroup(actorId, group.externalId);
	if (!named.ok) return named.reason;
	const members = await directory.listGroupMembers(actorId, group.externalId);
	if (!members.ok) return members.reason;
	into.set(group.externalId, members.value);
	return null;
}

async function userFor(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	externalId: string,
	result: RefreshResult
): Promise<string | null> {
	const known = await directory.findUserId(externalId);
	if (known) return known;
	let provisioned;
	try {
		provisioned = await directory.provisionUser(actorFrom(ctx), externalId);
	} catch (err) {
		if (!(err instanceof ProviderError && err.statusCode === 409)) throw err;
		result.notProvisioned.push({ externalId, reason: 'email_taken' });
		return null;
	}
	if (!provisioned.ok) {
		result.notProvisioned.push({ externalId, reason: provisioned.reason });
		return null;
	}
	const { user, created } = provisioned.value;
	if (created) {
		result.created.push(user.id);
		await welcomeProvisioned(deps, directory, ctx, user);
	}
	return user.id;
}

/**
 * What a user the directory brought in gets once: the user row, defaults, a name. The address
 * goes to the bootstrap cleared: an admin's pick is no proof the person owns it.
 */
export async function welcomeProvisioned(
	deps: SignInDeps,
	directory: IDirectory,
	ctx: RequestContext,
	user: AuthUser
): Promise<void> {
	const userId = user.id;
	const displayName = user.metadata?.displayName;
	await deps.bootstrap({ ...user, email: undefined }, false);
	await deps.events.emit({ type: 'user.created', userId, actorId: actorFrom(ctx) });
	const defaults = await resolveNewUserDefaults({ ...deps, directory });
	if (defaults) await applyNewUserDefaults(deps, userId, defaults);
	if (typeof displayName === 'string' && displayName.trim()) {
		await deps.userProfile.updateProfile(S, userId, { displayName: displayName.trim() });
	}
}
