<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
		Badge,
		Button,
		Card,
		ConfirmDialog,
		EmptyState,
		FilterableDropdown,
		Input,
		Label,
		SectionHeader,
		toast
	} from '@selvajs/ui';
	import { Plus, Trash2, UsersRound, X } from '@lucide/svelte';
	import { refreshAll } from '$app/navigation';
	import type { GroupGrants, GroupOrgRole, GroupProjectRole, OrgRole } from '@selvajs/platform';
	import type { GroupRow, PersonOption } from './+page.server';

	interface PageData {
		orgId: string | null;
		groups: GroupRow[];
		people: (PersonOption & { orgMember: boolean })[];
		projects: { id: string; name: string }[];
		linkedGroups: { externalId: string; displayName: string }[];
		actorRole: OrgRole | null;
	}
	let { data }: { data: PageData } = $props();

	const isOwner = $derived(data.actorRole === 'owner');
	const labelOf = (userId: string) => data.people.find((p) => p.userId === userId)?.label ?? userId;
	const projectName = (id: string) =>
		data.projects.find((p) => p.id === id)?.name ?? 'A project you can’t manage';

	const ORG_ROLE_ITEMS = [
		{ id: 'none', label: 'No org role' },
		{ id: 'member', label: 'member' },
		{ id: 'admin', label: 'admin' }
	];
	const PROJECT_ROLE_ITEMS = [
		{ id: 'viewer', label: 'viewer' },
		{ id: 'editor', label: 'editor' }
	];

	let busy = $state<string | null>(null);

	async function send(
		groupId: string | null,
		path: string,
		method: string,
		body?: unknown,
		success?: string
	): Promise<boolean> {
		busy = groupId ?? 'new';
		try {
			const res = await fetch(`/api/v1/orgs/${data.orgId}/groups${path}`, {
				method,
				headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || 'Could not save the group');
				return false;
			}
			if (success) toast.success(success);
			await refreshAll();
			return true;
		} catch {
			toast.error('Could not save the group');
			return false;
		} finally {
			busy = null;
		}
	}

	// ==========================================================================
	// Create
	// ==========================================================================
	let showCreate = $state(false);
	let newName = $state('');

	async function createGroup() {
		const name = newName.trim();
		if (!name) return;
		if (await send(null, '', 'POST', { name }, `Group ${name} created`)) {
			newName = '';
			showCreate = false;
		}
	}

	// ==========================================================================
	// Edit
	// ==========================================================================
	const saveGrants = (group: GroupRow, grants: GroupGrants) =>
		send(group.id, `/${group.id}`, 'PATCH', { grants }, 'Grants saved');

	function setOrgRole(group: GroupRow, value: string) {
		const orgRole = value === 'none' ? null : (value as GroupOrgRole);
		if (orgRole === group.grants.orgRole) return;
		saveGrants(group, { ...group.grants, orgRole });
	}

	function setProjectRole(group: GroupRow, projectId: string, role: GroupProjectRole) {
		saveGrants(group, {
			...group.grants,
			projects: group.grants.projects.map((p) => (p.projectId === projectId ? { ...p, role } : p))
		});
	}

	function removeProject(group: GroupRow, projectId: string) {
		saveGrants(group, {
			...group.grants,
			projects: group.grants.projects.filter((p) => p.projectId !== projectId)
		});
	}

	function addProject(group: GroupRow, projectId: string) {
		if (group.grants.projects.some((p) => p.projectId === projectId)) return;
		saveGrants(group, {
			...group.grants,
			projects: [...group.grants.projects, { projectId, role: 'viewer' }]
		});
	}

	function setDirectory(group: GroupRow, value: string) {
		const directory = value === 'manual' ? null : { externalId: value };
		if ((group.directory?.externalId ?? 'manual') === value) return;
		send(group.id, `/${group.id}`, 'PATCH', { directory }, 'Member source saved');
	}

	const setMembers = (group: GroupRow, userIds: string[]) =>
		send(group.id, `/${group.id}/members`, 'PUT', { userIds }, 'Members saved');

	let renaming = $state<string | null>(null);
	let renameValue = $state('');

	async function rename(group: GroupRow) {
		const name = renameValue.trim();
		if (!name || name === group.name) {
			renaming = null;
			return;
		}
		if (await send(group.id, `/${group.id}`, 'PATCH', { name }, 'Group renamed')) renaming = null;
	}

	let deleting = $state<GroupRow | null>(null);
	let showDelete = $state(false);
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
						<Button type="submit" disabled={busy === 'new' || !newName.trim()}>Create</Button>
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
		{/if}

		{#each data.groups as group (group.id)}
			{@const manual = !group.directory}
			{@const candidates = data.people.filter(
				(p) => p.orgMember && !group.members.includes(p.userId)
			)}
			{@const addable = data.projects.filter(
				(p) => !group.grants.projects.some((g) => g.projectId === p.id)
			)}
			<Card.Root>
				<Card.Header>
					<div class="flex items-start justify-between gap-4">
						<div class="min-w-0 space-y-1">
							{#if renaming === group.id}
								<form
									class="flex gap-2"
									onsubmit={(e) => {
										e.preventDefault();
										rename(group);
									}}
								>
									<Input bind:value={renameValue} maxlength={100} class="w-64" />
									<Button type="submit" size="sm" disabled={busy === group.id}>Save</Button>
									<Button type="button" size="sm" variant="ghost" onclick={() => (renaming = null)}>
										Cancel
									</Button>
								</form>
							{:else}
								<Card.Title>
									<button
										type="button"
										class="hover:underline"
										title="Rename"
										onclick={() => {
											renaming = group.id;
											renameValue = group.name;
										}}
									>
										{group.name}
									</button>
								</Card.Title>
							{/if}
							<Card.Description>
								{group.members.length}
								{group.members.length === 1 ? 'member' : 'members'}
								{#if group.directory}
									· from directory group {group.directoryName ?? '(no longer linked)'}
								{/if}
							</Card.Description>
						</div>
						<Button
							variant="ghost"
							size="icon"
							title="Delete group"
							disabled={busy === group.id}
							onclick={() => {
								deleting = group;
								showDelete = true;
							}}
						>
							<Trash2 class="h-4 w-4" />
						</Button>
					</div>
				</Card.Header>
				<Card.Content>
					<div class="flex flex-col gap-4">
						<div class="space-y-1.5">
							<Label>Org role</Label>
							<FilterableDropdown
								aria-label="Org role"
								items={ORG_ROLE_ITEMS}
								value={group.grants.orgRole ?? 'none'}
								disabled={busy === group.id}
								onChange={(v) => setOrgRole(group, v)}
								size="sm"
								class="w-40"
							/>
							{#if !isOwner}
								<p class="text-muted-foreground text-xs">
									Only an org owner can grant or take away admin.
								</p>
							{/if}
						</div>

						<div class="space-y-2">
							<Label>Projects</Label>
							{#if group.grants.projects.length === 0}
								<p class="text-muted-foreground text-sm">No project roles.</p>
							{:else}
								<div class="divide-y rounded-md border">
									{#each group.grants.projects as grant (grant.projectId)}
										<div class="flex items-center gap-3 px-3 py-2">
											<span class="min-w-0 flex-1 truncate text-sm">
												{projectName(grant.projectId)}
											</span>
											<FilterableDropdown
												aria-label="Project role"
												items={PROJECT_ROLE_ITEMS}
												value={grant.role}
												disabled={busy === group.id}
												onChange={(v) =>
													setProjectRole(group, grant.projectId, v as GroupProjectRole)}
												size="sm"
												class="w-28"
											/>
											<Button
												variant="ghost"
												size="icon-sm"
												title="Remove project"
												disabled={busy === group.id}
												onclick={() => removeProject(group, grant.projectId)}
											>
												<X class="h-3.5 w-3.5" />
											</Button>
										</div>
									{/each}
								</div>
							{/if}
							{#if addable.length > 0}
								<FilterableDropdown
									aria-label="Add a project"
									placeholder="Add a project…"
									items={addable.map((p) => ({ id: p.id, label: p.name }))}
									value=""
									disabled={busy === group.id}
									onChange={(v) => v && addProject(group, v)}
									size="sm"
									class="w-64"
								/>
							{/if}
						</div>

						{#if data.linkedGroups.length > 0 || group.directory}
							<div class="space-y-1.5">
								<Label>Members come from</Label>
								<FilterableDropdown
									aria-label="Member source"
									items={[
										{ id: 'manual', label: 'Picked by hand' },
										...data.linkedGroups.map((g) => ({
											id: g.externalId,
											label: `Directory group ${g.displayName}`
										}))
									]}
									value={group.directory?.externalId ?? 'manual'}
									disabled={busy === group.id}
									onChange={(v) => setDirectory(group, v)}
									size="sm"
									class="w-72"
								/>
							</div>
						{/if}

						<div class="space-y-2">
							<Label>Members</Label>
							{#if group.members.length === 0}
								<p class="text-muted-foreground text-sm">
									{manual
										? 'No members yet.'
										: 'None yet: members arrive with the next sign-in or directory refresh.'}
								</p>
							{:else}
								<div class="flex flex-wrap gap-2">
									{#each group.members as userId (userId)}
										<Badge variant="secondary">
											<span class="inline-flex items-center gap-1">
												{labelOf(userId)}
												{#if manual}
													<button
														type="button"
														title="Remove from group"
														disabled={busy === group.id}
														onclick={() =>
															setMembers(
																group,
																group.members.filter((m) => m !== userId)
															)}
													>
														<X class="h-3 w-3" />
													</button>
												{/if}
											</span>
										</Badge>
									{/each}
								</div>
							{/if}
							{#if manual && candidates.length > 0}
								<FilterableDropdown
									aria-label="Add a member"
									placeholder="Add a member…"
									items={candidates.map((p) => ({ id: p.userId, label: p.label }))}
									value=""
									disabled={busy === group.id}
									onChange={(v) => v && setMembers(group, [...group.members, v])}
									size="sm"
									class="w-64"
								/>
							{/if}
						</div>
					</div>
				</Card.Content>
			</Card.Root>
		{/each}
	{/if}
</div>

<ConfirmDialog
	bind:open={showDelete}
	title="Delete group?"
	description={deleting
		? `Delete "${deleting.name}"? Its members keep only what they hold by hand or through other groups.`
		: undefined}
	confirmLabel="Delete"
	pendingLabel="Deleting…"
	variant="destructive"
	onConfirm={async () => {
		if (!deleting) return;
		if (await send(deleting.id, `/${deleting.id}`, 'DELETE', undefined, 'Group deleted')) {
			showDelete = false;
		}
	}}
/>
