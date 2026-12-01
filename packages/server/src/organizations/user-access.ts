import { SYSTEM_CONTEXT, listAll } from '@selvajs/platform';
import type {
	ILogger,
	IOrgStore,
	IPlatformProjectGrantStore,
	IProjectStore,
	OrgMember,
	OrgPermission,
	OrgRole,
	Organization,
	Project,
	ProjectRole,
	ProjectVisibility
} from '@selvajs/platform';
import { listAllOrgMembers } from './list-all-members.js';

export interface OrgRef {
	id: string;
	name: string;
	slug: string;
}

export interface UserOrgMembership {
	org: OrgRef;
	role: OrgRole;
	permissions: OrgPermission[];
}

/**
 * Every org's roster, folded into `userId → memberships`. One roster read per
 * org, so a people list costs the same whether it shows 5 users or 500.
 */
export async function listMembershipsByUser(
	orgs: IOrgStore,
	log?: ILogger
): Promise<Map<string, UserOrgMembership[]>> {
	const allOrgs = await listAll((p) => orgs.listOrgs(SYSTEM_CONTEXT, p));
	const rosters = await Promise.all(allOrgs.map((o) => listAllOrgMembers(orgs, o.id, log)));
	const byUser = new Map<string, UserOrgMembership[]>();
	allOrgs.forEach((org, i) => {
		for (const m of rosters[i]) {
			const list = byUser.get(m.userId) ?? [];
			list.push(toMembership(org, m));
			byUser.set(m.userId, list);
		}
	});
	for (const list of byUser.values()) list.sort((a, b) => a.org.name.localeCompare(b.org.name));
	return byUser;
}

export interface UserProjectSummary {
	projects: { id: string; name: string; role: ProjectRole }[];
	/** Private projects the viewer is not a member of: counted, never named. */
	hiddenPrivateProjects: number;
}

/**
 * Every user's project memberships, for a people list. One member listing per
 * project, so the cost follows the project count, not the user count. Same
 * naming rule as `getUserAccess`.
 */
export async function listProjectsByUser(
	deps: Pick<UserAccessDeps, 'orgs'> & {
		projects: Pick<IProjectStore, 'listProjects' | 'listProjectMembers'>;
	},
	viewerId: string
): Promise<Map<string, UserProjectSummary>> {
	const allOrgs = await listAll((p) => deps.orgs.listOrgs(SYSTEM_CONTEXT, p));
	const projects = (
		await Promise.all(
			allOrgs.map((o) => listAll((p) => deps.projects.listProjects(SYSTEM_CONTEXT, o.id, p)))
		)
	)
		.flat()
		.filter((p) => p.visibility !== 'platform');
	const rosters = await Promise.all(
		projects.map((project) =>
			listAll((p) => deps.projects.listProjectMembers(SYSTEM_CONTEXT, project.id, p))
		)
	);

	const byUser = new Map<string, UserProjectSummary>();
	projects.forEach((project, i) => {
		const roster = rosters[i];
		const named = project.visibility !== 'private' || roster.some((m) => m.userId === viewerId);
		for (const m of roster) {
			const summary = byUser.get(m.userId) ?? { projects: [], hiddenPrivateProjects: 0 };
			if (named) summary.projects.push({ id: project.id, name: project.name, role: m.role });
			else summary.hiddenPrivateProjects++;
			byUser.set(m.userId, summary);
		}
	});
	for (const s of byUser.values()) s.projects.sort((a, b) => a.name.localeCompare(b.name));
	return byUser;
}

export interface UserProjectAccess {
	id: string;
	name: string;
	slug: string;
	visibility: ProjectVisibility;
	role: ProjectRole;
	viewerIsOwner: boolean;
}

export interface UserOrgAccess extends UserOrgMembership {
	projects: UserProjectAccess[];
	/** Projects the user isn't a member of, under the same naming rule. */
	otherProjects: { id: string; name: string; viewerIsOwner: boolean }[];
	/** Private projects the user is a member of and the viewer is not: counted, never named. */
	hiddenPrivateProjects: number;
}

export interface UserPlatformGrant {
	grantId: string;
	project: { id: string; name: string; hostOrgName: string };
	canSolve: boolean;
	/** Absent for a grant made to the user directly. */
	viaOrg?: OrgRef;
}

export interface UserAccess {
	orgs: UserOrgAccess[];
	platformGrants: UserPlatformGrant[];
}

export interface UserAccessDeps {
	orgs: Pick<IOrgStore, 'listOrgs' | 'getOrgMembersFor'>;
	projects: Pick<IProjectStore, 'listProjects' | 'getProjectMembersFor'>;
	/** `null` when platform projects are off: no grants are looked up. */
	grants: Pick<IPlatformProjectGrantStore, 'listByProjects'> | null;
}

