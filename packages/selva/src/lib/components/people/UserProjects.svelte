<script lang="ts">
	import {
		Button,
		ConfirmDialog,
		DataTable,
		FilterableDropdown,
		Input,
		toast,
		type DataTableColumn
	} from '@selvajs/ui';
	import { Lock, Plus, Search, X } from '@lucide/svelte';
	import { refreshAll } from '$app/navigation';
	import type { ProjectRole, ProjectVisibility } from '@selvajs/platform';
	import type { UserOrgAccess, UserProjectAccess } from '@selvajs/server/organizations';

	interface Props {
		userId: string;
		/** The person, for confirmations. */
		label: string;
		projects: UserProjectAccess[];
		otherProjects: UserOrgAccess['otherProjects'];
		/** Instance admins manage members of any project; everyone else only where they're owner. */
		isPlatformAdmin: boolean;
		hiddenPrivateProjects: number;
		/** `/projects` lists the acting org only, so other orgs' projects can't be linked. */
		linkable: boolean;
	}
	let {
		userId,
		label,
		projects,
		otherProjects,
		isPlatformAdmin,
		hiddenPrivateProjects,
		linkable
	}: Props = $props();

	const ROLE_MEANING: Record<ProjectRole, string> = {
		owner: 'Manage and edit',
		editor: 'Edit',
		viewer: 'View and solve'
	};
	const VISIBILITY_MEANING: Record<ProjectVisibility, string> = {
		private: 'Members only',
		org: 'Whole organization',
		public: 'Public',
		platform: 'By grant'
	};

	const columns: DataTableColumn[] = [
		{ label: 'Project' },
		{ label: 'Who can see it', width: '11rem', hideOnMobile: true },
		{ label: 'This person can', width: '11rem' },
		{ label: '', width: '2rem' }
	];

	const ROLES: ProjectRole[] = ['owner', 'editor', 'viewer'];
	const roleItems = ROLES.map((r) => ({ id: r, label: ROLE_MEANING[r] }));

	const summary = $derived(
		(
			[
				['owner', 'Owns'],
				['editor', 'edits'],
				['viewer', 'views']
			] as const
		)
			.map(([role, verb]) => [verb, projects.filter((p) => p.role === role).length] as const)
			.filter(([, n]) => n > 0)
			.map(([verb, n]) => `${verb} ${n}`)
			.join(', ')
	);

	const COLLAPSED = 10;
	let query = $state('');
	let showAll = $state(false);

	const matches = $derived(
		projects.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);
	// A search shows every hit: hiding one behind "Show all" reads as "not found".
	const visible = $derived(showAll || query.trim() ? matches : matches.slice(0, COLLAPSED));

	// Mirrors `requireCanManage(…, 'members')`, which stays the load-bearing check.
	const canManage = (p: { viewerIsOwner: boolean }) => isPlatformAdmin || p.viewerIsOwner;
	const addable = $derived(otherProjects.filter(canManage));

	let busy = $state(false);

	async function send(url: string, method: string, body: object | null, done: string) {
		busy = true;
		try {
			const res = await fetch(url, {
				method,
				headers: body ? { 'Content-Type': 'application/json' } : undefined,
				body: body ? JSON.stringify(body) : undefined
			});
			if (res.ok) toast.success(done);
			else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Could not change project access');
			}
			return res.ok;
		} catch {
			toast.error('Could not change project access');
			return false;
		} finally {
			await refreshAll();
			busy = false;
		}
	}

	const memberUrl = (projectId: string) =>
		`/api/v1/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`;

	/** A change waiting on confirmation. `role: null` removes the membership. */
	let pending = $state<{ project: UserProjectAccess; role: ProjectRole | null } | null>(null);
	let showConfirm = $state(false);

	function requestChange(project: UserProjectAccess, role: ProjectRole | null) {
		// The server wants `?confirm=true` to take ownership away, so that always asks first.
		if (role === null || project.role === 'owner') {
			pending = { project, role };
			showConfirm = true;
			return;
		}
		send(memberUrl(project.id), 'PATCH', { role }, 'Access updated');
	}

	async function applyPending() {
		if (!pending) return;
		const { project, role } = pending;
		const confirm = project.role === 'owner' ? '?confirm=true' : '';
		const ok = await send(
			memberUrl(project.id) + confirm,
			role === null ? 'DELETE' : 'PATCH',
			role === null ? null : { role },
			role === null ? `Removed from ${project.name}` : 'Access updated'
		);
		if (ok) showConfirm = false;
	}

	let addProjectId = $state('');
	let addRole = $state<ProjectRole>('viewer');

	async function addToProject() {
		const target = addable.find((p) => p.id === addProjectId);
		if (!target) return;
		const ok = await send(
			`/api/v1/projects/${encodeURIComponent(target.id)}/members`,
			'POST',
			{ userId, role: addRole },
			`Added to ${target.name}`
		);
		if (ok) addProjectId = '';
	}
