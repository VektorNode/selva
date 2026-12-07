<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
		Button,
		Callout,
		Card,
		Checkbox,
		ConfirmDialog,
		FilterableDropdown,
		Input,
		Label,
		Search,
		Tabs
	} from '@selvajs/ui';
	import {
		ArrowLeft,
		ChevronLeft,
		ChevronRight,
		Pencil,
		Trash2,
		UserPlus,
		X
	} from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { SvelteSet } from 'svelte/reactivity';
	import type { GroupGrants, GroupOrgRole, GroupProjectRole } from '@selvajs/platform';
	import type { GroupRow, TeamGroupsData } from '#lib/server/team-groups.server.js';
	import { GroupApi, initialOf } from '../_components/group-api.svelte';
	import MemberPicker from '../_components/MemberPicker.svelte';

	let { data }: { data: Omit<TeamGroupsData, 'groups'> & { group: GroupRow } } = $props();

	const api = new GroupApi(() => data.orgId);
	const group = $derived(data.group);
	const manual = $derived(!group.directory);
	const isOwner = $derived(data.actorRole === 'owner');
	const personOf = (userId: string) => data.people.find((p) => p.userId === userId);
	const labelOf = (userId: string) => personOf(userId)?.label ?? userId;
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

	let tab = $state('members');

	// ==========================================================================
	// Members
	// ==========================================================================
	let memberQuery = $state('');
	let picking = $state(false);

	const candidates = $derived(
		data.people.filter((p) => p.orgMember && !group.members.includes(p.userId))
	);
	const shownMembers = $derived.by(() => {
		const q = memberQuery.trim().toLowerCase();
		const rows = group.members.map((userId) => ({ userId, person: personOf(userId) }));
		rows.sort((a, b) => labelOf(a.userId).localeCompare(labelOf(b.userId)));
		if (!q) return rows;
		return rows.filter(
			({ userId, person }) =>
				labelOf(userId).toLowerCase().includes(q) || (person?.email ?? '').toLowerCase().includes(q)
		);
	});

	const setMembers = (userIds: string[], success: string) =>
		api.send(`/${group.id}/members`, 'PUT', { userIds }, { success });

	const PAGE_SIZE = 25;
	let pageIndex = $state(0);
	const pageCount = $derived(Math.max(1, Math.ceil(shownMembers.length / PAGE_SIZE)));
	// Clamped rather than reset by an effect: a search or a removal can shrink the list under it.
	const currentPage = $derived(Math.min(pageIndex, pageCount - 1));
	const pageRows = $derived(
		shownMembers.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
	);

	const selected = new SvelteSet<string>();
	const allOnPageSelected = $derived(
		pageRows.length > 0 && pageRows.every((r) => selected.has(r.userId))
	);

	function toggleSelected(userId: string) {
		if (selected.has(userId)) selected.delete(userId);
		else selected.add(userId);
	}

	function togglePage() {
		const select = !allOnPageSelected;
		for (const { userId } of pageRows) {
			if (select) selected.add(userId);
			else selected.delete(userId);
		}
	}

	async function removeSelected() {
		const n = selected.size;
		const ok = await setMembers(
			group.members.filter((m) => !selected.has(m)),
			n === 1 ? 'Member removed' : `${n} members removed`
		);
		if (ok) selected.clear();
	}

	async function addMembers(userIds: string[]) {
		const ok = await setMembers(
			[...group.members, ...userIds],
			userIds.length === 1 ? 'Member added' : `${userIds.length} members added`
		);
		if (ok) picking = false;
	}

	// ==========================================================================
	// Access
	// ==========================================================================
	const saveGrants = (grants: GroupGrants) =>
		api.send(`/${group.id}`, 'PATCH', { grants }, { success: 'Access saved' });

	function setOrgRole(value: string) {
		const orgRole = value === 'none' ? null : (value as GroupOrgRole);
		if (orgRole === group.grants.orgRole) return;
		saveGrants({ ...group.grants, orgRole });
	}

	function setProjectRole(projectId: string, role: GroupProjectRole) {
		saveGrants({
			...group.grants,
			projects: group.grants.projects.map((p) => (p.projectId === projectId ? { ...p, role } : p))
		});
	}

	function removeProject(projectId: string) {
		saveGrants({
			...group.grants,
			projects: group.grants.projects.filter((p) => p.projectId !== projectId)
		});
	}

	function addProject(projectId: string) {
		if (group.grants.projects.some((p) => p.projectId === projectId)) return;
		saveGrants({
			...group.grants,
			projects: [...group.grants.projects, { projectId, role: 'viewer' }]
		});
	}

	const addableProjects = $derived(
		data.projects.filter((p) => !group.grants.projects.some((g) => g.projectId === p.id))
	);

	function setDirectory(value: string) {
		if ((group.directory?.externalId ?? 'manual') === value) return;
		const directory = value === 'manual' ? null : { externalId: value };
		api.send(`/${group.id}`, 'PATCH', { directory }, { success: 'Member source saved' });
	}

	// ==========================================================================
	// Rename and delete
	// ==========================================================================
	let renaming = $state(false);
	let renameValue = $state('');

	async function rename() {
		const name = renameValue.trim();
		if (!name || name === group.name) {
			renaming = false;
			return;
		}
		if (await api.send(`/${group.id}`, 'PATCH', { name }, { success: 'Group renamed' })) {
			renaming = false;
		}
	}

	let showDelete = $state(false);

	async function deleteGroup() {
		const ok = await api.send(`/${group.id}`, 'DELETE', undefined, {
			success: 'Group deleted',
			refresh: false
		});
		if (ok) {
			showDelete = false;
			await goto('/team/groups', { invalidateAll: true });
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('team')} · {group.name}</title>
</svelte:head>

<div class="space-y-6">
	<div class="space-y-3">
		<a
			href="/team/groups"
			class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			Groups
		</a>

		{#if renaming}
			<form
				class="flex flex-wrap items-end gap-2"
				onsubmit={(e) => {
					e.preventDefault();
					rename();
				}}
			>
				<div class="min-w-60 flex-1 space-y-1.5">
					<Label for="rename-group">Name</Label>
					<Input id="rename-group" bind:value={renameValue} maxlength={100} />
				</div>
				<Button type="submit" disabled={api.busy}>Save</Button>
				<Button type="button" variant="ghost" onclick={() => (renaming = false)}>Cancel</Button>
			</form>
		{:else}
			<div class="flex items-start justify-between gap-4">
				<div class="min-w-0">
					<h1 class="truncate text-2xl font-semibold tracking-tight">{group.name}</h1>
					<p class="text-muted-foreground mt-1 text-sm">
						{#if group.directory}
							Members come from directory group
							{group.directoryName ?? '(no longer linked)'}.
						{:else}
							Members are picked by hand.
						{/if}
					</p>
				</div>
				<Button
					variant="outline"
					size="sm"
					onclick={() => {
						renameValue = group.name;
						renaming = true;
					}}
				>
					<Pencil class="mr-1.5 h-3.5 w-3.5" />
					Rename
				</Button>
			</div>
		{/if}
	</div>

	<Tabs.Root bind:value={tab}>
		<Tabs.List>
			<Tabs.Trigger value="members">
				Members
				<span class="text-muted-foreground ml-1.5 font-mono text-xs">{group.members.length}</span>
			</Tabs.Trigger>
			<Tabs.Trigger value="access">Access</Tabs.Trigger>
		</Tabs.List>

		<Tabs.Content value="members">
			<div class="mt-4 space-y-3">
				<div class="flex flex-wrap items-center gap-2">
					<Search
						bind:value={memberQuery}
						placeholder="Search members…"
						aria-label="Search members"
						clearable
						containerClass="min-w-60 flex-1 w-auto"
					/>
					{#if manual}
						<Button onclick={() => (picking = !picking)} variant={picking ? 'outline' : 'default'}>
							<UserPlus class="mr-2 h-4 w-4" />
							Add members
						</Button>
					{/if}
				</div>

				{#if picking}
					<MemberPicker
						{candidates}
						busy={api.busy}
						onAdd={addMembers}
						onCancel={() => (picking = false)}
					/>
				{/if}

				{#if !manual}
					<Callout tone="tip">
						The directory decides who is in this group. Changes arrive with the next sign-in or
						directory refresh.
					</Callout>
				{/if}

				<Card.Root variant="flush">
					{#if group.members.length === 0}
						<p class="text-muted-foreground px-4 py-8 text-center text-sm">No members yet.</p>
					{:else if shownMembers.length === 0}
						<p class="text-muted-foreground px-4 py-8 text-center text-sm">
							No members match “{memberQuery}”.
						</p>
					{:else}
						<div
							class="border-border bg-card flex min-h-11 items-center gap-3 border-b px-4 py-1.5 text-xs"
						>
							{#if manual}
								<Checkbox
									checked={allOnPageSelected}
									indeterminate={!allOnPageSelected && pageRows.some((r) => selected.has(r.userId))}
									onCheckedChange={togglePage}
									aria-label="Select everyone on this page"
								/>
							{/if}
							{#if selected.size > 0}
								<span class="font-medium">{selected.size} selected</span>
								<button
									type="button"
									class="text-muted-foreground hover:text-foreground"
									onclick={() => selected.clear()}
								>
									Clear
								</button>
								<Button
									variant="destructive"
									size="xs"
									class="ml-auto"
									disabled={api.busy}
									onclick={removeSelected}
								>
									Remove {selected.size === 1 ? 'member' : `${selected.size} members`}
								</Button>
							{:else}
								<span class="text-muted-foreground">
									{currentPage * PAGE_SIZE + 1}–{currentPage * PAGE_SIZE + pageRows.length} of
									{shownMembers.length}
									{memberQuery.trim() ? 'matching' : ''}
								</span>
							{/if}
						</div>

						<ul class="divide-border divide-y">
							{#each pageRows as { userId, person } (userId)}
								<li class="group hover:bg-hover flex items-center gap-3 px-4 py-1.5">
									{#if manual}
										<Checkbox
											checked={selected.has(userId)}
											onCheckedChange={() => toggleSelected(userId)}
											aria-label={`Select ${labelOf(userId)}`}
										/>
									{/if}
									<span
										class="bg-selected text-2xs flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-medium"
										aria-hidden="true"
									>
										{initialOf(labelOf(userId))}
									</span>
									<div class="flex min-w-0 flex-1 items-baseline gap-2">
										<p class="truncate text-sm font-medium">{labelOf(userId)}</p>
										{#if person?.email && person.email !== person.label}
											<p class="text-muted-foreground hidden truncate text-xs sm:block">
												{person.email}
											</p>
										{/if}
									</div>
									{#if person && !person.orgMember}
										<span
											class="border-border text-muted-foreground rounded-full border px-2 py-0.5 text-xs"
											title="In the directory group, but not a member of this org yet."
										>
											Not in org
										</span>
									{/if}
									{#if manual}
										<span class="opacity-0 group-hover:opacity-100 focus-within:opacity-100">
											<Button
												variant="ghost"
												size="icon-sm"
												title={`Remove ${labelOf(userId)}`}
												disabled={api.busy}
												onclick={() =>
													setMembers(
														group.members.filter((m) => m !== userId),
														'Member removed'
													)}
											>
												<X class="h-3.5 w-3.5" />
											</Button>
										</span>
									{/if}
								</li>
							{/each}
						</ul>

						{#if pageCount > 1}
							<div
								class="border-border flex items-center justify-between gap-2 border-t px-4 py-2 text-xs"
							>
								<span class="text-muted-foreground">Page {currentPage + 1} of {pageCount}</span>
								<div class="flex gap-1">
									<Button
										variant="outline"
										size="icon-sm"
										title="Previous page"
										disabled={currentPage === 0}
										onclick={() => (pageIndex = currentPage - 1)}
									>
										<ChevronLeft class="h-3.5 w-3.5" />
									</Button>
									<Button
										variant="outline"
										size="icon-sm"
										title="Next page"
										disabled={currentPage >= pageCount - 1}
										onclick={() => (pageIndex = currentPage + 1)}
									>
										<ChevronRight class="h-3.5 w-3.5" />
									</Button>
								</div>
							</div>
						{/if}
					{/if}
				</Card.Root>
			</div>
		</Tabs.Content>

		<Tabs.Content value="access">
			<div class="mt-4 space-y-4">
				<Card.Root variant="flush">
					<div class="divide-border divide-y">
						<div class="flex flex-wrap items-start justify-between gap-4 p-4">
							<div class="min-w-0 flex-1 space-y-1">
								<p class="text-sm font-medium">Org role</p>
								<p class="text-muted-foreground text-xs">
									{isOwner
										? 'The role every member holds in the org.'
										: 'The role every member holds in the org. Only an org owner can grant or take away admin.'}
								</p>
							</div>
							<FilterableDropdown
								aria-label="Org role"
								items={ORG_ROLE_ITEMS}
								value={group.grants.orgRole ?? 'none'}
								disabled={api.busy}
								onChange={setOrgRole}
								size="sm"
								class="w-40"
							/>
						</div>

						<div class="space-y-3 p-4">
							<div class="flex flex-wrap items-start justify-between gap-4">
								<div class="min-w-0 flex-1 space-y-1">
									<p class="text-sm font-medium">Project roles</p>
									<p class="text-muted-foreground text-xs">
										Projects every member can open, and what they can do there.
									</p>
								</div>
								{#if addableProjects.length > 0}
									<FilterableDropdown
										aria-label="Add a project"
										placeholder="Add a project…"
										items={addableProjects.map((p) => ({ id: p.id, label: p.name }))}
										value=""
										disabled={api.busy}
										onChange={(v) => v && addProject(v)}
										size="sm"
										class="w-56"
									/>
								{/if}
							</div>
							{#if group.grants.projects.length === 0}
								<p
									class="text-muted-foreground rounded-md border border-dashed px-3 py-4 text-center text-sm"
								>
									No project roles yet.
								</p>
							{:else}
								<ul class="divide-border divide-y rounded-md border">
									{#each group.grants.projects as grant (grant.projectId)}
										<li class="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
											<span class="min-w-0 flex-1 truncate text-sm">
												{projectName(grant.projectId)}
											</span>
											<FilterableDropdown
												aria-label="Project role"
												items={PROJECT_ROLE_ITEMS}
												value={grant.role}
												disabled={api.busy}
												onChange={(v) => setProjectRole(grant.projectId, v as GroupProjectRole)}
												size="sm"
												class="w-28"
											/>
											<Button
												variant="ghost"
												size="icon-sm"
												title="Remove project"
												disabled={api.busy}
												onclick={() => removeProject(grant.projectId)}
											>
												<X class="h-3.5 w-3.5" />
											</Button>
										</li>
									{/each}
								</ul>
							{/if}
						</div>

						{#if data.linkedGroups.length > 0 || group.directory}
							<div class="flex flex-wrap items-start justify-between gap-4 p-4">
								<div class="min-w-0 flex-1 space-y-1">
									<p class="text-sm font-medium">Members come from</p>
									<p class="text-muted-foreground text-xs">
										Pick by hand, or follow a group in your sign-in directory.
									</p>
								</div>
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
									disabled={api.busy}
									onChange={setDirectory}
									size="sm"
									class="w-64"
								/>
							</div>
						{/if}
					</div>
				</Card.Root>

				<Callout tone="tip" title="What members get">
					<ul class="mt-1 list-disc space-y-0.5 pl-4">
						<li>
							{group.grants.orgRole
								? `Org ${group.grants.orgRole}.`
								: 'No org role from this group.'}
						</li>
						{#each group.grants.projects as grant (grant.projectId)}
							<li>
								{grant.role === 'editor' ? 'Edit' : 'View'}
								{projectName(grant.projectId)}.
							</li>
						{/each}
					</ul>
				</Callout>
			</div>
		</Tabs.Content>
	</Tabs.Root>

	<Card.Root>
		<Card.Content>
			<div class="flex flex-wrap items-center justify-between gap-4">
				<div class="min-w-0 space-y-1">
					<p class="text-sm font-medium">Delete group</p>
					<p class="text-muted-foreground text-xs">
						Members keep only what they hold by hand or through other groups.
					</p>
				</div>
				<Button variant="destructive" size="sm" onclick={() => (showDelete = true)}>
					<Trash2 class="mr-1.5 h-3.5 w-3.5" />
					Delete group
				</Button>
			</div>
		</Card.Content>
	</Card.Root>
</div>

<ConfirmDialog
	bind:open={showDelete}
	title="Delete group?"
	description={`Delete "${group.name}"? Its members keep only what they hold by hand or through other groups.`}
	confirmLabel="Delete"
	pendingLabel="Deleting…"
	variant="destructive"
	onConfirm={deleteGroup}
/>