/**
 * What `userId` can reach, as `viewerId` may see it. Reads as system: the
 * caller has already passed the `manage_instance_users` gate, and the
 * private-project count below is the line that keeps this from becoming a
 * content bypass. Instance admins get no content access (permissions.md §2),
 * so a private project is named only when the viewer is a member of it too.
 */
export async function getUserAccess(
	deps: UserAccessDeps,
	viewerId: string,
	userId: string
): Promise<UserAccess> {
	const allOrgs = await listAll((p) => deps.orgs.listOrgs(SYSTEM_CONTEXT, p));
	const memberRows = await deps.orgs.getOrgMembersFor(
		SYSTEM_CONTEXT,
		allOrgs.map((o) => o.id),
		userId
	);
	const memberOrgs = allOrgs.filter((o) => memberRows.get(o.id));
	const memberOrgIds = new Set(memberOrgs.map((o) => o.id));

	// A user grant can point at a platform project in any org, so with grants on
	// every org's projects are read; otherwise only the user's own orgs matter.
	const orgsToScan = deps.grants ? allOrgs : memberOrgs;
	const projectsByOrg = new Map<string, Project[]>(
		await Promise.all(
			orgsToScan.map(
				async (o) =>
					[o.id, await listAll((p) => deps.projects.listProjects(SYSTEM_CONTEXT, o.id, p))] as const
			)
		)
	);

	const memberProjectIds = memberOrgs.flatMap((o) =>
		(projectsByOrg.get(o.id) ?? []).filter((p) => p.visibility !== 'platform').map((p) => p.id)
	);
	const [userProjectRows, viewerProjectRows] = await Promise.all([
		deps.projects.getProjectMembersFor(SYSTEM_CONTEXT, memberProjectIds, userId),
		viewerId === userId
			? null
			: deps.projects.getProjectMembersFor(SYSTEM_CONTEXT, memberProjectIds, viewerId)
	]);

	const orgs: UserOrgAccess[] = memberOrgs.map((org) => {
		const projects: UserProjectAccess[] = [];
		const otherProjects: UserOrgAccess['otherProjects'] = [];
		let hiddenPrivateProjects = 0;
		for (const p of projectsByOrg.get(org.id) ?? []) {
			if (p.visibility === 'platform') continue;
			const row = userProjectRows.get(p.id);
			// Null viewer rows mean the viewer is looking at themselves.
			const viewerRow = (viewerProjectRows ?? userProjectRows).get(p.id);
			const named = p.visibility !== 'private' || !!viewerRow;
			const viewerIsOwner = viewerRow?.role === 'owner';
			if (!row) {
				if (named) otherProjects.push({ id: p.id, name: p.name, viewerIsOwner });
				continue;
			}
			if (!named) {
				hiddenPrivateProjects++;
				continue;
			}
			projects.push({
				id: p.id,
				name: p.name,
				slug: p.slug,
				visibility: p.visibility,
				role: row.role,
				viewerIsOwner
			});
		}
		projects.sort((a, b) => a.name.localeCompare(b.name));
		otherProjects.sort((a, b) => a.name.localeCompare(b.name));
		return {
			...toMembership(org, memberRows.get(org.id)!),
			projects,
			otherProjects,
			hiddenPrivateProjects
		};
	});
	orgs.sort((a, b) => a.org.name.localeCompare(b.org.name));

	const platformGrants: UserPlatformGrant[] = [];
	if (deps.grants) {
		const orgById = new Map(allOrgs.map((o) => [o.id, o]));
		const platformProjects = [...projectsByOrg.values()]
			.flat()
			.filter((p) => p.visibility === 'platform');
		const grantsByProject = await deps.grants.listByProjects(
			SYSTEM_CONTEXT,
			platformProjects.map((p) => p.id)
		);
		for (const p of platformProjects) {
			for (const g of grantsByProject.get(p.id) ?? []) {
				const direct = g.granteeType === 'user' && g.granteeId === userId;
				const viaOrg = g.granteeType === 'org' && memberOrgIds.has(g.granteeId);
				if (!direct && !viaOrg) continue;
				const grantOrg = viaOrg ? orgById.get(g.granteeId) : undefined;
				platformGrants.push({
					grantId: g.id,
					project: {
						id: p.id,
						name: p.name,
						hostOrgName: orgById.get(p.orgId)?.name ?? '(unknown org)'
					},
					canSolve: g.canSolve,
					viaOrg: grantOrg ? toOrgRef(grantOrg) : undefined
				});
			}
		}
		platformGrants.sort((a, b) => a.project.name.localeCompare(b.project.name));
	}

	return { orgs, platformGrants };
}

function toOrgRef(org: Organization): OrgRef {
	return { id: org.id, name: org.name, slug: org.slug };
}

function toMembership(org: Organization, m: OrgMember): UserOrgMembership {
	return { org: toOrgRef(org), role: m.role, permissions: [...m.permissions] };
}
