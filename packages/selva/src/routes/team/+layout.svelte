<script lang="ts">
	import { page } from '$app/state';
	import { PageContent, SideNav, type SideNavItem } from '@selvajs/ui';
	import {
		Gauge,
		Users,
		FolderKanban,
		Activity,
		Link2,
		SlidersHorizontal,
		RotateCcw,
		Server,
		KeyRound,
		UsersRound
	} from '@lucide/svelte';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import { isSingleOrg, singleOrgNavItems } from '#lib/settings-area.js';
	import type { Organization, OrgPermission } from '@selvajs/platform';

	interface LayoutProps {
		data: {
			ctx: { orgPermissions: OrgPermission[]; mayHoldApiTokens: boolean } | null;
			org: Organization | null;
		};
		children?: import('svelte').Snippet;
	}
	let { data, children }: LayoutProps = $props();

	const orgPerms = $derived<OrgPermission[]>(data.ctx?.orgPermissions ?? []);
	const can = (p: OrgPermission) => orgPerms.includes(p);
	const enableSharing = $derived(!!page.data.flags?.enableSharing);

	const teamItems = () =>
		[
			{ href: '/team', label: 'General', icon: Gauge, show: true },
			{
				href: '/team/members',
				label: 'Members & roles',
				icon: Users,
				match: 'prefix' as const,
				show: can('manage_org_members')
			},
			{
				href: '/team/groups',
				label: 'Groups',
				icon: UsersRound,
				match: 'prefix' as const,
				show: !!page.data.flags?.groups && can('manage_org_members')
			},
			{
				href: '/team/projects',
				label: 'Projects',
				icon: FolderKanban,
				match: 'prefix' as const,
				show: can('manage_projects')
			},
			{
				href: '/team/reclaim',
				label: 'Reclaim',
				icon: RotateCcw,
				match: 'prefix' as const,
				// `manage_org_members` is owner/admin-only by spec (§3) — never
				// granted to regular members. Mirrors the §5 `canReclaim` rule
				// (org owner/admin in `actingOrgId`). The page server runs the
				// load-bearing role check; this just keeps the link out of
				// the wrong sidebar.
				show: can('manage_org_members')
			},
			{
				href: '/team/activity',
				label: 'Activity',
				icon: Activity,
				match: 'prefix' as const,
				show: true
			},
			{
				href: '/team/shares',
				label: 'Share links',
				icon: Link2,
				match: 'prefix' as const,
				show: enableSharing && can('manage_definitions')
			},
			{
				href: '/team/tokens',
				label: 'API tokens',
				icon: KeyRound,
				match: 'prefix' as const,
				show: !!data.ctx?.mayHoldApiTokens
			},
			{
				href: '/team/compute',
				label: 'Compute',
				icon: Server,
				match: 'prefix' as const,
				show: can('manage_org_compute')
			},
			{
				href: '/team/settings',
				label: 'Settings',
				icon: SlidersHorizontal,
				match: 'prefix' as const,
				show: can('manage_org_members')
			}
		].filter((i) => i.show) satisfies (SideNavItem & { show: boolean })[];

	const items = $derived<SideNavItem[]>(isSingleOrg() ? singleOrgNavItems() : teamItems());

	const showSlug = $derived(
		!!data.org && data.org.slug !== data.org.name.toLowerCase().replace(/\s+/g, '-')
	);

	function orgInitials(name: string): string {
		return name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]!.toUpperCase())
			.join('');
	}
</script>

<!-- Declared outside <SideNav> so it can be left out: SideNav pads around any header it gets,
     so an empty one pushes this menu 12px below the one on `/admin`. -->
{#snippet orgChip()}
	{#if data.org}
		<div class="border-border bg-selected flex items-center gap-2 rounded-md border px-2.5 py-2">
			<span
				class="bg-primary/15 text-primary flex h-6 w-6 shrink-0 items-center justify-center rounded-sm font-mono text-[11px] font-semibold"
			>
				{orgInitials(data.org.name)}
			</span>
			<div class="min-w-0 flex-1">
				<p class="truncate text-sm leading-tight font-medium">{data.org.name}</p>
				{#if showSlug}
					<p class="text-muted-foreground truncate font-mono text-[10px]">{data.org.slug}</p>
				{/if}
			</div>
		</div>
	{/if}
{/snippet}

<AppHeader>
	{#snippet sidenav()}
		<SideNav
			{items}
			eyebrow={isSingleOrg() ? 'Settings' : 'Organization'}
			header={data.org && !isSingleOrg() ? orgChip : undefined}
			border={false}
		/>
	{/snippet}

	<PageContent>
		{@render children?.()}
	</PageContent>
</AppHeader>
