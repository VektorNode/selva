<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import { Button, Card, EmptyState, Input, Label, SectionHeader } from '@selvajs/ui';
	import { ChevronRight, Plus, UsersRound } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import type { Group } from '@selvajs/platform';
	import type { TeamGroupsData } from '#lib/server/team-groups.server.js';
	import { GroupApi, initialOf } from './_components/group-api.svelte';

	let { data }: { data: TeamGroupsData } = $props();

	const AVATAR_STACK = 5;
	const api = new GroupApi(() => data.orgId);
	const labelOf = (userId: string) => data.people.find((p) => p.userId === userId)?.label ?? userId;
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	let showCreate = $state(false);
	let newName = $state('');

	async function createGroup() {
		const name = newName.trim();
		if (!name) return;
		const group = await api.send<Group>(
			'',
			'POST',
			{ name },
			{ success: `Group ${name} created`, refresh: false }
		);
		if (group?.id) await goto(`/team/groups/${group.id}`);
	}
</script>

<svelte:head>
	<title>{areaLabel('team')} · Groups</title>
</svelte:head>

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('team')}
		title="Groups"
		description="A group gives its members an org role and project roles. Selva writes them as ordinary memberships and keeps them in step with the group."
	>
		{#snippet actions()}
			{#if data.orgId}
				<Button
					onclick={() => (showCreate = !showCreate)}
					variant={showCreate ? 'outline' : 'default'}
				>
					<Plus class="mr-2 h-4 w-4" />
					New group
				</Button>
			{/if}
		{/snippet}
	</SectionHeader>

	{#if !data.orgId}
		<EmptyState
			icon={UsersRound}
			title="No active organization"
			description="Switch orgs from the user menu."
		/>
	{:else}
		{#if showCreate}
			<Card.Root>
				<Card.Content>
					<form
						class="flex flex-wrap items-end gap-2"
						onsubmit={(e) => {
							e.preventDefault();
							createGroup();
						}}
					>
						<div class="min-w-60 flex-1 space-y-1.5">
							<Label for="new-group-name">Name</Label>
							<Input id="new-group-name" bind:value={newName} maxlength={100} required />
						</div>
						<Button type="submit" disabled={api.busy || !newName.trim()}>Create</Button>
					</form>
				</Card.Content>
			</Card.Root>
		{/if}

		{#if data.groups.length === 0}
			<EmptyState
				icon={UsersRound}
				title="No groups yet"
				description="Create a group to hand the same roles to several people at once."
			/>
		{:else}
			<Card.Root variant="flush">
				<ul class="divide-border divide-y">
					{#each data.groups as group (group.id)}
						<li>
							<a
								href={`/team/groups/${group.id}`}
								class="hover:bg-hover flex items-center gap-4 px-4 py-3 transition-colors"
							>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium">{group.name}</p>
									<p class="text-muted-foreground truncate text-xs">
										{plural(group.members.length, 'member', 'members')}
										· {group.grants.orgRole ? `org ${group.grants.orgRole}` : 'no org role'}
										· {plural(group.grants.projects.length, 'project', 'projects')}
										{#if group.directory}
											· from {group.directoryName ?? 'an unlinked directory group'}
										{/if}
									</p>
								</div>
								{#if group.members.length > 0}
									<div class="hidden shrink-0 items-center -space-x-1.5 sm:flex" aria-hidden="true">
										{#each group.members.slice(0, AVATAR_STACK) as userId (userId)}
											<span
												class="bg-selected ring-card text-2xs flex h-6 w-6 items-center justify-center rounded-full font-medium ring-2"
												title={labelOf(userId)}
											>
												{initialOf(labelOf(userId))}
											</span>
										{/each}
										{#if group.members.length > AVATAR_STACK}
											<span
												class="bg-muted text-muted-foreground ring-card text-2xs flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 font-medium ring-2"
											>
												+{group.members.length - AVATAR_STACK}
											</span>
										{/if}
									</div>
								{/if}
								<ChevronRight class="text-muted-foreground h-4 w-4 shrink-0" />
							</a>
						</li>
					{/each}
				</ul>
			</Card.Root>
		{/if}
	{/if}
</div>
