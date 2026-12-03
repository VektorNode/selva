import type {
	GrantSource,
	GroupOrgRole,
	GroupProjectRole,
	IAuthProvider,
	IEventSink,
	IGroupStore,
	ILogger,
	IOrgStore,
	IPlatformPermissionStore,
	IProjectStore,
	IProvenanceStore,
	ManagedTarget,
	OrgRole,
	PlatformPermission,
	ProjectRole,
	ProvenanceRecord,
	ProvenanceSource
} from '@selvajs/platform';
import {
	DEFAULT_ORG_PERMISSIONS,
	SYSTEM_CONTEXT as S,
	listAll,
	managedTargetKey,
	walkPages
} from '@selvajs/platform';
import { serializeOwnerChanges } from '../handlers/ownerChanges.js';
import { setPlatformPermissions } from '../users/permissions.js';
import { effectiveRole, mergeSources, rank, sourceIds } from './roles.js';

export interface ReconcileDeps {
	auth: IAuthProvider;
	orgs: IOrgStore;
	projects: IProjectStore;
	permissions: IPlatformPermissionStore;
	groups?: IGroupStore;
	provenance?: IProvenanceStore;
	events: IEventSink;
	log: ILogger;
}

export interface ReconcileChange {
	target: ManagedTarget;
	from: string | null;
	to: string | null;
}

export interface ReconcileResult {
	changes: ReconcileChange[];
	/** Changes the invariants held back: last instance admin, disabled user. */
	heldBack: (ReconcileChange & { reason: 'last_admin' | 'user_disabled' })[];
}

/** One org or project grant a source asks for. */
export type DesiredMembership =
	| { scope: 'org'; orgId: string; role: GroupOrgRole; source: GrantSource }
	| {
			scope: 'project';
			orgId: string;
			projectId: string;
			role: GroupProjectRole;
			source: GrantSource;
	  };

type MembershipTarget = Extract<ManagedTarget, { kind: 'org' | 'project' }>;
type Desired = { target: ManagedTarget; sources: ProvenanceSource[] };

/**
 * Desired grants from the user's groups. A project grant implies org `member` from the same
 * group. Grants to a deleted project, or to one that now lives in another org than the group,
 * are dropped: the group routes refuse the second, and a move between orgs can still cause it.
 */
export async function groupGrantsFor(
	deps: ReconcileDeps,
	userId: string
): Promise<DesiredMembership[]> {
	if (!deps.groups) return [];
	const out: DesiredMembership[] = [];
	for (const group of await deps.groups.listGroupsForUser(S, userId)) {
		const source: GrantSource = { kind: 'group', groupId: group.id };
		if (group.grants.orgRole) {
			out.push({ scope: 'org', orgId: group.orgId, role: group.grants.orgRole, source });
		}
		for (const grant of group.grants.projects) {
			const project = await deps.projects.getProject(S, grant.projectId);
			if (!project) continue;
			if (project.orgId !== group.orgId) {
				deps.log.warn('Group grant to a project in another org ignored', {
					groupId: group.id,
					projectId: grant.projectId
				});
				continue;
			}
			out.push({
				scope: 'project',
				orgId: group.orgId,
				projectId: grant.projectId,
				role: grant.role,
				source
			});
			out.push({ scope: 'org', orgId: group.orgId, role: 'member', source });
		}
	}
	return out;
}

const userQueues = new Map<string, Promise<unknown>>();

/** One reconcile per user at a time, so two of them can't interleave their reads and writes. */
function serializePerUser<T>(userId: string, run: () => Promise<T>): Promise<T> {
	const next = (userQueues.get(userId) ?? Promise.resolve()).catch(() => {}).then(run);
	const tail = next.catch(() => {});
	userQueues.set(userId, tail);
	void tail.then(() => {
		if (userQueues.get(userId) === tail) userQueues.delete(userId);
	});
	return next;
}

/**
 * Brings the user's org rows, project rows and platform permissions in line with what their
 * groups and IdP roles grant, and records why. Writes run as system, each inside the target's
 * `serializeOwnerChanges` queue, so a reconcile and a hand edit of one roster never interleave.
 *
 * Without a provenance store it does nothing.
 */
