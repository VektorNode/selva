import type {
	Group,
	IDirectory,
	IGroupStore,
	ProvenanceRecord,
	RequestContext
} from '@selvajs/platform';
import { SYSTEM_CONTEXT as S, actorOf, grantSourceId } from '@selvajs/platform';
import { reconcileProvisionedAccess, type ReconcileDeps } from './reconcile.js';

export type GroupDeps = ReconcileDeps & { groups: IGroupStore; directory?: IDirectory };

/** Reconciles each user once, one after the other. */
export async function reconcileUsers(
	deps: ReconcileDeps,
	userIds: Iterable<string>
): Promise<void> {
	for (const userId of new Set(userIds)) await reconcileProvisionedAccess(deps, userId);
}

/**
 * Replaces a group's members, records it and reconciles exactly the users who came or went.
 * The one path for the group routes, the directory refresh and a sign-in.
 */
export async function changeGroupMembers(
	deps: GroupDeps,
	ctx: RequestContext,
	group: Pick<Group, 'id' | 'orgId'>,
	userIds: readonly string[]
): Promise<{ added: string[]; removed: string[] }> {
	const diff = await deps.groups.setMembers(S, group.id, userIds);
	if (diff.added.length === 0 && diff.removed.length === 0) return diff;
	await deps.events.emit({
		type: 'group.members_changed',
		groupId: group.id,
		orgId: group.orgId,
		...actorOf(ctx),
		added: diff.added,
		removed: diff.removed
	});
	await reconcileUsers(deps, [...diff.added, ...diff.removed]);
	return diff;
}

/**
 * What the directory last said about an external group's members, taken from the other Selva
 * groups linked to it: a sign-in or a refresh updates them all at once. Empty when none is.
 */
export async function lastKnownDirectoryMembers(
	groups: IGroupStore,
	provider: string,
	externalId: string,
	exceptGroupId: string
): Promise<string[]> {
	const linked = await groups.listGroupsByDirectory(S, provider, externalId);
	const members = new Set<string>();
	for (const g of linked) {
		if (g.id === exceptGroupId) continue;
		for (const userId of await groups.listMembers(S, g.id)) members.add(userId);
	}
	return [...members];
}

export interface ManagedSourceView {
	kind: 'group' | 'idp_role';
	/** `group:<id>` or `idp_role:<provider>:<role>`. */
	id: string;
	/** The group's name, or the role's value. */
	label: string;
	role?: string;
}

export interface ManagedView {
	baseline: string | null;
	sources: ManagedSourceView[];
}

/** Per user: why their row looks the way it does, for a member list. */
export async function managedViews(
	groups: IGroupStore | undefined,
	records: readonly ProvenanceRecord[]
): Promise<Map<string, ManagedView>> {
	const names = new Map<string, string>();
	const out = new Map<string, ManagedView>();
	for (const record of records) {
		const sources: ManagedSourceView[] = [];
		for (const { source, role } of record.sources) {
			let label: string;
			if (source.kind === 'idp_role') {
				label = source.role;
			} else {
				if (!names.has(source.groupId)) {
					const group = await groups?.getGroup(S, source.groupId);
					names.set(source.groupId, group?.name ?? source.groupId);
				}
				label = names.get(source.groupId)!;
			}
			sources.push({
				kind: source.kind,
				id: grantSourceId(source),
				label,
				...(role ? { role } : {})
			});
		}
		if (sources.length > 0) out.set(record.userId, { baseline: record.baseline, sources });
	}
	return out;
}
