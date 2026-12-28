<script lang="ts">
	import { PageContent, SideNav, type SideNavItem } from '@selvajs/ui';
	import {
		Gauge,
		Building2,
		Folders,
		Users,
		Network,
		Server,
		Settings,
		ScrollText
	} from '@lucide/svelte';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import { isSingleOrg, singleOrgNavItems } from '#lib/settings-area.js';
	import type { OrgPermission, PlatformPermission, TenancyMode } from '@selvajs/platform';

	interface LayoutData {
		platformPermissions: PlatformPermission[];
		orgPermissions: OrgPermission[];
		auditAvailable: boolean;
		platformProjectsEnabled: boolean;
		tenancy: TenancyMode;
		directoryAvailable: boolean;
	}
	interface LayoutProps {
		data: LayoutData;
		children?: import('svelte').Snippet;
	}
	let { data, children }: LayoutProps = $props();

	// Client-side gate — `instance_admin` implies every perm.
	const can = (p: PlatformPermission | OrgPermission) => {
		if (data.platformPermissions.includes('instance_admin')) return true;
		if (data.platformPermissions.includes(p as PlatformPermission)) return true;
		return data.orgPermissions.includes(p as OrgPermission);
	};

	const adminItems = () =>
		[
			{ href: '/admin', label: 'General', icon: Gauge, show: true },
			{
				href: '/admin/organizations',
				label: 'Organizations',
				icon: Building2,
				match: 'prefix' as const,
				show: can('instance_admin') && data.tenancy !== 'single'
			},
			{
				href: '/admin/projects',
				label: 'Platform projects',
				icon: Folders,
				match: 'prefix' as const,
				show: can('instance_admin') && data.platformProjectsEnabled
			},
			{
				href: '/admin/users',
				label: 'People',
				icon: Users,
				match: 'prefix' as const,
				show: can('manage_instance_users')
			},
			{
				href: '/admin/directory',
				label: 'Directory',
				icon: Network,
				match: 'prefix' as const,
				show: can('manage_instance_users') && data.directoryAvailable
			},
			{
				href: '/admin/compute',
				label: 'Compute',
				icon: Server,
				match: 'prefix' as const,
				show: can('manage_compute')
			},
			{
				href: '/admin/system',
				label: 'System',
				icon: Settings,
				match: 'prefix' as const,
				show: can('manage_updates')
			},
			{
				href: '/admin/audit',
				label: 'Audit log',
				icon: ScrollText,
				match: 'prefix' as const,
				show: can('instance_admin') && data.auditAvailable
			}
		].filter((i) => i.show) satisfies (SideNavItem & { show: boolean })[];

	const items = $derived<SideNavItem[]>(isSingleOrg() ? singleOrgNavItems() : adminItems());
</script>

<AppHeader>
	{#snippet sidenav()}
		<SideNav {items} eyebrow={isSingleOrg() ? 'Settings' : 'Platform'} border={false} />
	{/snippet}

	<PageContent>
		{@render children?.()}
	</PageContent>
</AppHeader>
