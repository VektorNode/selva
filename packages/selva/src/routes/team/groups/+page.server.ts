import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { AuthUser, Group, OrgRole } from '@selvajs/platform';
import { SYSTEM_CONTEXT, hasPermission, listAll } from '@selvajs/platform';
import {
	getAuthProvider,
	getDataProvider,
	getOrganizationProvider,
	getProjectProvider,
	getUserProfileStore
} from '#lib/server/providers.server.js';

export interface GroupRow extends Group {
	members: string[];
	/** The directory's name for a linked group; null once the instance unlinked it. */
	directoryName: string | null;
}

export interface PersonOption {
	userId: string;
	label: string;
}

/**
 * Team → Groups. Reads as system after the gate: the stores are written only by the group
 * routes, which run every grant and member check again.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const ctx = locals.ctx;
	if (!ctx) redirect(303, '/login');
	const groups = getDataProvider().groups;
	if (!groups) error(404, 'Groups are not available on this instance.');
	if (!hasPermission(ctx, 'manage_org_members')) redirect(303, '/team');

	const orgId = ctx.actingOrgId;
	if (!orgId) {
		return {
			orgId: null,
			groups: [] as GroupRow[],
			people: [] as PersonOption[],
			projects: [] as { id: string; name: string }[],
			linkedGroups: [] as { externalId: string; displayName: string }[],
			actorRole: null as OrgRole | null
		};
	}

	const orgs = getOrganizationProvider();
	const auth = getAuthProvider();
	const [all, memberRows, projects, linked] = await Promise.all([
		listAll((p) => groups.listGroups(SYSTEM_CONTEXT, orgId, p)),
		listAll((p) => orgs.listOrgMembers(SYSTEM_CONTEXT, orgId, p)),
		listAll((p) => getProjectProvider().listProjects(SYSTEM_CONTEXT, orgId, p)),
		auth.directory?.listLinkedGroups() ?? Promise.resolve([])
	]);
	const linkedNames = new Map(linked.map((g) => [g.externalId, g.displayName]));

	const rows: GroupRow[] = await Promise.all(
		all.map(async (g) => ({
			...g,
			members: await groups.listMembers(SYSTEM_CONTEXT, g.id),
			directoryName: g.directory ? (linkedNames.get(g.directory.externalId) ?? null) : null
		}))
	);
	rows.sort((a, b) => a.name.localeCompare(b.name));

	// Directory groups may hold people who are not in the org yet, so name everyone shown.
	const ids = [...new Set([...memberRows.map((m) => m.userId), ...rows.flatMap((g) => g.members)])];
	const [users, profiles] = await Promise.all([
		Promise.all(ids.map((id) => auth.getUser(id).catch(() => null as AuthUser | null))),
		getUserProfileStore().getProfiles(SYSTEM_CONTEXT, ids)
	]);
	const nameById = new Map(profiles.map((p) => [p.userId, p.displayName]));
	const emailById = new Map(users.filter((u): u is AuthUser => !!u).map((u) => [u.id, u.email]));
	const orgMemberIds = new Set(memberRows.map((m) => m.userId));
	const people: (PersonOption & { orgMember: boolean })[] = ids.map((userId) => ({
		userId,
		label: nameById.get(userId) ?? emailById.get(userId) ?? userId,
		orgMember: orgMemberIds.has(userId)
	}));
	people.sort((a, b) => a.label.localeCompare(b.label));

	// Only projects the actor may hand out: a group can grant nothing else, and a private
	// project's name is not theirs to see unless they own it.
	const ownRows = await getProjectProvider().getProjectMembersFor(
		SYSTEM_CONTEXT,
		projects.map((p) => p.id),
		ctx.userId
	);
	const grantable = hasPermission(ctx, 'instance_admin')
		? projects
		: projects.filter((p) => ownRows.get(p.id)?.role === 'owner');

	return {
		orgId,
		groups: rows,
		people,
		projects: grantable
			.map((p) => ({ id: p.id, name: p.name }))
			.sort((a, b) => a.name.localeCompare(b.name)),
		linkedGroups: linked.map((g) => ({ externalId: g.externalId, displayName: g.displayName })),
		actorRole: memberRows.find((m) => m.userId === ctx.userId)?.role ?? null
	};
};