export async function reconcileProvisionedAccess(
	deps: ReconcileDeps,
	userId: string
): Promise<ReconcileResult> {
	if (!deps.provenance) return { changes: [], heldBack: [] };
	const result = await serializePerUser(userId, () => reconcileOnce(deps, userId));
	if (result.retryPending) await retryPendingAdminRemovals(deps, userId);
	return { changes: result.changes, heldBack: result.heldBack };
}

async function reconcileOnce(
	deps: ReconcileDeps,
	userId: string
): Promise<ReconcileResult & { retryPending: boolean }> {
	const provenance = deps.provenance!;
	const out: ReconcileResult & { retryPending: boolean } = {
		changes: [],
		heldBack: [],
		retryPending: false
	};

	const desired = new Map<string, Desired>();
	const want = (target: ManagedTarget, source: ProvenanceSource) => {
		const key = managedTargetKey(target);
		const entry = desired.get(key) ?? { target, sources: [] };
		entry.sources.push(source);
		desired.set(key, entry);
	};

	const records = await provenance.listForUser(S, userId);
	const idp = deps.auth.provisioning;
	if (idp) {
		for (const grant of await idp.desiredGrants(userId)) {
			if (grant.scope === 'platform') {
				want({ kind: 'platform', permission: grant.permission }, { source: grant.source });
			} else {
				want({ kind: 'org', orgId: grant.orgId }, { source: grant.source, role: grant.role });
			}
		}
	} else {
		// No provider to ask: what IdP roles granted stays as it is, rather than reading as
		// "the IdP took everything away".
		for (const record of records) {
			for (const s of record.sources) if (s.source.kind === 'idp_role') want(record.target, s);
		}
	}
	for (const grant of await groupGrantsFor(deps, userId)) {
		const target: ManagedTarget =
			grant.scope === 'org'
				? { kind: 'org', orgId: grant.orgId }
				: { kind: 'project', projectId: grant.projectId, orgId: grant.orgId };
		want(target, { source: grant.source, role: grant.role });
	}

	const disabled = (await deps.auth.getUser(userId))?.disabled === true;

	const targets = new Map<string, ManagedTarget>();
	for (const r of records) targets.set(managedTargetKey(r.target), r.target);
	for (const [key, d] of desired) targets.set(key, d.target);
	const sourcesFor = (target: ManagedTarget) =>
		mergeSources(desired.get(managedTargetKey(target))?.sources ?? []);

	// Project rows first, so the org rule below sees where they ended up.
	const all = [...targets.values()];
	for (const target of all) {
		if (target.kind === 'project') {
			await reconcileMembership(deps, userId, target, sourcesFor(target), disabled, out);
		}
	}
	for (const target of all) {
		if (target.kind === 'org') {
			await reconcileMembership(deps, userId, target, sourcesFor(target), disabled, out);
		}
	}
	const platform = all.filter(
		(t): t is Extract<ManagedTarget, { kind: 'platform' }> => t.kind === 'platform'
	);
	if (platform.length > 0) {
		await reconcilePlatform(deps, userId, platform, sourcesFor, records, disabled, out);
	}
	return out;
}

async function reconcileMembership(
	deps: ReconcileDeps,
	userId: string,
	target: MembershipTarget,
	sources: ProvenanceSource[],
	disabled: boolean,
	out: ReconcileResult
): Promise<void> {
	const provenance = deps.provenance!;
	const queueId = target.kind === 'org' ? target.orgId : target.projectId;
	await serializeOwnerChanges(queueId, async () => {
		const row = await readRole(deps, userId, target);
		let record = await provenance.get(S, userId, target);
		if (!record && sources.length === 0) return;
		record ??= { userId, target, baseline: row, sources: [], updatedAt: '' };
		record.sources = sources;

		const effective = effectiveRole(record.baseline, sources);

		if (target.kind === 'org' && effective === null && row !== null) {
			// The row would go, but a project row in the org still needs it. Removing it would run
			// the org-removal cascade over that project row, so it stays as a plain hand row.
			if (await hasLiveProjectRow(deps, userId, target.orgId)) {
				await provenance.delete(S, userId, target);
				return;
			}
		}

		if (disabled && rank(effective) > rank(row)) {
			// Keep the sources, so the reconcile after the enable applies them.
			out.heldBack.push({ target, from: row, to: effective, reason: 'user_disabled' });
			await saveRecord(provenance, record);
			return;
		}

		if (effective !== row) {
			await writeRole(deps, userId, target, row, effective);
			const change = { target, from: row, to: effective };
			out.changes.push(change);
			await emitChange(deps, userId, change, sources);
		}
		await saveRecord(provenance, record);
	});
}

