<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';
	import type { UserRow } from './+page.server';
	import UserAvatar from '#lib/components/UserAvatar.svelte';
	import { primaryLabel, emailSubtitle } from '#lib/user-display.js';
	import { PERMISSION_LABELS, ROLE_TONE } from '#lib/permission-labels.js';

	interface Props {
		user: UserRow;
		/** Show the role alone: with one org its name is noise. */
		singleOrg?: boolean;
	}

	let { user, singleOrg = false }: Props = $props();

	const label = $derived(primaryLabel(user, user.id));
	const email = $derived(emailSubtitle(user));

	// `instance_admin` passes every platform check, so listing the rest beside it says nothing.
	const instancePermissions = $derived(
		(user.platformPermissions.includes('instance_admin')
			? (['instance_admin'] as const)
			: user.platformPermissions
		)
			.map((p) => PERMISSION_LABELS[p])
			.join(', ')
	);

	const PROJECTS_SHOWN = 2;
	const named = $derived(user.projects.projects);
	const hidden = $derived(user.projects.hiddenPrivateProjects);
	const projectNames = $derived(
		named
			.slice(0, PROJECTS_SHOWN)
			.map((p) => p.name)
			.join(', ')
	);
	const moreProjects = $derived(Math.max(0, named.length - PROJECTS_SHOWN) + hidden);
</script>

<a
	href={`/admin/users/${encodeURIComponent(user.id)}`}
	class="hover:bg-hover flex items-center gap-3 px-4 py-3"
>
	<UserAvatar name={label} />

	<div class="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-4 gap-y-1 @xl/people:grid-cols-12">
		<div class="min-w-0 @xl/people:col-span-4">
			<p class="flex items-center gap-2 text-sm font-medium">
				<span class="truncate">{label}</span>
				{#if user.disabled}
					<span class="bg-muted text-muted-foreground text-2xs shrink-0 rounded-sm px-1.5 py-0.5">
						Disabled
					</span>
				{/if}
			</p>
			{#if email}<p class="text-muted-foreground truncate text-xs">{email}</p>{/if}
		</div>

		<div class="min-w-0 @xl/people:col-span-3">
			<div class="flex flex-wrap gap-1">
				{#each singleOrg ? user.memberships.slice(0, 1) : user.memberships as m (m.org.id)}
					<span
						class={`text-2xs rounded-sm border px-1.5 py-0.5 capitalize ${ROLE_TONE[m.role]}`}
						title={`${m.role} in ${m.org.name}`}
					>
						{singleOrg ? m.role : `${m.org.name} · ${m.role}`}
					</span>
				{:else}
					<span class="text-faint-foreground text-xs">No organization</span>
				{/each}
			</div>
			{#if instancePermissions}
				<p class="text-muted-foreground mt-1 truncate text-xs" title={instancePermissions}>
					{instancePermissions}
				</p>
			{/if}
		</div>

		<p
			class="text-muted-foreground flex min-w-0 gap-1 text-xs @xl/people:col-span-3"
			title={named.map((p) => `${p.name} (${p.role})`).join(', ')}
		>
			{#if projectNames}
				<span class="truncate">{projectNames}</span>
				{#if moreProjects > 0}<span class="shrink-0">+{moreProjects}</span>{/if}
			{:else if hidden > 0}
				{hidden} private
			{:else}
				<span class="text-faint-foreground">No projects</span>
			{/if}
		</p>

		<p class="text-muted-foreground text-xs @xl/people:col-span-2 @xl/people:text-right">
			<span class="@xl/people:hidden">Last sign-in:</span>
			{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : 'Never'}
		</p>
	</div>

	<ChevronRight class="text-faint-foreground h-4 w-4 shrink-0" />
</a>
