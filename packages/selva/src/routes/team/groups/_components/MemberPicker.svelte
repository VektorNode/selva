<script lang="ts">
	import { Button, Card, Checkbox, Search } from '@selvajs/ui';
	import { SvelteSet } from 'svelte/reactivity';
	import type { PersonOption } from '#lib/server/team-groups.server.js';
	import { initialOf } from './group-api.svelte';

	interface Props {
		candidates: PersonOption[];
		busy: boolean;
		onAdd: (userIds: string[]) => Promise<void>;
		onCancel: () => void;
	}

	let { candidates, busy, onAdd, onCancel }: Props = $props();

	let query = $state('');
	const picked = new SvelteSet<string>();

	const matches = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return candidates;
		return candidates.filter(
			(p) => p.label.toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q)
		);
	});

	function togglePick(userId: string) {
		if (picked.has(userId)) picked.delete(userId);
		else picked.add(userId);
	}
</script>

<Card.Root variant="flush">
	<div class="border-border border-b p-2">
		<Search
			bind:value={query}
			placeholder="Search people in the org…"
			aria-label="Search people"
			onkeydown={(e) => e.key === 'Escape' && onCancel()}
		/>
	</div>

	<ul class="max-h-72 overflow-y-auto p-1">
		{#each matches as person (person.userId)}
			<li>
				<label class="hover:bg-hover flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5">
					<Checkbox
						checked={picked.has(person.userId)}
						onCheckedChange={() => togglePick(person.userId)}
					/>
					<span
						class="bg-selected text-2xs flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-medium"
						aria-hidden="true"
					>
						{initialOf(person.label)}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm">{person.label}</span>
						{#if person.email && person.email !== person.label}
							<span class="text-muted-foreground block truncate text-xs">{person.email}</span>
						{/if}
					</span>
				</label>
			</li>
		{:else}
			<li class="text-muted-foreground px-2 py-6 text-center text-sm">
				{candidates.length === 0 ? 'Everyone in the org is already in this group.' : 'No matches.'}
			</li>
		{/each}
	</ul>

	<div class="border-border flex items-center justify-end gap-2 border-t p-2">
		<Button variant="ghost" size="sm" onclick={onCancel}>Cancel</Button>
		<Button
			size="sm"
			disabled={busy || picked.size === 0}
			onclick={async () => {
				await onAdd([...picked]);
				picked.clear();
			}}
		>
			{picked.size > 1 ? `Add ${picked.size} members` : 'Add member'}
		</Button>
	</div>
</Card.Root>
