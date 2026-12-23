import type {
	DirectoryLink,
	IDirectory,
	IGroupStore,
	IProvenanceStore,
	PlatformPermission
} from '@selvajs/platform';
import { SYSTEM_CONTEXT as S } from '@selvajs/platform';
import { managedViews, type ManagedSourceView, type ManagedView } from './groups.js';

export interface UserManagedAccess {
	/** Groups the user is a member of, in any org. */
	groups: { id: string; name: string; orgId: string }[];
	directoryLink: DirectoryLink | null;
	/** Keyed by org id: why the org row looks the way it does. */
	orgs: Record<string, ManagedView>;
	/** Keyed by project id. */
	projects: Record<string, ManagedView>;
	/** Platform permissions an IdP role holds; one held only by hand is absent. */
	platformPermissions: { permission: PlatformPermission; sources: ManagedSourceView[] }[];
}

/** The managed side of one user's access, for the admin's person page. */
export async function userManagedAccess(
	deps: { groups?: IGroupStore; provenance?: IProvenanceStore; directory?: IDirectory },
	userId: string
): Promise<UserManagedAccess> {
	const out: UserManagedAccess = {
		groups: ((await deps.groups?.listGroupsForUser(S, userId)) ?? []).map((g) => ({
			id: g.id,
			name: g.name,
			orgId: g.orgId
		})),
		directoryLink: (await deps.directory?.getLink(userId)) ?? null,
		orgs: {},
		projects: {},
		platformPermissions: []
	};
	for (const record of (await deps.provenance?.listForUser(S, userId)) ?? []) {
		const view = (await managedViews(deps.groups, [record])).get(userId);
		if (!view) continue;
		const { target } = record;
		if (target.kind === 'org') out.orgs[target.orgId] = view;
		else if (target.kind === 'project') out.projects[target.projectId] = view;
		else out.platformPermissions.push({ permission: target.permission, sources: view.sources });
	}
	return out;
}