async function saveRecord(provenance: IProvenanceStore, record: ProvenanceRecord): Promise<void> {
	if (record.sources.length === 0) {
		await provenance.delete(S, record.userId, record.target);
		return;
	}
	await provenance.put(S, { ...record, updatedAt: new Date().toISOString() });
}

export async function readRole(
	deps: Pick<ReconcileDeps, 'orgs' | 'projects'>,
	userId: string,
	target: MembershipTarget
): Promise<OrgRole | ProjectRole | null> {
	const row =
		target.kind === 'org'
			? await deps.orgs.getOrgMember(S, target.orgId, userId)
			: await deps.projects.getProjectMember(S, target.projectId, userId);
	return row && !row.deletedAt ? row.role : null;
}

/** Writes `to` over `from` with the membership store. Callers hold the target's queue. */
export async function writeRole(
	deps: Pick<ReconcileDeps, 'orgs' | 'projects' | 'groups'>,
	userId: string,
	target: MembershipTarget,
	from: OrgRole | ProjectRole | null,
	to: OrgRole | ProjectRole | null,
	ctx = S
): Promise<void> {
	const now = new Date().toISOString();
	const updatedBy = ctx.userId || 'system';
	if (target.kind === 'org') {
		if (to === null) {
			await deps.orgs.removeOrgMember(ctx, target.orgId, userId);
			// A manual group must not keep a non-member, or it re-adds them on its next grant.
			await deps.groups?.removeUserFromOrgManualGroups(S, target.orgId, userId);
		} else if (from === null) {
			const role = to as OrgRole;
			await deps.orgs.addOrgMember(ctx, {
				orgId: target.orgId,
				userId,
				role,
				permissions: [...DEFAULT_ORG_PERMISSIONS[role]],
				joinedAt: now,
				updatedAt: now,
				updatedBy,
				deletedAt: null
			});
		} else {
			await deps.orgs.updateOrgMemberRole(ctx, target.orgId, userId, to as OrgRole);
		}
		return;
	}
	if (to === null) {
		await deps.projects.removeProjectMember(ctx, target.projectId, userId);
	} else if (from === null) {
		await deps.projects.addProjectMember(ctx, {
			projectId: target.projectId,
			userId,
			role: to as ProjectRole,
			joinedAt: now,
			updatedAt: now,
			updatedBy,
			deletedAt: null
		});
	} else {
		await deps.projects.updateProjectMemberRole(ctx, target.projectId, userId, to as ProjectRole);
	}
}

async function hasLiveProjectRow(
	deps: ReconcileDeps,
	userId: string,
	orgId: string
): Promise<boolean> {
	const projects = await listAll((p) => deps.projects.listProjects(S, orgId, p));
	if (projects.length === 0) return false;
	const rows = await deps.projects.getProjectMembersFor(
		S,
		projects.map((p) => p.id),
		userId
	);
	return [...rows.values()].some((m) => m && !m.deletedAt);
}

async function emitChange(
	deps: ReconcileDeps,
	userId: string,
	change: ReconcileChange,
	sources: readonly ProvenanceSource[]
): Promise<void> {
	const { target } = change;
	await deps.events.emit({
		type: 'provisioned_access.changed',
		userId,
		target: target.kind,
		targetId:
			target.kind === 'org'
				? target.orgId
				: target.kind === 'project'
					? target.projectId
					: target.permission,
		from: change.from,
		to: change.to,
		sources: sourceIds(sources),
		actorId: 'system'
	});
}

