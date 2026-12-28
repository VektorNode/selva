import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { Project } from '@selvajs/platform';
import { SYSTEM_CONTEXT, canManage, hasPermission } from '@selvajs/platform';
import { flag, getProjectProvider, getTenancy } from '#lib/server/providers.server.js';
import { projectAccessInputFromRowsWith } from '@selvajs/server/access';
import { resolveAccessibleProjects } from '@selvajs/server/definitions';
import { accessDepsFromConfig } from '#lib/server/access.server.js';

export interface ProjectRow extends Project {
	memberCount: number;
	/** The caller may delete it and, for a platform project, open its access page. */
	canManage: boolean;
}

/**
 * Org project management. Gated on `manage_projects`, which §11 says an admin
 * may grant a plain org `member` — so the gate says "may administer projects",
 * never "may see every project".
 *
 * Rows therefore come from `resolveAccessibleProjects`, the same `canView`
 * filter the library and `/projects` use, not from a raw `listProjects`. That
 * listing is unfiltered on the local provider (`LocalProjectStore.listProjects`
 * takes `_ctx`) and filtered by RLS on Supabase, so relying on it would have
 * made this page mean different things per deployment — and on local it named
 * every private project in the org, with a live Delete button beside each.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const ctx = locals.ctx;
	if (!ctx) redirect(303, '/login');
	if (!hasPermission(ctx, 'manage_projects')) redirect(303, '/team');

	const orgId = ctx.actingOrgId;
	if (!orgId) {
		return { projects: [] as ProjectRow[], canCreate: false, canCreatePlatform: false };
	}

	const isAdmin = hasPermission(ctx, 'instance_admin');
	const singleOrg = getTenancy() === 'single';

	let rows: ProjectRow[] = [];

	try {
		const deps = accessDepsFromConfig(locals.providers);
		const access = await resolveAccessibleProjects(ctx, deps);
		// With several orgs a platform project belongs to none of them, whoever hosts
		// it, so it is listed on `/admin/projects` instead.
		const inOrg = access.projects.filter((p) =>
			p.visibility === 'platform' ? singleOrg : p.orgId === orgId
		);
		const store = getProjectProvider();
		// Counting members of a project the caller can already view is a
		// leadership read, not a second visibility decision — the filter
		// above is what made this project nameable at all.
		const counts = await store
			.countProjectMembers(
				SYSTEM_CONTEXT,
				inOrg.map((p) => p.id)
			)
			.catch(() => new Map<string, number>());
		rows = inOrg.map((project) => ({
			...project,
			memberCount: counts.get(project.id) ?? 0,
			canManage:
				isAdmin ||
				canManage(
					projectAccessInputFromRowsWith({ deps }, ctx, project, {
						member: access.memberByProjectId.get(project.id) ?? null
					})
				)
		}));
	} catch {
		// non-fatal — show empty
	}

	return {
		projects: rows,
		canCreate: true,
		canCreatePlatform: singleOrg && isAdmin && flag('ENABLE_PLATFORM_PROJECTS')
	};
};
