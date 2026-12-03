<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import { Button, Card, ConfirmDialog, EmptyState, toast } from '@selvajs/ui';
	import { ArrowLeft, Ban, Building2, CircleCheck, KeyRound, Trash2 } from '@lucide/svelte';
	import { goto, refreshAll } from '$app/navigation';
	import type { PlatformPermission, TenancyMode } from '@selvajs/platform';
	import { ALL_PLATFORM_PERMISSIONS } from '@selvajs/platform';
	import type { UserAccessWithSources } from '#lib/server/admin/userAccess.server.js';
	import type { UserDetail } from './+page.server';
	import UserAvatar from '#lib/components/UserAvatar.svelte';
	import UserProjects from '#lib/components/people/UserProjects.svelte';
	import OrgMemberControls from '#lib/components/people/OrgMemberControls.svelte';
	import type { EditableOrg } from '#lib/server/admin/orgPeople.server.js';
	import { primaryLabel, emailSubtitle } from '#lib/user-display.js';
	import { PERMISSION_LABELS, PERMISSION_DESCRIPTIONS, ROLE_TONE } from '#lib/permission-labels.js';

	interface Props {
		data: {
			user: UserDetail;
			access: UserAccessWithSources;
			soleInstanceAdmin: boolean;
			isPlatformAdmin: boolean;
			isSelf: boolean;
			tenancy: TenancyMode;
			actorUserId: string;
			editableOrg: EditableOrg | null;
		};
	}
	let { data }: Props = $props();

	const user = $derived(data.user);
	const label = $derived(primaryLabel(user, user.id));
	const email = $derived(emailSubtitle(user));

	// Removing a platform admin is a platform-scope change: `manage_instance_users`
	// alone gets a 403 (requireCanRemoveInstanceAdmin), so don't offer it.
	const removalBlockReason = $derived(
		user.platformPermissions.includes('instance_admin') && !data.isPlatformAdmin
			? 'Only a platform admin can remove another platform admin.'
			: data.soleInstanceAdmin
				? 'This is the only instance admin. Promote someone else first.'
				: null
	);

	const formatDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : '—');

	let updating = $state(false);
	let disabling = $state(false);
	let deleting = $state(false);
	let showDisableConfirm = $state(false);
	let showDeleteConfirm = $state(false);

	function permissionLock(p: PlatformPermission): string | null {
		if (!data.isPlatformAdmin) return 'Only a platform admin can change instance permissions.';
		if (p === 'instance_admin' && data.soleInstanceAdmin)
			return 'Cannot remove the only instance admin.';
		return null;
	}

	async function errorMessage(res: Response, fallback: string) {
		const err = await res.json().catch(() => ({}));
		return err.message || err.error || fallback;
	}

	async function togglePermission(p: PlatformPermission, checked: boolean) {
		const permissions = checked
			? [...user.platformPermissions, p]
			: user.platformPermissions.filter((x) => x !== p);
		updating = true;
		try {
			const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ permissions })
			});
			if (res.ok) toast.success('Permissions updated');
			else toast.error(await errorMessage(res, 'Failed to update permissions'));
		} catch {
			toast.error('Failed to update permissions');
		} finally {
			updating = false;
			await refreshAll();
		}
	}

	let enabling = $state(false);

	async function enableUser() {
		enabling = true;
		try {
			const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/enable`, {
				method: 'POST'
			});
			if (res.ok) {
				toast.success(`${label} enabled`);
				await refreshAll();
			} else toast.error(await errorMessage(res, 'Failed to enable user'));
		} catch {
			toast.error('Failed to enable user');
		} finally {
			enabling = false;
		}
	}

	const link = $derived(data.access.directoryLink);
	const roleSources = $derived(
		new Map(
			data.access.platformPermissions.map((p) => [p.permission, p.sources.map((s) => s.label)])
		)
	);

	async function disableUser() {
		disabling = true;
		try {
			const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/disable`, {
				method: 'POST'
			});
			if (res.ok) {
				toast.success(`${label} disabled`);
				showDisableConfirm = false;
				await refreshAll();
			} else toast.error(await errorMessage(res, 'Failed to disable user'));
		} catch {
			toast.error('Failed to disable user');
		} finally {
			disabling = false;
		}
	}

	async function deleteUser() {
		deleting = true;
		try {
			const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
				method: 'DELETE'
			});
			if (res.ok) {
				toast.success(`${label} deleted`);
				showDeleteConfirm = false;
				await goto('/admin/users');
			} else toast.error(await errorMessage(res, 'Failed to delete user'));
		} catch {
			toast.error('Failed to delete user');
		} finally {
			deleting = false;
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('admin')} · {label}</title>
</svelte:head>

