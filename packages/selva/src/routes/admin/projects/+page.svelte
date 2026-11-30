<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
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
	import { Folders, Plus } from '@lucide/svelte';
	import { goto, refreshAll } from '$app/navigation';
	import type { PlatformProjectRow, OrgOption } from './+page.server';

	interface PageData {
		projects: PlatformProjectRow[];
		orgOptions: OrgOption[];
	}
	let { data }: { data: PageData } = $props();

	let showCreate = $state(false);
	let creating = $state(false);
	let newName = $state('');
	let newDescription = $state('');
	let newOrgId = $state<string>('');

	$effect(() => {
		if (showCreate && !newOrgId && data.orgOptions.length > 0) {
			newOrgId = data.orgOptions[0].id;
		}
	});

	async function create() {
		if (!newName.trim()) {
			toast.error('Name is required');
			return;
		}
		creating = true;
		try {
			const res = await fetch('/api/admin/projects', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: newName.trim(),
					description: newDescription.trim() || undefined,
					orgId: newOrgId || undefined
				})
			});
			if (!res.ok) {
				const body = await res.json().catch(() => ({}));
				throw new Error(body.message ?? `HTTP ${res.status}`);
			}
			const project = await res.json();
			toast.success(`Created “${project.name}”`);
			showCreate = false;
			newName = '';
			newDescription = '';
			await refreshAll();
			goto(`/admin/projects/${project.id}`);
		} catch (err) {
			toast.error((err as Error).message);
		} finally {
			creating = false;
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('admin')} · Platform projects</title>
</svelte:head>

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('admin')}
		title="Platform projects"
		description="Projects owned by platform admins. Grant orgs or individual users view/solve access without project membership."
	>
		{#snippet actions()}
			<Button size="sm" onclick={() => (showCreate = true)} class="gap-1.5">
				<Plus class="h-3.5 w-3.5" /> New project
			</Button>
		{/snippet}
	</SectionHeader>

	{#if showCreate}
		<Card.Root>
			<Card.Content class="space-y-4 pt-6">
				<div class="space-y-1.5">
					<Label for="new-name">Name</Label>
					<Input id="new-name" bind:value={newName} placeholder="Shared templates" />
				</div>
				<div class="space-y-1.5">
					<Label for="new-desc">Description (optional)</Label>
					<Input id="new-desc" bind:value={newDescription} />
				</div>
				<div class="space-y-1.5">
					<Label for="new-org">Host organization</Label>
					<FilterableDropdown
						id="new-org"
						items={data.orgOptions.map((org) => ({
							id: org.id,
							label: `${org.name} (${org.slug})`
						}))}
						value={newOrgId}
						onChange={(v) => (newOrgId = v)}
					/>
					<p class="text-muted-foreground text-xs">
						Storage and compute use this org. Membership in this org does NOT grant access —
						visibility = platform overrides.
					</p>
				</div>
				<div class="flex justify-end gap-2 pt-2">
					<Button variant="outline" size="sm" onclick={() => (showCreate = false)}>Cancel</Button>
					<Button size="sm" disabled={creating} onclick={create}>
						{creating ? 'Creating…' : 'Create'}
					</Button>
				</div>
			</Card.Content>
		</Card.Root>
	{/if}

	<Card.Root>
		<Card.Content class="pt-6">
			{#if data.projects.length === 0}
				<EmptyState
					icon={Folders}
					title="No platform projects"
					description="Click “New project” to create one. Platform projects are managed by instance admins and granted to orgs or individual users."
				/>
			{:else}
				<DataTable
					rows={data.projects}
					getKey={(p) => p.id}
					columns={[
						{ label: 'Project' },
						{ label: 'Host org', width: '200px', hideOnMobile: true },
						{ label: 'Created', width: '140px', align: 'right', hideOnMobile: true }
					]}
				>
					{#snippet row(project)}
						<a href={`/admin/projects/${project.id}`} class="min-w-0 hover:underline">
							<p class="truncate text-sm font-medium">{project.name}</p>
							<p class="text-muted-foreground truncate font-mono text-xs">{project.slug}</p>
						</a>
						<span class="truncate text-sm">{project.hostOrgName}</span>
						<span class="text-muted-foreground text-right text-xs">
							{new Date(project.createdAt).toLocaleDateString()}
						</span>
					{/snippet}
				</DataTable>
			{/if}
		</Card.Content>
	</Card.Root>
</div>
