<script lang="ts">
	import { Plus, Search, FolderOpen } from '@lucide/svelte';
	import type { ProjectWithMembers, DefinitionRecord } from '../+page.server';

	interface Props {
		projects: ProjectWithMembers[];
		records: DefinitionRecord[];
		activeProjectId: string | null;
		canManageProjects: boolean;
		onSelect: (id: string | null) => void;
		onNewProject: () => void;
	}

	let { projects, records, activeProjectId, canManageProjects, onSelect, onNewProject }: Props =
		$props();

	let filterQuery = $state('');

	const filteredProjects = $derived.by(() => {
		const q = filterQuery.trim().toLowerCase();
		if (!q) return projects;
		return projects.filter((p) => p.name.toLowerCase().includes(q));
	});

	let list = $state<HTMLElement>();

	// A `?project=` link can select a row that is below the fold.
	$effect(() => {
		if (activeProjectId) {
			list?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
		}
	});

	function onFilterKey(e: KeyboardEvent) {
		if (e.key === 'Escape') filterQuery = '';
		else if (e.key === 'Enter' && filterQuery.trim() && filteredProjects[0]) {
			onSelect(filteredProjects[0].id);
		}
	}

	// Active and inactive rows differ in box shape but keep text and counts at the same x.
	function rowClass(isActive: boolean) {
		return `group relative flex shrink-0 items-center gap-2 py-1.5 pr-2.5 text-left transition-colors ${
			isActive
				? 'bg-selected text-foreground w-[calc(100%-0.5rem)] rounded-r-md pl-4.5'
				: 'text-muted-foreground hover:bg-hover hover:text-foreground mx-2 w-[calc(100%-1rem)] rounded-md pl-2.5'
		}`;
	}
</script>

<!-- Phones get the page's project picker instead: this column would leave the list ~150px. -->
<aside class="border-border bg-background hidden w-60 shrink-0 flex-col border-r sm:flex">
	<div class="flex items-center justify-between px-4 pt-5 pb-3">
		<span class="text-muted-foreground text-xs font-medium tracking-wider uppercase">
			Projects
		</span>
		{#if canManageProjects}
			<button
				onclick={onNewProject}
				class="text-muted-foreground hover:text-foreground rounded-sm p-0.5 transition-colors"
				title="New project"
				aria-label="New project"
			>
				<Plus class="h-3.5 w-3.5" />
			</button>
		{/if}
	</div>

	{#if projects.length > 4}
		<div class="relative mx-3 mb-2">
			<Search
				class="text-muted-foreground pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2"
			/>
			<input
				bind:value={filterQuery}
				onkeydown={onFilterKey}
				placeholder="Filter projects"
				aria-label="Filter projects"
				class="border-input bg-background placeholder:text-muted-foreground focus:border-ring h-7 w-full rounded-md border pr-2 pl-7 text-xs transition-colors outline-none"
			/>
		</div>
	{/if}

	<nav class="flex min-h-0 flex-1 flex-col">
		<!-- All projects pseudo-row -->
		<button
			onclick={() => onSelect(null)}
			class={rowClass(activeProjectId === null)}
			aria-current={activeProjectId === null}
		>
			{#if activeProjectId === null}
				<span class="bg-primary absolute top-0 bottom-0 left-0 w-0.75" aria-hidden="true"></span>
			{/if}
			<FolderOpen class="h-3.5 w-3.5 shrink-0 opacity-70" />
			<span class="flex-1 truncate text-sm font-medium">All projects</span>
			<span class="shrink-0 font-mono text-[11px] tabular-nums opacity-60">{records.length}</span>
		</button>

		<div class="border-border mt-2 border-t"></div>

		<div bind:this={list} class="min-h-0 flex-1 space-y-px overflow-y-auto pt-2 pb-4">
			{#each filteredProjects as project (project.id)}
				{@const isActive = activeProjectId === project.id}
				{@const defCount = records.filter((r) => r.projectId === project.id).length}
				<button
					onclick={() => onSelect(project.id)}
					class={rowClass(isActive)}
					aria-current={isActive}
					title={project.name}
				>
					{#if isActive}
						<span class="bg-primary absolute top-0 bottom-0 left-0 w-0.75" aria-hidden="true"
						></span>
					{/if}
					<span class="flex-1 truncate text-sm font-medium">{project.name}</span>
					<span class="shrink-0 font-mono text-[11px] tabular-nums opacity-60">{defCount}</span>
				</button>
			{/each}

			{#if projects.length === 0}
				<p class="text-muted-foreground px-2 py-4 text-center text-xs">No projects yet</p>
			{:else if filteredProjects.length === 0 && filterQuery}
				<p class="text-muted-foreground px-2 py-4 text-center text-xs">
					No matches for "{filterQuery}"
				</p>
			{/if}
		</div>
	</nav>
</aside>