{#snippet sectionTitle(text: string, count?: number)}
	<h2 class="text-muted-foreground text-xs font-medium tracking-wider uppercase">
		{text}{#if count !== undefined}<span class="text-faint-foreground ml-1.5">{count}</span>{/if}
	</h2>
{/snippet}

<div class="space-y-6">
	<a
		href="/admin/users"
		class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
	>
		<ArrowLeft class="h-4 w-4" />
		People
	</a>

	<!-- Identity -->
	<Card.Root>
		<Card.Content class="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start">
			<div class="flex min-w-0 flex-1 items-start gap-3">
				<UserAvatar name={label} />
				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<h1 class="truncate text-lg font-semibold">{label}</h1>
						{#if data.isSelf}
							<span class="bg-muted text-muted-foreground text-2xs rounded-sm px-2 py-0.5">
								You
							</span>
						{/if}
						{#if user.disabled}
							<span
								class="bg-muted text-muted-foreground text-2xs rounded-sm border px-2 py-0.5 font-mono uppercase"
							>
								disabled
							</span>
						{:else if !user.lastLoginAt}
							<span
								class="text-2xs border-warning/40 bg-warning/5 text-warning rounded-sm border px-2 py-0.5 font-mono uppercase"
							>
								never signed in
							</span>
						{/if}
					</div>
					{#if email}<p class="text-muted-foreground truncate text-sm">{email}</p>{/if}
					<dl
						class="text-muted-foreground mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs"
					>
						<dt>ID</dt>
						<dd class="truncate font-mono">{user.id}</dd>
						<dt>Created</dt>
						<dd>{formatDate(user.createdAt)}</dd>
						<dt>Last sign-in</dt>
						<dd>{user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Never'}</dd>
						{#if link}
							<dt>Directory</dt>
							<dd>
								{link.kind === 'guest' ? 'Guest' : link.kind === 'member' ? 'Member' : 'Linked'}
								{#if link.managed}· in a linked group at least once{/if}
								{#if link.disabledByDirectory}· disabled by the directory refresh{/if}
							</dd>
						{/if}
						{#if data.access.groups.length > 0}
							<dt>Groups</dt>
							<dd>{data.access.groups.map((g) => g.name).join(', ')}</dd>
						{/if}
					</dl>
				</div>
			</div>
			<div class="flex shrink-0 gap-2">
				{#if user.disabled}
					<Button
						variant="outline"
						size="sm"
						disabled={enabling}
						title="They can sign in again. Revoked API keys stay revoked."
						onclick={enableUser}
					>
						<CircleCheck class="mr-1.5 h-4 w-4" />
						Enable
					</Button>
				{:else}
					<Button
						variant="outline"
						size="sm"
						disabled={disabling || !!removalBlockReason || data.isSelf}
						title={removalBlockReason ?? 'They keep their history but cannot sign in'}
						onclick={() => (showDisableConfirm = true)}
					>
						<Ban class="mr-1.5 h-4 w-4" />
						Disable
					</Button>
				{/if}
				<Button
					variant="destructive"
					size="sm"
					disabled={deleting || !!removalBlockReason || data.isSelf}
					title={removalBlockReason ?? undefined}
					onclick={() => (showDeleteConfirm = true)}
				>
					<Trash2 class="mr-1.5 h-4 w-4" />
					Delete
				</Button>
			</div>
		</Card.Content>
	</Card.Root>

	<!-- Organizations and projects -->
	<section class="space-y-3">
		{#if data.tenancy === 'single'}
			{@render sectionTitle('Organization')}
		{:else}
			{@render sectionTitle('Organizations', data.access.orgs.length)}
		{/if}
		{#if data.access.orgs.length === 0}
			<Card.Root>
				<Card.Content class="pt-6">
					<EmptyState
						icon={Building2}
						title="Not in any organization"
						description="They can sign in but reach no projects. Invite them from People."
					/>
				</Card.Content>
			</Card.Root>
		{:else}
			{#each data.access.orgs as o (o.org.id)}
				{@const fullAccess = o.role === 'owner' || o.role === 'admin'}
				{@const editable = data.editableOrg?.orgId === o.org.id ? data.editableOrg : null}
				<Card.Root>
					<Card.Content class="space-y-3 pt-6">
						<div class="flex flex-wrap items-center gap-2">
							<Building2 class="text-faint-foreground h-4 w-4" />
							<p class="font-medium">{o.org.name}</p>
							{#if !editable}
								<span
									class={`text-2xs rounded-sm border px-2 py-0.5 font-mono tracking-wide uppercase ${ROLE_TONE[o.role]}`}
								>
									{o.role}
								</span>
							{/if}
							<span class="text-faint-foreground font-mono text-xs">{o.org.slug}</span>
						</div>
						{#if editable}
							<OrgMemberControls
								orgId={editable.orgId}
								orgName={editable.orgName}
								member={{ userId: user.id, role: o.role, permissions: o.permissions }}
								{label}
								actorUserId={data.actorUserId}
								actorRole={editable.actorRole}
								ownerCount={editable.ownerCount}
							/>
						{:else}
							<p class="text-muted-foreground text-sm">
								{#if fullAccess}
									Can manage members, projects, definitions and compute for the whole organization.
								{:else if o.permissions.length > 0}
									{o.permissions.map((p) => PERMISSION_LABELS[p]).join(', ')}.
								{:else}
									No organization permissions: sees only projects they are added to, plus
									org-visible ones.
								{/if}
							</p>
							{#if data.editableOrg}
								<p class="text-faint-foreground text-xs">
									Switch to {o.org.name} to change their role here.
								</p>
							{/if}
						{/if}

						<UserProjects
							userId={user.id}
							{label}
							projects={o.projects}
							otherProjects={o.otherProjects}
							isPlatformAdmin={data.isPlatformAdmin}
							hiddenPrivateProjects={o.hiddenPrivateProjects}
							linkable={data.tenancy === 'single' || data.editableOrg?.orgId === o.org.id}
						/>
					</Card.Content>
				</Card.Root>
			{/each}
		{/if}
	</section>

	{#if data.access.platformGrants.length > 0}
		<section class="space-y-3">
			{@render sectionTitle('Platform project grants', data.access.platformGrants.length)}
			<Card.Root>
				<Card.Content class="pt-6">
					<div class="divide-y overflow-hidden rounded-md border">
						{#each data.access.platformGrants as g (g.grantId)}
							<a
								href={`/admin/projects/${encodeURIComponent(g.project.id)}`}
								class="hover:bg-hover flex items-center gap-3 px-3 py-2 text-sm"
							>
								<span class="min-w-0 flex-1 truncate">
									{g.project.name}
									<span class="text-faint-foreground text-xs">· {g.project.hostOrgName}</span>
								</span>
								<span class="text-muted-foreground text-xs">
									{g.viaOrg ? `via ${g.viaOrg.name}` : 'direct'}
								</span>
								<span
									class="bg-raised text-2xs w-24 rounded-sm border px-2 py-0.5 text-center font-mono uppercase"
								>
									{g.canSolve ? 'view + solve' : 'view'}
								</span>
							</a>
						{/each}
					</div>
				</Card.Content>
			</Card.Root>
		</section>
	{/if}

	<!-- Instance permissions -->
	<section class="space-y-3">
		{@render sectionTitle('Instance permissions')}
		<Card.Root>
			<Card.Content class="space-y-3 pt-6">
				<p class="text-muted-foreground flex items-center gap-1.5 text-xs">
					<KeyRound class="h-3.5 w-3.5" />
					Apply to the whole server, across every organization.
				</p>
				<div class="grid gap-2 sm:grid-cols-2">
					{#each ALL_PLATFORM_PERMISSIONS as p (p)}
						{@const lock = permissionLock(p)}
						<label
							class={`flex items-start gap-2 rounded-md border p-2.5 ${
								lock ? 'cursor-not-allowed opacity-60' : 'hover:bg-hover cursor-pointer'
							}`}
							title={lock ?? undefined}
						>
							<input
								type="checkbox"
								class="mt-0.5 shrink-0"
								checked={user.platformPermissions.includes(p)}
								disabled={updating || !!lock}
								onchange={(e) => togglePermission(p, (e.target as HTMLInputElement).checked)}
							/>
							<div class="min-w-0">
								<p class="text-sm leading-tight font-medium">{PERMISSION_LABELS[p]}</p>
								<p class="text-muted-foreground mt-0.5 text-xs">{PERMISSION_DESCRIPTIONS[p]}</p>
								{#if roleSources.has(p)}
									<p class="text-muted-foreground mt-0.5 text-xs">
										From app role {roleSources.get(p)!.join(', ')}: change the role to remove it.
									</p>
								{/if}
							</div>
						</label>
					{/each}
				</div>
			</Card.Content>
		</Card.Root>
	</section>
</div>

<ConfirmDialog
	bind:open={showDisableConfirm}
	title="Disable user?"
	description={`Disable "${label}"? They keep their identity and history but cannot sign in. Enabling them later doesn't bring back their API keys.`}
	confirmLabel="Disable"
	pendingLabel="Disabling…"
	variant="destructive"
	onConfirm={disableUser}
/>

<ConfirmDialog
	bind:open={showDeleteConfirm}
	title="Delete user?"
	description={`Delete "${label}"? This cannot be undone.`}
	confirmLabel="Delete"
	pendingLabel="Deleting…"
	variant="destructive"
	onConfirm={deleteUser}
/>