async function reconcilePlatform(
	deps: ReconcileDeps,
	userId: string,
	targets: Extract<ManagedTarget, { kind: 'platform' }>[],
	sourcesFor: (target: ManagedTarget) => ProvenanceSource[],
	records: ProvenanceRecord[],
	disabled: boolean,
	out: ReconcileResult & { retryPending: boolean }
): Promise<void> {
	const provenance = deps.provenance!;
	const held = await deps.permissions.getFor(S, userId);
	const next = new Set<PlatformPermission>(held);
	const recorded = new Map(
		records
			.filter((r) => r.target.kind === 'platform')
			.map((r) => [(r.target as { permission: PlatformPermission }).permission, r])
	);
	const puts: ProvenanceRecord[] = [];
	const deletes: PlatformPermission[] = [];
	const now = new Date().toISOString();

	for (const target of targets) {
		const p = target.permission;
		const sources = sourcesFor(target);
		const record = recorded.get(p);
		if (sources.length > 0) {
			// Held by hand: never recorded, so the IdP can never take it away.
			if (!record && held.includes(p)) continue;
			if (!held.includes(p)) {
				if (disabled) {
					out.heldBack.push({ target, from: null, to: p, reason: 'user_disabled' });
					if (record) puts.push({ ...record, sources, pendingRemoval: false, updatedAt: now });
					continue;
				}
				next.add(p);
			}
			puts.push({ userId, target, baseline: null, sources, pendingRemoval: false, updatedAt: now });
		} else if (record) {
			next.delete(p);
			deletes.push(p);
		}
	}

	const nextList = [...next];
	const changed = nextList.length !== held.length || nextList.some((p) => !held.includes(p));
	if (changed) {
		let result = await setPlatformPermissions(deps, S, userId, nextList);
		if (result === 'last_admin') {
			// The only admin keeps the grant until another one exists; the record says it is owed.
			next.add('instance_admin');
			const kept = deletes.indexOf('instance_admin');
			if (kept !== -1) deletes.splice(kept, 1);
			const target: ManagedTarget = { kind: 'platform', permission: 'instance_admin' };
			puts.push({
				userId,
				target,
				baseline: null,
				sources: [],
				pendingRemoval: true,
				updatedAt: now
			});
			out.heldBack.push({ target, from: 'instance_admin', to: null, reason: 'last_admin' });
			result = await setPlatformPermissions(deps, S, userId, [...next]);
		}
		if (result !== 'ok') throw new Error(`Platform permission write returned ${result}`);
		for (const p of new Set([...held, ...next])) {
			if (held.includes(p) === next.has(p)) continue;
			const change = {
				target: { kind: 'platform', permission: p } as ManagedTarget,
				from: held.includes(p) ? p : null,
				to: next.has(p) ? p : null
			};
			out.changes.push(change);
			await emitChange(deps, userId, change, sourcesFor(change.target));
			if (p === 'instance_admin' && next.has(p)) out.retryPending = true;
		}
	}

	for (const record of puts) await provenance.put(S, record);
	for (const p of deletes) await provenance.delete(S, userId, { kind: 'platform', permission: p });
}

/**
 * A removal held back as the last admin goes once another admin exists. Only reconciles see
 * that happen, so the one that made an admin retries everyone still owed a removal.
 */
async function retryPendingAdminRemovals(deps: ReconcileDeps, exceptUserId: string): Promise<void> {
	const provenance = deps.provenance!;
	const target: ManagedTarget = { kind: 'platform', permission: 'instance_admin' };
	for await (const page of walkPages(
		async (p) => (await deps.auth.listUsers(p)) ?? { items: [] }
	)) {
		for (const user of page.items) {
			if (user.id === exceptUserId) continue;
			const record = await provenance.get(S, user.id, target);
			if (record?.pendingRemoval) await reconcileProvisionedAccess(deps, user.id);
		}
	}
}
