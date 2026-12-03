<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
		Badge,
		Button,
		Callout,
		Card,
		FilterableDropdown,
		Input,
		Label,
		SectionHeader,
		toast
	} from '@selvajs/ui';
	import { Link2, Plus, RefreshCw, Search, Trash2, Unlink, UserPlus } from '@lucide/svelte';
	import { goto, refreshAll } from '$app/navigation';
	import {
		ALL_PLATFORM_PERMISSIONS,
		type DirectoryUser,
		type IdpRoleMapping,
		type NewUserDefaults,
		type PlatformPermission
	} from '@selvajs/platform';
	import type {
		DirectoryOverview,
		DirectoryWarning,
		RefreshResult
	} from '@selvajs/server/provisioning';
	import { PERMISSION_LABELS } from '#lib/permission-labels.js';
	import type { OrgOption } from './+page.server';

	interface PageData {
		overview: DirectoryOverview;
		consentUrl: string;
		consentResult: 'refused' | 'failed' | null;
		isInstanceAdmin: boolean;
		orgs: OrgOption[];
	}
	let { data }: { data: PageData } = $props();
	const o = $derived(data.overview);

	let busy = $state<string | null>(null);

	/**
	 * One request helper. A missing directory token is not an error to show: it sends the admin
	 * through the consent round trip and back here.
	 */
	async function send(key: string, path: string, method: string, body?: unknown) {
		busy = key;
		try {
			const res = await fetch(`/api/admin/directory${path}`, {
				method,
				headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
			if (res.status === 204) return {};
			const json = await res.json().catch(() => ({}));
			// A saved "no defaults" answers `null`, which is still a success.
			if (res.ok) return json ?? {};
			if (json.code === 'DIRECTORY_CONSENT_REQUIRED') {
				window.location.href = json.details?.startUrl ?? data.consentUrl;
				return null;
			}
			toast.error(json.message || 'The request failed');
			return null;
		} catch {
			toast.error('The request failed');
			return null;
		} finally {
			busy = null;
		}
	}

	const orgName = (id: string) => data.orgs.find((org) => org.id === id)?.name ?? 'Unknown org';
	const groupName = (externalId: string) =>
		o.linkedGroups.find((g) => g.externalId === externalId)?.displayName ?? externalId;

	function warningText(w: DirectoryWarning): string {
		switch (w.code) {
			case 'no_password_admin':
				return 'No enabled instance admin with a password owns an organization. If Microsoft sign-in breaks, nobody can get in. Create one with `selva entra add-password-admin`.';
			case 'defaults_missing':
				return 'New users get no organization or project: the defaults below point nowhere.';
			case 'import_conflicts':
				return `The last import left ${w.count} conflict(s); see below.`;
			case 'address_conflicts':
				return `The last refresh found ${w.count} address(es) another account holds.`;
			case 'group_referenced_by_none':
				return `No Selva group follows ${w.externalIds.map(groupName).join(', ')}. Members count for access but get no roles. Attach a group under Team → Groups.`;
		}
	}

	// ==========================================================================
	// Refresh
	// ==========================================================================
	let lastResult = $state<RefreshResult | null>(null);

	async function refresh(groupExternalId?: string) {
		const result = await send(
			groupExternalId ? `refresh:${groupExternalId}` : 'refresh',
			'/refresh',
			'POST',
			groupExternalId ? { groupExternalId } : {}
		);
		if (!result) return;
		lastResult = result as RefreshResult;
		toast.success('Refreshed from the directory');
		await refreshAll();
	}

	// ==========================================================================
	// Linked groups
	// ==========================================================================
	let groupQuery = $state('');
	let groupHits = $state<
		{ externalId: string; displayName: string; hiddenMembership: boolean; linked: boolean }[]
	>([]);

	async function searchGroups() {
		const q = groupQuery.trim();
		if (q.length < 2) return;
		const hits = await send('group-search', `/groups/search?q=${encodeURIComponent(q)}`, 'GET');
		if (hits) groupHits = hits;
	}

	async function linkGroup(externalId: string) {
		if (!(await send(`link:${externalId}`, '/groups', 'POST', { externalId }))) return;
		toast.success('Group linked');
		groupHits = groupHits.map((g) => (g.externalId === externalId ? { ...g, linked: true } : g));
		await refreshAll();
	}

	async function unlinkGroup(externalId: string) {
		const path = `/groups/${encodeURIComponent(externalId)}`;
		if (!(await send(`unlink:${externalId}`, path, 'DELETE'))) return;
		toast.success('Group unlinked');
		await refreshAll();
	}

	// ==========================================================================
	// People from the directory
	// ==========================================================================
	let userQuery = $state('');
	let userHits = $state<DirectoryUser[]>([]);

	async function searchUsers() {
		const q = userQuery.trim();
		if (q.length < 2) return;
		const hits = await send('user-search', `/users?q=${encodeURIComponent(q)}`, 'GET');
		if (hits) userHits = hits;
	}

	async function addUser(externalId: string) {
		const result = await send(`add:${externalId}`, '/users', 'POST', { externalId });
		if (result?.user) await goto(`/admin/users/${encodeURIComponent(result.user.id)}`);
	}

	// ==========================================================================
	// Role mapping
	// ==========================================================================
	// Edited in place; taken from the page once and from each save's answer after that.
	const savedMappings = () => structuredClone(data.overview.roleMappings);
	let mappings = $state<IdpRoleMapping[]>(savedMappings());

	function togglePermission(row: IdpRoleMapping, p: PlatformPermission, on: boolean) {
		row.platformPermissions = on
			? [...row.platformPermissions, p]
			: row.platformPermissions.filter((x) => x !== p);
	}

	function setMappingOrg(row: IdpRoleMapping, orgId: string) {
		row.org = orgId === 'none' ? null : { orgId, role: row.org?.role ?? 'member' };
	}

	async function saveMappings() {
		const rows = $state.snapshot(mappings).filter((m) => m.appRole.trim());
		const saved = await send('mappings', '/role-mappings', 'PUT', rows);
		if (saved) {
			mappings = saved;
			toast.success('Role mapping saved');
			await refreshAll();
		}
	}

	// ==========================================================================
	// New-user defaults
	// ==========================================================================
	const savedDefaults = () =>
		data.overview.newUserDefaults ? { ...data.overview.newUserDefaults } : null;
	let defaults = $state<NewUserDefaults | null>(savedDefaults());
	const defaultsOrg = $derived(data.orgs.find((org) => org.id === defaults?.orgId));

	function setDefaultsOrg(orgId: string) {
		if (orgId === 'none') {
			defaults = null;
			return;
		}
		const first = data.orgs.find((org) => org.id === orgId)?.projects[0];
		defaults = first ? { orgId, projectId: first.id, projectRole: 'viewer' } : null;
		if (!first) toast.error('That organization has no project yet.');
	}

	async function saveDefaults() {
		if (await send('defaults', '/defaults', 'PUT', $state.snapshot(defaults))) {
			toast.success('Defaults saved');
			await refreshAll();
		}
	}

	const when = (iso: string) => new Date(iso).toLocaleString();
</script>

<svelte:head>
	<title>{areaLabel('admin')} · Directory</title>
</svelte:head>

{#snippet conflictUsers(userIds: string[])}
	<ul class="space-y-1 text-sm">
		{#each userIds as userId (userId)}
			<li>
				<a class="font-mono text-xs hover:underline" href={`/admin/users/${userId}`}>{userId}</a>
			</li>
		{/each}
	</ul>
{/snippet}

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('admin')}
		title="Directory"
		description="Who may use Selva comes from the linked directory groups. Selva reads them at every sign-in and when you refresh."
	>
		{#snippet actions()}
			<Button onclick={() => refresh()} disabled={busy !== null || o.linkedGroups.length === 0}>
				<RefreshCw class="mr-2 h-4 w-4" />
				Refresh all
			</Button>
		{/snippet}
	</SectionHeader>

	{#if data.consentResult}
		<Callout tone="danger">
			{data.consentResult === 'refused'
				? 'The directory sign-in was cancelled or refused.'
				: 'The directory sign-in could not be completed.'}
		</Callout>
	{/if}

	{#each o.warnings as warning (warning.code)}
		<Callout tone="warning">{warningText(warning)}</Callout>
	{/each}

	<Card.Root>
		<Card.Header>
			<Card.Title>Directory access</Card.Title>
			<Card.Description>
				Searching, linking and refreshing read the directory with your own account. The access lasts
				about an hour and is kept in memory only.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			{#if o.hasDirectoryToken}
				<Badge variant="secondary">Signed in to the directory</Badge>
			{:else}
				<a href={data.consentUrl}>
					<Button variant="outline">Sign in to the directory</Button>
				</a>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Linked groups</Card.Title>
			<Card.Description>
				Members of these groups may use Selva. A managed user in none of them is disabled by a full
				refresh. Roles come from the Selva groups that follow them (Team → Groups).
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-col gap-4">
				{#if o.linkedGroups.length === 0}
					<p class="text-muted-foreground text-sm">No group linked yet.</p>
				{:else}
					<div class="divide-y rounded-md border">
						{#each o.linkedGroups as group (group.externalId)}
							<div class="flex flex-wrap items-center gap-3 px-3 py-2">
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium">{group.displayName}</p>
									<p class="text-muted-foreground text-xs">
										{group.referencedBy === 0
											? 'No Selva group follows it'
											: `${group.referencedBy} Selva group(s) follow it`}
									</p>
								</div>
								<Button
									variant="ghost"
									size="sm"
									disabled={busy !== null}
									onclick={() => refresh(group.externalId)}
								>
									<RefreshCw class="mr-1.5 h-3.5 w-3.5" />
									Refresh
								</Button>
								<Button
									variant="ghost"
									size="sm"
									title={group.referencedBy > 0 ? 'Detach the Selva groups first' : undefined}
									disabled={busy !== null || group.referencedBy > 0}
									onclick={() => unlinkGroup(group.externalId)}
								>
									<Unlink class="mr-1.5 h-3.5 w-3.5" />
									Unlink
								</Button>
							</div>
						{/each}
					</div>
				{/if}

				<form
					class="flex flex-wrap items-end gap-2"
					onsubmit={(e) => {
						e.preventDefault();
						searchGroups();
					}}
				>
					<div class="min-w-60 flex-1 space-y-1.5">
						<Label for="group-search">Find a directory group</Label>
						<Input id="group-search" bind:value={groupQuery} placeholder="Group name" />
					</div>
					<Button type="submit" variant="outline" disabled={groupQuery.trim().length < 2}>
						<Search class="mr-2 h-4 w-4" />
						Search
					</Button>
				</form>
				{#if groupHits.length > 0}
					<div class="divide-y rounded-md border">
						{#each groupHits as hit (hit.externalId)}
							<div class="flex items-center gap-3 px-3 py-2">
								<span class="min-w-0 flex-1 truncate text-sm">{hit.displayName}</span>
								{#if hit.linked}
									<Badge variant="secondary">Linked</Badge>
								{:else if hit.hiddenMembership}
									<Badge variant="outline">Members hidden</Badge>
								{:else}
									<Button
										size="sm"
										variant="outline"
										disabled={busy !== null}
										onclick={() => linkGroup(hit.externalId)}
									>
										<Link2 class="mr-1.5 h-3.5 w-3.5" />
										Link
									</Button>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Last refresh</Card.Title>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-col gap-4">
				{#if o.lastRefresh}
					<p class="text-sm">
						{when(o.lastRefresh.at)}, {o.lastRefresh.scope === 'all' ? 'all groups' : 'one group'}:
						{o.lastRefresh.created} created, {o.lastRefresh.enabled} enabled,
						{o.lastRefresh.disabled} disabled, {o.lastRefresh.heldBack} held back,
						{o.lastRefresh.failed} group(s) unreadable.
					</p>
				{:else}
					<p class="text-muted-foreground text-sm">No refresh yet.</p>
				{/if}
				{#if lastResult}
					{#if lastResult.failedGroups.length > 0}
						<Callout tone="warning">
							Not read: {lastResult.failedGroups
								.map((f) => `${groupName(f.externalId)} (${f.reason})`)
								.join(', ')}. Nobody was disabled.
						</Callout>
					{/if}
					{#if lastResult.heldBack.length > 0}
						<div class="space-y-1.5">
							<Label>Held back</Label>
							<p class="text-muted-foreground text-xs">
								Not disabled or enabled: the last instance admin, an org's only owner, or a change
								only an instance admin may make.
							</p>
							{@render conflictUsers(lastResult.heldBack.map((h) => h.userId))}
						</div>
					{/if}
					{#if lastResult.addressConflicts.length > 0}
						<div class="space-y-1.5">
							<Label>Address held by another account</Label>
							{@render conflictUsers(lastResult.addressConflicts)}
						</div>
					{/if}
					{#if lastResult.notProvisioned.length > 0}
						<p class="text-muted-foreground text-sm">
							{lastResult.notProvisioned.length} member(s) could not be added: their address belongs to
							another account.
						</p>
					{/if}
				{/if}
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Add a person</Card.Title>
			<Card.Description>
				Creates their Selva account now, so you can give them access before their first sign-in.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-col gap-4">
				<form
					class="flex flex-wrap items-end gap-2"
					onsubmit={(e) => {
						e.preventDefault();
						searchUsers();
					}}
				>
					<div class="min-w-60 flex-1 space-y-1.5">
						<Label for="user-search">Find a person</Label>
						<Input id="user-search" bind:value={userQuery} placeholder="Name or sign-in name" />
					</div>
					<Button type="submit" variant="outline" disabled={userQuery.trim().length < 2}>
						<Search class="mr-2 h-4 w-4" />
						Search
					</Button>
				</form>
				{#if userHits.length > 0}
					<div class="divide-y rounded-md border">
						{#each userHits as hit (hit.externalId)}
							<div class="flex items-center gap-3 px-3 py-2">
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm">{hit.displayName ?? hit.username}</p>
									<p class="text-muted-foreground truncate text-xs">{hit.username ?? hit.email}</p>
								</div>
								{#if hit.linkedUserId}
									<a href={`/admin/users/${hit.linkedUserId}`}>
										<Button size="sm" variant="ghost">Open</Button>
									</a>
								{:else}
									<Button
										size="sm"
										variant="outline"
										disabled={busy !== null}
										onclick={() => addUser(hit.externalId)}
									>
										<UserPlus class="mr-1.5 h-3.5 w-3.5" />
										Add
									</Button>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>App roles</Card.Title>
			<Card.Description>
				What an app role assigned in the directory grants in Selva. Read at every sign-in.
				{#if !data.isInstanceAdmin}Only an instance admin can change this.{/if}
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-col gap-4">
				{#each mappings as row, i (i)}
					<div class="flex flex-col gap-3 rounded-md border p-3">
						<div class="flex items-end gap-2">
							<div class="flex-1 space-y-1.5">
								<Label for={`role-${i}`}>App role</Label>
								<Input
									id={`role-${i}`}
									bind:value={row.appRole}
									disabled={!data.isInstanceAdmin}
									placeholder="Selva.Admin"
								/>
							</div>
							{#if data.isInstanceAdmin}
								<Button
									variant="ghost"
									size="icon"
									title="Remove"
									onclick={() => mappings.splice(i, 1)}
								>
									<Trash2 class="h-4 w-4" />
								</Button>
							{/if}
						</div>
						<div class="grid gap-2 sm:grid-cols-2">
							{#each ALL_PLATFORM_PERMISSIONS as p (p)}
								<label class="flex items-center gap-2 text-sm">
									<input
										type="checkbox"
										checked={row.platformPermissions.includes(p)}
										disabled={!data.isInstanceAdmin}
										onchange={(e) =>
											togglePermission(row, p, (e.target as HTMLInputElement).checked)}
									/>
									{PERMISSION_LABELS[p]}
								</label>
							{/each}
						</div>
						<div class="flex flex-wrap items-end gap-2">
							<div class="space-y-1.5">
								<Label>Organization role</Label>
								<FilterableDropdown
									aria-label="Organization"
									items={[
										{ id: 'none', label: 'None' },
										...data.orgs.map((org) => ({ id: org.id, label: org.name }))
									]}
									value={row.org?.orgId ?? 'none'}
									disabled={!data.isInstanceAdmin}
									onChange={(v) => setMappingOrg(row, v)}
									size="sm"
									class="w-56"
								/>
							</div>
							{#if row.org}
								<FilterableDropdown
									aria-label="Role in the organization"
									items={[
										{ id: 'member', label: 'member' },
										{ id: 'admin', label: 'admin' }
									]}
									value={row.org.role}
									disabled={!data.isInstanceAdmin}
									onChange={(v) => row.org && (row.org.role = v as 'admin' | 'member')}
									size="sm"
									class="w-32"
								/>
							{/if}
						</div>
					</div>
				{/each}
				{#if data.isInstanceAdmin}
					<div class="flex gap-2">
						<Button
							variant="outline"
							onclick={() => mappings.push({ appRole: '', platformPermissions: [], org: null })}
						>
							<Plus class="mr-2 h-4 w-4" />
							Add a role
						</Button>
						<Button onclick={saveMappings} disabled={busy !== null}>Save roles</Button>
					</div>
				{/if}
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>New users</Card.Title>
			<Card.Description>
				Where someone lands the first time the directory brings them in. Changing it later doesn't
				move anyone.
				{#if !data.isInstanceAdmin}Only an instance admin can change this.{/if}
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<div class="flex flex-wrap items-end gap-2">
				<div class="space-y-1.5">
					<Label>Organization</Label>
					<FilterableDropdown
						aria-label="Organization for new users"
						items={[
							{ id: 'none', label: 'Nowhere' },
							...data.orgs.map((org) => ({ id: org.id, label: org.name }))
						]}
						value={defaults?.orgId ?? 'none'}
						disabled={!data.isInstanceAdmin}
						onChange={setDefaultsOrg}
						size="sm"
						class="w-56"
					/>
				</div>
				{#if defaults && defaultsOrg}
					<div class="space-y-1.5">
						<Label>Project</Label>
						<FilterableDropdown
							aria-label="Project for new users"
							items={defaultsOrg.projects.map((p) => ({ id: p.id, label: p.name }))}
							value={defaults.projectId}
							disabled={!data.isInstanceAdmin}
							onChange={(v) => defaults && (defaults.projectId = v)}
							size="sm"
							class="w-56"
						/>
					</div>
					<div class="space-y-1.5">
						<Label>Project role</Label>
						<FilterableDropdown
							aria-label="Project role for new users"
							items={[
								{ id: 'viewer', label: 'viewer' },
								{ id: 'editor', label: 'editor' }
							]}
							value={defaults.projectRole}
							disabled={!data.isInstanceAdmin}
							onChange={(v) => defaults && (defaults.projectRole = v as 'viewer' | 'editor')}
							size="sm"
							class="w-32"
						/>
					</div>
				{/if}
				{#if data.isInstanceAdmin}
					<Button onclick={saveDefaults} disabled={busy !== null}>Save</Button>
				{/if}
			</div>
			{#if defaults}
				<p class="text-muted-foreground mt-3 text-xs">
					Member of {orgName(defaults.orgId)}, {defaults.projectRole} in the project.
				</p>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Last import</Card.Title>
			<Card.Description>
				From `selva entra import-header-auth`. Fix a conflict in the allowlist or by deleting the
				stale account, then run the command again.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			{#if o.lastImport}
				<div class="flex flex-col gap-3">
					<p class="text-sm">
						{when(o.lastImport.at)}: {o.lastImport.imported} imported, {o.lastImport.conflicts
							.length} conflict(s).
					</p>
					{#if o.lastImport.conflicts.length > 0}
						<ul class="space-y-1 text-sm">
							{#each o.lastImport.conflicts as conflict (conflict.userId)}
								<li class="flex items-center gap-2">
									<!-- Not a link: a conflicting entry was not imported, so no such user exists. -->
									<span class="font-mono text-xs">{conflict.userId}</span>
									<span class="text-muted-foreground text-xs">
										{conflict.reason === 'email_taken'
											? 'address already used by another account'
											: 'no sign-in name in the allowlist'}
									</span>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{:else}
				<p class="text-muted-foreground text-sm">No import yet.</p>
			{/if}
		</Card.Content>
	</Card.Root>
</div>