</script>

<div class="space-y-2">
	<div class="flex flex-wrap items-end justify-between gap-2">
		<div>
			<p class="text-sm font-medium">
				Added to {projects.length + hiddenPrivateProjects} project{projects.length +
					hiddenPrivateProjects ===
				1
					? ''
					: 's'}
			</p>
			{#if summary}
				<p class="text-muted-foreground text-xs first-letter:uppercase">{summary}</p>
			{/if}
		</div>
		{#if projects.length > COLLAPSED}
			<div class="relative w-full sm:w-64">
				<Search
					class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
				/>
				<Input type="search" placeholder="Find a project" bind:value={query} class="pl-9" />
			</div>
		{/if}
	</div>

	{#if visible.length > 0}
		<DataTable rows={visible} {columns} getKey={(p) => p.id}>
			{#snippet row(p)}
				{#if linkable}
					<a
						href={`/projects?project=${encodeURIComponent(p.slug)}`}
						class="truncate text-sm font-medium hover:underline"
					>
						{p.name}
					</a>
				{:else}
					<span class="truncate text-sm font-medium">{p.name}</span>
				{/if}
				<span class="text-muted-foreground text-sm">{VISIBILITY_MEANING[p.visibility]}</span>
				{#if canManage(p)}
					<FilterableDropdown
						aria-label={`Access to ${p.name}`}
						items={roleItems}
						value={p.role}
						disabled={busy}
						onChange={(v) => {
							if (v !== p.role) requestChange(p, v as ProjectRole);
						}}
						size="sm"
						class="w-full"
					/>
					<Button
						size="sm"
						variant="ghost"
						class="text-muted-foreground hover:text-destructive h-8 w-8 p-0"
						aria-label={`Remove from ${p.name}`}
						title="Remove from project"
						disabled={busy}
						onclick={() => requestChange(p, null)}
					>
						<X class="h-4 w-4" />
					</Button>
				{:else}
					<span class="text-sm" title="Only this project's owners can change this.">
						{ROLE_MEANING[p.role]}
					</span>
					<span></span>
				{/if}
			{/snippet}
		</DataTable>
	{:else if query.trim()}
		<p class="text-muted-foreground text-sm">No project matches "{query.trim()}".</p>
	{/if}

	{#if !query.trim() && matches.length > COLLAPSED}
		<Button variant="ghost" size="sm" onclick={() => (showAll = !showAll)}>
			{showAll ? 'Show fewer' : `Show all ${matches.length}`}
		</Button>
	{/if}

	{#if addable.length > 0}
		<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
			<FilterableDropdown
				aria-label="Project to add them to"
				items={[
					{ id: '', label: 'Add to a project…' },
					...addable.map((p) => ({ id: p.id, label: p.name }))
				]}
				value={addProjectId}
				onChange={(v) => (addProjectId = v)}
				size="sm"
				class="w-full sm:w-64"
			/>
			<FilterableDropdown
				aria-label="Access to give"
				items={roleItems}
				value={addRole}
				onChange={(v) => (addRole = v as ProjectRole)}
				size="sm"
				class="w-full sm:w-44"
			/>
			<Button size="sm" disabled={busy || !addProjectId} onclick={addToProject}>
				<Plus class="mr-1.5 h-4 w-4" />
				Add
			</Button>
		</div>
	{/if}

	{#if hiddenPrivateProjects > 0}
		<p class="text-muted-foreground flex items-center gap-1.5 text-xs">
			<Lock class="h-3.5 w-3.5" />
			{hiddenPrivateProjects} of these {hiddenPrivateProjects === 1 ? 'is' : 'are'} private and you aren't
			a member, so {hiddenPrivateProjects === 1 ? "its name isn't" : "their names aren't"} shown.
		</p>
	{/if}
	<p class="text-muted-foreground text-xs">
		This lists direct memberships. They can also open organization-wide and public projects they
		weren't added to.
	</p>
</div>

<ConfirmDialog
	bind:open={showConfirm}
	title={pending?.role === null ? 'Remove from project?' : 'Take away ownership?'}
	description={pending
		? pending.role === null
			? `Remove ${label} from "${pending.project.name}"?`
			: `${label} will no longer own "${pending.project.name}".`
		: undefined}
	confirmLabel={pending?.role === null ? 'Remove' : 'Change'}
	pendingLabel="Saving…"
	variant="destructive"
	onConfirm={applyPending}
/>
