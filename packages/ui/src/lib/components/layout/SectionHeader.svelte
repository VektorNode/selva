<script lang="ts">
	import type { Snippet } from 'svelte';

	interface SectionHeaderProps {
		eyebrow?: string;
		title: string;
		description?: string;
		actions?: Snippet;
		class?: string;
	}

	let {
		eyebrow,
		title,
		description,
		actions,
		class: className = ''
	}: SectionHeaderProps = $props();
</script>

<div class={`mb-6 gap-3 sm:gap-x-5 flex flex-wrap items-start justify-between ${className}`}>
	<div class="min-w-0 basis-72 grow">
		{#if eyebrow}
			<div class="mb-1.5 text-xs font-medium tracking-wider text-muted-foreground uppercase">
				{eyebrow}
			</div>
		{/if}
		<h1 class="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
		{#if description}
			<p class="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>
		{/if}
	</div>
	{#if actions}
		<div class="gap-2 flex shrink-0 flex-wrap items-center">
			{@render actions()}
		</div>
	{/if}
</div>
