<script module lang="ts">
	import type { LucideIconNode } from '@lucide/svelte';
	import { SvelteMap } from 'svelte/reactivity';

	let catalog: Promise<Map<string, LucideIconNode[]>> | undefined;

	function loadIcons() {
		return (catalog ??= import('lucide').then(({ icons }) => {
			const byName = new SvelteMap<string, LucideIconNode[]>();
			for (const [exportName, icon] of Object.entries(icons)) {
				const name = exportName
					.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
					.replace(/([a-zA-Z]{2})(\d)/g, '$1-$2')
					.toLowerCase();
				if (!byName.has(name)) byName.set(name, icon as LucideIconNode[]);
			}
			return byName;
		}));
	}
</script>

<script lang="ts">
	import { Icon } from '@lucide/svelte';
	import type { Component } from 'svelte';

	let {
		icon,
		fallback: Fallback,
		letters,
		class: className = 'size-4 shrink-0'
	}: {
		icon?: string;
		fallback?: Component<{ class?: string }>;
		letters?: string;
		class?: string;
	} = $props();
	let icons = $state.raw<Map<string, LucideIconNode[]>>();
	const name = $derived(icon?.startsWith('lucide:') ? icon.slice(7) : undefined);
	const node = $derived(name ? icons?.get(name) : undefined);
	const text = $derived(icon && !icon.includes(':') ? icon.slice(0, 2) : letters);

	$effect(() => {
		if (name && !icons)
			void loadIcons()
				.then((result) => (icons = result))
				.catch(() => {});
	});
</script>

{#if node}
	<Icon iconNode={node} class={className} />
{:else if text}
	<span class="text-xs font-semibold shrink-0 leading-none">{text}</span>
{:else if Fallback}
	<Fallback class={className} />
{/if}
