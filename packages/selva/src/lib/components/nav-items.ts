import {
	LayoutGrid,
	GitBranch,
	Users,
	Shield,
	Settings,
	Gauge,
	FolderKanban,
	Folders,
	RotateCcw,
	Server,
	Link2,
	KeyRound,
	ScrollText,
	Activity,
	Building2,
	UsersRound,
	Network
} from '@lucide/svelte';
import type { Component } from 'svelte';
import type { OrgPermission, PlatformPermission, TenancyMode } from '@selvajs/platform';
import { ALL_ORG_PERMISSIONS, OPERATOR_PLATFORM_PERMISSIONS } from '@selvajs/platform';

export interface NavLink {
	href: string;
	label: string;
	description?: string;
	icon: Component;
	match: 'exact' | 'prefix';
	/** Further prefixes that mark the link active: one Settings link spans `/admin` and `/team`. */
	alsoActive?: string[];
}

// The desktop header and the phone menu both read these, so a link gated here can't show
// in one and not the other.

export function mainNavLinks(ctx?: {
	platformPermissions?: string[];
	orgPermissions?: string[];
}): NavLink[] {
	const canManageProjects =
		(ctx?.platformPermissions ?? []).includes('instance_admin') ||
		(ctx?.orgPermissions ?? []).some((p) => p === 'manage_definitions' || p === 'manage_projects');

	return [
		{ href: '/library', label: 'Library', icon: LayoutGrid, match: 'prefix' as const, show: true },
		{
			href: '/projects',
			label: 'Projects',
			icon: GitBranch,
			match: 'prefix' as const,
			show: canManageProjects
		}
	].filter((i) => i.show);
}

export function settingsLinks({
	platformPermissions = [],
	orgPermissions = [],
	mayHoldApiTokens = false,
	tenancy = 'multi'
}: {
	platformPermissions?: PlatformPermission[];
	orgPermissions?: OrgPermission[];
	/** `/team/tokens` is the only `/team` page some API-token holders can use. */
	mayHoldApiTokens?: boolean;
	tenancy?: TenancyMode;
}): NavLink[] {
	const isPlatformAdmin = platformPermissions.includes('instance_admin');
	// Derived from the schemas, never re-listed: a hand-copied array still type-checks after a
	// permission is added, and the link would silently stop appearing for whoever holds the new one.
	const showAdmin =
		isPlatformAdmin || OPERATOR_PLATFORM_PERMISSIONS.some((p) => platformPermissions.includes(p));
	const showTeam =
		isPlatformAdmin ||
		mayHoldApiTokens ||
		ALL_ORG_PERMISSIONS.some((p) => orgPermissions.includes(p));

	// One org on the instance: Admin and Team describe the same people, so they are one Settings area.
	if (tenancy === 'single') {
		if (!showAdmin && !showTeam) return [];
		return [
			{
				href: showAdmin ? '/admin' : '/team',
				label: 'Settings',
				description: 'People, projects, compute and instance settings',
				icon: Settings,
				match: 'prefix',
				alsoActive: ['/admin', '/team']
			}
		];
	}

	return [
		{
			href: '/team',
			label: 'Team',
			description: 'Members, projects, and org-wide settings',
			icon: Users,
			match: 'prefix' as const,
			show: showTeam
		},
		{
			href: '/admin',
			label: 'Admin',
			description: 'Platform configuration and instance settings',
			icon: Shield,
			match: 'prefix' as const,
			show: showAdmin
		}
	].filter((i) => i.show);
}

export function isActiveLink(link: NavLink, pathname: string): boolean {
	if (link.alsoActive?.some((p) => pathname.startsWith(p))) return true;
	return link.match === 'prefix' ? pathname.startsWith(link.href) : pathname === link.href;
}

export interface SettingsNavInput {
	platformPermissions: PlatformPermission[];
	orgPermissions: OrgPermission[];
	mayHoldApiTokens: boolean;
	enableSharing: boolean;
	auditAvailable: boolean;
	platformProjectsEnabled: boolean;
	/** The data provider stores groups. */
	groupsAvailable?: boolean;
	/** The auth provider reads a directory (Entra). */
	directoryAvailable?: boolean;
}

/**
 * The single-org Settings side nav: the `/admin` and `/team` pages in one list.
 * Where both areas have a page for the same thing (people, compute, general),
 * the instance page wins when the viewer may open it; it covers the org one.
 * Each page still runs its own permission check.
 */
export function singleOrgSettingsNav(input: SettingsNavInput): NavLink[] {
	const isPlatformAdmin = input.platformPermissions.includes('instance_admin');
	const has = (p: PlatformPermission | OrgPermission) =>
		isPlatformAdmin ||
		input.platformPermissions.includes(p as PlatformPermission) ||
		input.orgPermissions.includes(p as OrgPermission);
	const isOperator =
		isPlatformAdmin ||
		OPERATOR_PLATFORM_PERMISSIONS.some((p) => input.platformPermissions.includes(p));
	const showAudit = isPlatformAdmin && input.auditAvailable;

	const items: (NavLink & { show: boolean })[] = [
		{
			href: isOperator ? '/admin' : '/team',
			label: 'General',
			icon: Gauge,
			match: 'exact',
			show: true
		},
		{
			href: has('manage_instance_users') ? '/admin/users' : '/team/members',
			label: 'People',
			icon: Users,
			match: 'prefix',
			show: has('manage_instance_users') || has('manage_org_members')
		},
		{
			href: '/team/groups',
			label: 'Groups',
			icon: UsersRound,
			match: 'prefix',
			show: !!input.groupsAvailable && has('manage_org_members')
		},
		{
			href: '/admin/directory',
			label: 'Directory',
			icon: Network,
			match: 'prefix',
			show: !!input.directoryAvailable && has('manage_instance_users')
		},
		{
			href: '/team/projects',
			label: 'Projects',
			icon: FolderKanban,
			match: 'prefix',
			show: has('manage_projects')
		},
		{
			href: '/admin/projects',
			label: 'Platform projects',
			icon: Folders,
			match: 'prefix',
			show: isPlatformAdmin && input.platformProjectsEnabled
		},
		{
			href: '/team/reclaim',
			label: 'Reclaim',
			icon: RotateCcw,
			match: 'prefix',
			show: has('manage_org_members')
		},
		{
			href: has('manage_compute') ? '/admin/compute' : '/team/compute',
			label: 'Compute',
			icon: Server,
			match: 'prefix',
			show: has('manage_compute') || has('manage_org_compute')
		},
		{
			href: '/team/shares',
			label: 'Share links',
			icon: Link2,
			match: 'prefix',
			show: input.enableSharing && has('manage_definitions')
		},
		{
			href: '/team/tokens',
			label: 'API tokens',
			icon: KeyRound,
			match: 'prefix',
			show: input.mayHoldApiTokens
		},
		{
			href: '/admin/audit',
			label: 'Audit log',
			icon: ScrollText,
			match: 'prefix',
			show: showAudit
		},
		{
			href: '/team/activity',
			label: 'Activity',
			icon: Activity,
			match: 'prefix',
			show: !showAudit
		},
		{
			href: '/team/settings',
			label: 'Organization',
			icon: Building2,
			match: 'prefix',
			show: has('manage_org_members')
		},
		{
			href: '/admin/system',
			label: 'System',
			icon: Settings,
			match: 'prefix',
			show: has('manage_updates')
		}
	];
	return items.filter((i) => i.show).map(({ show: _show, ...link }) => link);
}
