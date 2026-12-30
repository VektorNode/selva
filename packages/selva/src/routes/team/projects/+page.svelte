<script lang="ts">
	import { areaLabel, isSingleOrg } from '#lib/settings-area.js';
	import {
		AlertDialog,
		Button,
		Card,
		DataTable,
		EmptyState,
		Input,
		Label,
		SectionHeader,
		toast,
		FilterableDropdown
	} from '@selvajs/ui';
	import { Plus, Trash2, FolderKanban, ExternalLink } from '@lucide/svelte';
	import { goto, refreshAll } from '$app/navigation';
	import type { ProjectVisibility } from '@selvajs/platform';
	import type { ProjectRow } from './+page.server';

	interface PageData {
		projects: ProjectRow[];
		canCreate: boolean;
		canCreatePlatform: boolean;
	}
	let { data }: { data: PageData } = $props();

	const VISIBILITY_TONE: Record<string, string> = {
		public: 'border-success/40 text-success',
		org: 'border-blue-500/40 text-blue-600 dark:text-blue-400',
		private: 'border-border text-muted-foreground',
		platform: 'border-border-strong text-foreground'
	};
	const VISIBILITY_LABEL: Record<ProjectVisibility, string> = {
		private: 'Private',
		org: 'Org',
		public: 'Public',
		platform: 'Platform'
	};
	const VISIBILITY_HINT: Record<ProjectVisibility, string> = {
		private: 'Only the members you add can open it.',
		org: 'Every organization member can open it.',
		public: 'Every organization member can open it. Only org owners and admins can choose this.',
		platform:
			'Managed by instance admins only. You choose who can open it, and whether they can solve or just view.'
	};
	const visibilityOptions = $derived<ProjectVisibility[]>([
		'private',
		'org',
		'public',
		...(data.canCreatePlatform ? (['platform'] as const) : [])
	]);

	// The admin API picks the host org and writes past row security, which hides these from orgs.
	const projectsApi = (visibility: ProjectVisibility) =>
		visibility === 'platform' ? '/api/admin/projects' : '/api/v1/projects';

	const projectHref = (project: ProjectRow) =>
		project.visibility === 'platform' && project.canManage
			? `/admin/projects/${project.id}`
			: `/projects?project=${project.id}`;

	let showCreateForm = $state(false);
	let newName = $state('');
	let newDescription = $state('');
	let newVisibility = $state<ProjectVisibility>('private');
	let creating = $state(false);

	let confirmingDelete = $state<ProjectRow | null>(null);
	let deletingId = $state<string | null>(null);

	async function createProject() {
		creating = true;
		const isPlatform = newVisibility === 'platform';
		try {
			const res = await fetch(projectsApi(newVisibility), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: newName,
					description: newDescription || undefined,
					...(isPlatform ? {} : { visibility: newVisibility })
				})
			});
			if (res.ok) {
				toast.success(`Project "${newName}" created`);
				newName = '';
				newDescription = '';
				newVisibility = 'private';
				showCreateForm = false;
				if (isPlatform) {
					// Nobody can open it yet, so go straight to giving access.
					const project = await res.json();
					await goto(`/admin/projects/${project.id}`);
				} else {
					await refreshAll();
				}
			} else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Failed to create project');
			}
		} catch {
			toast.error('Failed to create project');
		} finally {
			creating = false;
		}
	}

	async function deleteProject(project: ProjectRow) {
		deletingId = project.id;
		try {
			const res = await fetch(`${projectsApi(project.visibility)}/${project.id}`, {
				method: 'DELETE'
			});
			if (res.ok) {
				toast.success(`Deleted "${project.name}"`);
				await refreshAll();
			} else {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || err.error || 'Failed to delete project');
			}
		} catch {
			toast.error('Failed to delete project');
		} finally {
			deletingId = null;
			confirmingDelete = null;
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('team')} · Projects</title>
</svelte:head>

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('team')}
		title="Projects"
		description={isSingleOrg()
			? 'Projects hold definitions. Visibility decides who can open them.'
			: "This organization's projects. They hold definitions, and visibility decides who can open them."}
	>
		{#snippet actions()}
			{#if data.canCreate}
				<Button
					onclick={() => (showCreateForm = !showCreateForm)}
					variant={showCreateForm ? 'outline' : 'default'}
				>
					<Plus class="mr-2 h-4 w-4" />
					New project
				</Button>
			{/if}
		{/snippet}
	</SectionHeader>

	{#if showCreateForm}
		<Card.Root>
			<Card.Content class="space-y-3">
				<p class="text-sm font-medium">New project</p>
				<div class="space-y-1.5">
					<Label for="new-name">Name</Label>
					<Input id="new-name" bind:value={newName} />
				</div>
				<div class="space-y-1.5">
					<Label for="new-desc">Description (optional)</Label>
					<Input id="new-desc" bind:value={newDescription} />
				</div>
				<div class="space-y-1.5">
					<Label for="new-visibility">Visibility</Label>
					<FilterableDropdown
						id="new-visibility"
						items={visibilityOptions.map((v) => ({ id: v, label: VISIBILITY_LABEL[v] }))}
						value={newVisibility}
						onChange={(v) => (newVisibility = v as ProjectVisibility)}
					/>
					<p class="text-muted-foreground text-xs">{VISIBILITY_HINT[newVisibility]}</p>
				</div>
				<div class="flex gap-2">
					<Button onclick={createProject} disabled={creating || !newName}>
						{creating ? 'Creating…' : 'Create project'}
					</Button>
					<Button variant="outline" onclick={() => (showCreateForm = false)}>Cancel</Button>
				</div>
			</Card.Content>
		</Card.Root>
	{/if}

	<Card.Root>
		<Card.Content>
			{#if data.projects.length === 0}
				<EmptyState
					icon={FolderKanban}
					title="No projects yet"
					description="Create your first project to start uploading definitions."
				/>
			{:else}
				<DataTable
					rows={data.projects}
					getKey={(p) => p.id}
					columns={[
						{ label: 'Project' },
						{ label: 'Visibility', width: '120px', hideOnMobile: true },
						{ label: 'Members', width: '100px', align: 'right', hideOnMobile: true },
						{ label: 'Updated', width: '120px', align: 'right', hideOnMobile: true },
						{ label: '', width: '40px' }
					]}
				>
					{#snippet row(project)}
						<div class="min-w-0">
							<div class="flex items-center gap-2">
								<a href={projectHref(project)} class="truncate text-sm font-medium hover:underline">
									{project.name}
								</a>
								<a
									href={`/projects?project=${project.id}`}
									class="text-muted-foreground hover:text-foreground"
									aria-label="Open definitions"
								>
									<ExternalLink class="h-3.5 w-3.5" />
								</a>
							</div>
							<p class="text-muted-foreground truncate font-mono text-xs">{project.slug}</p>
						</div>
						<span
							class={`w-fit rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wide uppercase ${VISIBILITY_TONE[project.visibility] ?? VISIBILITY_TONE.private}`}
						>
							{project.visibility}
						</span>
						<span class="text-right font-mono text-sm tabular-nums">
							{project.visibility === 'platform' ? '—' : project.memberCount}
						</span>
						<span class="text-muted-foreground text-right text-xs">
							{new Date(project.updatedAt).toLocaleDateString()}
						</span>
						<div class="flex justify-end">
							{#if project.canManage}
								<Button
									size="sm"
									variant="ghost"
									disabled={deletingId === project.id}
									onclick={() => (confirmingDelete = project)}
									class="text-destructive hover:text-destructive h-8 w-8 p-0"
									aria-label={`Delete ${project.name}`}
								>
									<Trash2 class="h-4 w-4" />
								</Button>
							{/if}
						</div>
					{/snippet}
				</DataTable>
			{/if}
		</Card.Content>
	</Card.Root>
</div>

<AlertDialog.Root open={!!confirmingDelete} onOpenChange={(o) => !o && (confirmingDelete = null)}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete this project?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if confirmingDelete}
					<strong>{confirmingDelete.name}</strong> and its definitions will be deleted.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action
				onclick={() => confirmingDelete && deleteProject(confirmingDelete)}
				disabled={!!deletingId}
			>
				{deletingId ? 'Deleting…' : 'Delete'}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
