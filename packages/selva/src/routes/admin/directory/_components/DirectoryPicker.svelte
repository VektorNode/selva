<script lang="ts" module>
	export interface PickerPage<T> {
		items: T[];
		total?: number;
		next?: string;
	}
</script>

<script lang="ts" generics="T extends { externalId: string }">
	import type { Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { Button, Checkbox, Dialog, Search, Spinner } from '@selvajs/ui';
	import { RotateCcw, X } from '@lucide/svelte';

	interface Props {
		open: boolean;
		title: string;
		description: string;
		placeholder: string;
		/** `null` when the request failed; the page has said why. */
		load: (query: string, cursor?: string) => Promise<PickerPage<T> | null>;
		label: (item: T) => string;
		/** Why a row can't be picked, or `null` when it can. */
		unavailable: (item: T) => string | null;
		/** The row's columns, after the checkbox. Gets the reason a row can't be picked. */
		row: Snippet<[T, string | null]>;
		header: Snippet;
		confirmLabel: (count: number) => string;
		/** Returns the ids that failed: they stay selected and the dialog stays open. */
		onConfirm: (items: T[]) => Promise<string[]>;
	}

	let {
		open = $bindable(),
		title,
		description,
		placeholder,
		load,
		label,
		unavailable,
		row,
		header,
		confirmLabel,
		onConfirm
	}: Props = $props();

	const DEBOUNCE_MS = 300;

	let query = $state('');
	let items = $state<T[]>([]);
	let total = $state<number | undefined>();
	let next = $state<string | undefined>();
	let loading = $state(false);
	let working = $state(false);
	const selected = new SvelteMap<string, T>();

	// A reply to an older query or page must not overwrite a newer one.
	let generation = 0;

	async function reload(q: string) {
		const mine = ++generation;
		loading = true;
		const page = await load(q.trim());
		if (mine !== generation) return;
		loading = false;
		items = page?.items ?? [];
		total = page?.total;
		next = page?.next;
	}

	async function loadMore() {
		if (!next || loading) return;
		const mine = generation;
		loading = true;
		const page = await load(query.trim(), next);
		if (mine !== generation) return;
		loading = false;
		if (!page) {
			next = undefined;
			return;
		}
		items = [...items, ...page.items];
		next = page.next;
	}

	$effect(() => {
		if (!open) return;
		const q = query;
		const timer = setTimeout(() => reload(q), q ? DEBOUNCE_MS : 0);
		return () => clearTimeout(timer);
	});

	function toggle(item: T, on: boolean) {
		if (on) selected.set(item.externalId, item);
		else selected.delete(item.externalId);
	}

	async function confirm() {
		working = true;
		try {
			const failed = new Set(await onConfirm([...selected.values()]));
			for (const id of [...selected.keys()]) if (!failed.has(id)) selected.delete(id);
			if (failed.size === 0) open = false;
			else await reload(query);
		} finally {
			working = false;
		}
	}

	function close(isOpen: boolean) {
		open = isOpen;
		if (!isOpen) {
			query = '';
			selected.clear();
		}
	}

	/** Loads the next page once the end of the list scrolls into view. */
	function loadsMoreWhenVisible(node: HTMLElement) {
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting)) loadMore();
		});
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	const found = $derived(
		total !== undefined ? `${total} found` : `${items.length}${next ? '+' : ''} found`
	);
</script>

<Dialog.Root {open} onOpenChange={close}>
	<Dialog.Content class="sm:max-w-4xl">
		<Dialog.Header>
			<Dialog.Title>{title}</Dialog.Title>
			<Dialog.Description>{description}</Dialog.Description>
		</Dialog.Header>

		<div class="grid min-h-0 gap-6 md:grid-cols-3">
			<div class="flex min-w-0 flex-col gap-2 md:col-span-2">
				<Search bind:value={query} {placeholder} clearable aria-label={placeholder} />
				<p class="text-muted-foreground text-xs" aria-live="polite">
					{loading && items.length === 0 ? 'Loading…' : found}
				</p>
				<div class="h-80 overflow-y-auto rounded-md border">
					<div
						class="bg-muted text-muted-foreground sticky top-0 z-10 flex items-center gap-3 border-b px-3 py-2 text-xs font-medium"
					>
						<span class="size-4 shrink-0"></span>
						{@render header()}
					</div>
					{#each items as item (item.externalId)}
						{@const reason = unavailable(item)}
						{@const id = `pick-${item.externalId}`}
						<label
							for={id}
							class={[
								'flex items-center gap-3 px-3 py-2 text-sm',
								reason
									? 'text-faint-foreground cursor-not-allowed'
									: selected.has(item.externalId)
										? 'bg-selected cursor-pointer'
										: 'hover:bg-hover cursor-pointer'
							]}
						>
							<Checkbox
								{id}
								checked={selected.has(item.externalId)}
								disabled={reason !== null}
								onCheckedChange={(on) => toggle(item, on === true)}
							/>
							{@render row(item, reason)}
						</label>
					{:else}
						{#if !loading}
							<p class="text-muted-foreground px-3 py-6 text-center text-xs">
								{query.trim() ? `No matches for "${query.trim()}"` : 'Nothing to show.'}
							</p>
						{/if}
					{/each}
					{#if next}
						<div use:loadsMoreWhenVisible class="flex justify-center py-3">
							<Spinner class="size-4" />
						</div>
					{/if}
				</div>
			</div>

			<div class="flex min-w-0 flex-col gap-2">
				<div class="flex items-center justify-between gap-2">
					<p class="text-sm font-medium">Selected ({selected.size})</p>
					<Button
						variant="ghost"
						size="sm"
						disabled={selected.size === 0}
						onclick={() => selected.clear()}
					>
						<RotateCcw class="mr-1.5 h-3.5 w-3.5" />
						Reset
					</Button>
				</div>
				{#if selected.size === 0}
					<p class="text-muted-foreground text-xs">Nothing selected yet.</p>
				{:else}
					<ul class="flex max-h-80 flex-col gap-2 overflow-y-auto">
						{#each [...selected.values()] as item (item.externalId)}
							<li
								class="bg-raised shadow-raised flex items-center gap-2 rounded-md border py-1 pr-1 pl-3"
							>
								<span class="min-w-0 flex-1 truncate text-sm">{label(item)}</span>
								<Button
									variant="ghost"
									size="icon"
									class="h-7 w-7"
									aria-label={`Remove ${label(item)}`}
									onclick={() => selected.delete(item.externalId)}
								>
									<X class="h-3.5 w-3.5" />
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>

		<Dialog.Footer>
			<Button variant="outline" onclick={() => close(false)}>Cancel</Button>
			<Button disabled={selected.size === 0 || working} onclick={confirm}>
				{confirmLabel(selected.size)}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
