<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
		Button,
		Card,
		EmptyState,
		Input,
		toast,
		SectionHeader,
		Pagination,
		FilterableDropdown
	} from '@selvajs/ui';
	import { Mail, Plus, ShieldCheck, X, Search } from '@lucide/svelte';
	import { refreshAll } from '$app/navigation';
	import type { PlatformPermission, TenancyMode } from '@selvajs/platform';
	import { ALL_PLATFORM_PERMISSIONS } from '@selvajs/platform';
	import type { UserRow } from './+page.server';
	import UserListItem from './UserListItem.svelte';
	import InvitesPanel from '#lib/components/people/InvitesPanel.svelte';
	import type { EditableOrg } from '#lib/server/admin/orgPeople.server.js';
	import { PERMISSION_LABELS } from '#lib/permission-labels.js';

	interface PageData {
		users: UserRow[] | null;
		provider: {
			name: string;
			userCreation: 'email-only' | 'none';
		};
		isPlatformAdmin: boolean;
		tenancy: TenancyMode;
		editableOrg: EditableOrg | null;
	}
	interface Props {
		data: PageData;
	}
	let { data }: Props = $props();

	// One org on the instance: an org filter or org name on every row says nothing.
	const singleOrg = $derived(data.tenancy === 'single');

	const assignablePermissions = $derived<PlatformPermission[]>(
		data.isPlatformAdmin ? [...ALL_PLATFORM_PERMISSIONS] : []
	);

	let showAddForm = $state(false);
	let showInviteForm = $state(false);
	let newEmail = $state('');
	let newPermissions = $state<PlatformPermission[]>([]);
	let adding = $state(false);

	// Client-side over the loaded page (listUsers caps at 200).
	let query = $state('');
	let orgFilter = $state<string>('all');
	let permissionFilter = $state<PlatformPermission | 'all'>('all');
	let statusFilter = $state<'all' | 'enabled' | 'disabled' | 'never-signed-in'>('all');

	const orgOptions = $derived.by(() => {
		const all = (data.users ?? []).flatMap((u) => u.memberships.map((m) => m.org));
		return all
			.filter((org, i) => all.findIndex((o) => o.id === org.id) === i)
			.sort((a, b) => a.name.localeCompare(b.name));
	});

	const filtersActive = $derived(
		query.trim() !== '' ||
			orgFilter !== 'all' ||
			permissionFilter !== 'all' ||
			statusFilter !== 'all'
	);

	function matchesQuery(user: UserRow, needle: string) {
		return [
			user.displayName,
			user.email,
			user.id,
			...user.memberships.map((m) => m.org.name),
			...user.projects.projects.map((p) => p.name)
		].some((field) => field?.toLowerCase().includes(needle));
	}

	function matchesOrg(user: UserRow) {
		if (orgFilter === 'all') return true;
		if (orgFilter === 'none') return user.memberships.length === 0;
		return user.memberships.some((m) => m.org.id === orgFilter);
	}

	function matchesStatus(user: UserRow) {
		switch (statusFilter) {
			case 'enabled':
				return !user.disabled;
			case 'disabled':
				return !!user.disabled;
			case 'never-signed-in':
				return !user.lastLoginAt;
			default:
				return true;
		}
	}

	const visibleUsers = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		return (data.users ?? []).filter(
			(user) =>
				(needle === '' || matchesQuery(user, needle)) &&
				matchesOrg(user) &&
				(permissionFilter === 'all' || user.platformPermissions.includes(permissionFilter)) &&
				matchesStatus(user)
		);
	});

	const PER_PAGE = 25;
	let page = $state(1);
	// Changing a filter re-slices from the top: staying on page 4 after a search
	// that matches three people shows an empty list.
	const filterKey = $derived(`${query} ${orgFilter} ${permissionFilter} ${statusFilter}`);
	$effect(() => {
		void filterKey;
		page = 1;
	});
	const pagedUsers = $derived(visibleUsers.slice((page - 1) * PER_PAGE, page * PER_PAGE));

	function clearFilters() {
		query = '';
		orgFilter = 'all';
		permissionFilter = 'all';
		statusFilter = 'all';
	}

	function toggleNewPermission(p: PlatformPermission, checked: boolean) {
		newPermissions = checked ? [...newPermissions, p] : newPermissions.filter((x) => x !== p);
	}

	async function addUser() {
		adding = true;
		try {
			const res = await fetch('/api/admin/users', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email: newEmail, permissions: newPermissions })
			});
			if (res.ok) {
				toast.success(`${newEmail} can now sign in via ${data.provider.name}`);
				newEmail = '';
				newPermissions = [];
				showAddForm = false;
				await refreshAll();
			} else {
				const err = await res.json().catch(() => ({ error: 'Unknown error' }));
				toast.error(err.message || err.error || 'Failed to create user');
			}
		} catch {
			toast.error('Failed to create user');
		} finally {
			adding = false;
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('admin')} · People</title>
</svelte:head>

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('admin')}
		title="People"
		description={data.users === null
			? 'The current auth provider does not expose a user store. Configure DATA_PATH (local provider) or check your provider wiring.'
			: `${data.users.length} ${data.users.length === 1 ? 'person' : 'people'} on this instance. Open someone to see every org, project and grant they hold.`}
	>
		{#snippet actions()}
			{#if data.users !== null}
				{#if data.editableOrg?.allowsInvites}
					<Button
						onclick={() => (showInviteForm = !showInviteForm)}
						variant={showInviteForm ? 'outline' : 'default'}
					>
						<Mail class="mr-2 h-4 w-4" />
						Invite
					</Button>
				{/if}
				{#if data.provider.userCreation === 'email-only'}
					<Button onclick={() => (showAddForm = !showAddForm)} variant="outline">
						<Plus class="mr-2 h-4 w-4" />
						Allowlist user
					</Button>
				{/if}
			{/if}
		{/snippet}
	</SectionHeader>

	{#if data.editableOrg}
		<InvitesPanel
			orgId={data.editableOrg.orgId}
			orgName={data.editableOrg.orgName}
			invites={data.editableOrg.invites}
			actorRole={data.editableOrg.actorRole}
			mailConfigured={data.editableOrg.mailConfigured}
			inviteeSetsCredentials={data.editableOrg.inviteeSetsCredentials}
			allowsInvites={data.editableOrg.allowsInvites}
			bind:showForm={showInviteForm}
		/>
	{/if}

	<Card.Root>
		<Card.Content class="space-y-4 pt-6">
			{#if showAddForm}
				<div class="bg-raised shadow-raised space-y-3 rounded-lg border p-4">
					<p class="text-sm font-medium">New user</p>
					<Input type="email" placeholder="Email" bind:value={newEmail} />
					<p class="text-muted-foreground text-xs">
						This user will authenticate via {data.provider.name}. No password is stored. They join
						the active organization as a <span class="font-mono">member</span>.
					</p>
					{#if data.isPlatformAdmin}
						<div>
							<p class="mb-2 text-xs font-medium">Instance permissions</p>
							<div class="flex flex-wrap gap-3">
								{#each assignablePermissions as p (p)}
									<label class="flex cursor-pointer items-center gap-1.5 text-xs">
										<input
											type="checkbox"
											checked={newPermissions.includes(p)}
											onchange={(e) =>
												toggleNewPermission(p, (e.target as HTMLInputElement).checked)}
										/>
										{PERMISSION_LABELS[p]}
									</label>
								{/each}
							</div>
						</div>
					{/if}
					<div class="flex gap-2">
						<Button onclick={addUser} disabled={adding || !newEmail}>
							{adding ? 'Adding…' : 'Allowlist user'}
						</Button>
						<Button variant="outline" onclick={() => (showAddForm = false)}>Cancel</Button>
					</div>
				</div>
			{/if}

			{#if data.users === null}
				<EmptyState icon={ShieldCheck} title="User store unavailable">
					{#snippet body()}
						Set <code class="text-xs">DATA_PATH</code> (local provider) or check your provider
						selection in <code class="text-xs">.env</code>.
					{/snippet}
				</EmptyState>
			{:else if data.users.length === 0}
				<EmptyState title="No users yet" description="Add your first user above." />
			{:else}
				<div class="flex flex-wrap items-center gap-2">
					<div class="relative min-w-60 flex-1">
						<Search
							class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
						/>
						<Input
							type="search"
							placeholder={singleOrg
								? 'Search name, email, ID or project'
								: 'Search name, email, ID, org or project'}
							bind:value={query}
							class="pl-9"
						/>
					</div>
					{#if !singleOrg}
						<FilterableDropdown
							aria-label="Filter by organization"
							items={[
								{ id: 'all', label: 'All organizations' },
								...orgOptions.map((o) => ({ id: o.id, label: o.name })),
								{ id: 'none', label: 'No organization' }
							]}
							value={orgFilter}
							onChange={(v) => (orgFilter = v)}
							size="sm"
							class="w-48"
						/>
					{/if}
					<FilterableDropdown
						aria-label="Filter by instance permission"
						items={[
							{ id: 'all', label: 'All instance permissions' },
							...ALL_PLATFORM_PERMISSIONS.map((p) => ({ id: p, label: PERMISSION_LABELS[p] }))
						]}
						value={permissionFilter}
						onChange={(v) => (permissionFilter = v as PlatformPermission | 'all')}
						size="sm"
						class="w-52"
					/>
					<FilterableDropdown
						aria-label="Filter by status"
						items={[
							{ id: 'all', label: 'Any status' },
							{ id: 'enabled', label: 'Enabled' },
							{ id: 'disabled', label: 'Disabled' },
							{ id: 'never-signed-in', label: 'Never signed in' }
						]}
						value={statusFilter}
						onChange={(v) => (statusFilter = v as typeof statusFilter)}
						size="sm"
						class="w-40"
					/>
					{#if filtersActive}
						<Button variant="ghost" size="sm" onclick={clearFilters}>
							<X class="mr-1.5 h-3.5 w-3.5" />
							Clear
						</Button>
					{/if}
				</div>

				{#if filtersActive}
					<p class="text-muted-foreground text-xs">
						{visibleUsers.length} of {data.users.length} people match
					</p>
				{/if}

				{#if visibleUsers.length === 0}
					<EmptyState title="No matching people" description="Adjust or clear the filters above." />
				{:else}
					<div class="@container/people divide-y overflow-hidden rounded-lg border">
						<!-- The spacers match each row's avatar and chevron so the columns line up. -->
						<div
							class="bg-muted text-muted-foreground hidden gap-3 px-4 py-2 text-xs @xl/people:flex"
						>
							<span class="w-9 shrink-0"></span>
							<div class="grid flex-1 grid-cols-12 gap-x-4">
								<span class="col-span-4">Person</span>
								<span class="col-span-3">Access</span>
								<span class="col-span-3">Projects</span>
								<span class="col-span-2 text-right">Last sign-in</span>
							</div>
							<span class="w-4 shrink-0"></span>
						</div>
						{#each pagedUsers as user (user.id)}
							<UserListItem {user} {singleOrg} />
						{/each}
					</div>
					<Pagination bind:page total={visibleUsers.length} perPage={PER_PAGE} label="people" />
				{/if}
			{/if}
		</Card.Content>
	</Card.Root>
</div>
