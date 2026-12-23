<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '@selvajs/ui';
	import { Settings } from '@lucide/svelte';
	import type { OrgPermission, PlatformPermission } from '@selvajs/platform';
	import { settingsLinks, isActiveLink } from './nav-items';

	interface Props {
		platformPermissions?: PlatformPermission[];
		orgPermissions?: OrgPermission[];
		mayHoldApiTokens?: boolean;
	}

	let { platformPermissions = [], orgPermissions = [], mayHoldApiTokens = false }: Props = $props();

	let open = $state(false);
	let triggerEl = $state<HTMLButtonElement | null>(null);
	let menuEl = $state<HTMLDivElement | null>(null);

	const items = $derived(
		settingsLinks({
			platformPermissions,
			orgPermissions,
			mayHoldApiTokens,
			tenancy: page.data.tenancy
		})
	);
	const hasAny = $derived(items.length > 0);

	function handleClickOutside(event: MouseEvent) {
		if (!open) return;
		const target = event.target as Node;
		if (triggerEl?.contains(target) || menuEl?.contains(target)) return;
		open = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) open = false;
	}
</script>

<svelte:window onclick={handleClickOutside} onkeydown={handleKeydown} />

{#if hasAny}
	<div class="relative">
		<Button
			bind:ref={triggerEl}
			onclick={() => (open = !open)}
			variant="outline"
			size="icon"
			aria-label="Settings"
			aria-expanded={open}
			aria-haspopup="menu"
		>
			<Settings class="h-[1.2rem] w-[1.2rem]" />
		</Button>

		{#if open}
			<div
				bind:this={menuEl}
				role="menu"
				class="border-border bg-popover text-popover-foreground absolute top-full right-0 z-50 mt-1.5 w-72 overflow-hidden rounded-md border shadow-md"
			>
				<div class="p-1">
					{#each items as item (item.href)}
						{@const Icon = item.icon}
						{@const active = isActiveLink(item, page.url.pathname)}
						<a
							href={item.href}
							role="menuitem"
							onclick={() => (open = false)}
							class={`flex items-center gap-3 rounded-sm p-2 text-sm transition-colors ${
								active ? 'bg-selected text-foreground' : 'text-foreground hover:bg-hover'
							}`}
						>
							<span
								class="border-border bg-card text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md border"
							>
								<Icon class="size-4" />
							</span>
							<div class="min-w-0 flex-1">
								<p class="leading-tight font-medium">{item.label}</p>
								<p class="text-muted-foreground mt-0.5 text-xs leading-snug">
									{item.description}
								</p>
							</div>
						</a>
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
