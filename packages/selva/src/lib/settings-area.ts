import { page } from '$app/state';
import { singleOrgSettingsNav, type NavLink } from '#lib/components/nav-items.js';

/** `/admin` and `/team` are one Settings area on a single-org instance. */
export function isSingleOrg(): boolean {
	return page.data.tenancy === 'single';
}

/** Eyebrow and tab-title prefix for a page in `/admin` or `/team`. */
export function areaLabel(area: 'admin' | 'team'): string {
	if (isSingleOrg()) return 'Settings';
	return area === 'admin' ? 'Admin' : 'Team';
}

/** The merged side nav, built from the root layout's data. */
export function singleOrgNavItems(): NavLink[] {
	const ctx = page.data.ctx;
	const flags = page.data.flags ?? {};
	return singleOrgSettingsNav({
		platformPermissions: ctx?.platformPermissions ?? [],
		orgPermissions: ctx?.orgPermissions ?? [],
		mayHoldApiTokens: !!ctx?.mayHoldApiTokens,
		enableSharing: !!flags.enableSharing,
		auditAvailable: !!flags.audit,
		platformProjectsEnabled: !!flags.platformProjects,
		groupsAvailable: !!flags.groups,
		directoryAvailable: !!flags.directory
	});
}
