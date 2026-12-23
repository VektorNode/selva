<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import { Card, SectionHeader } from '@selvajs/ui';
	import { ShieldCheck } from '@lucide/svelte';
</script>

<svelte:head>
	<title>{areaLabel('team')} · Activity</title>
</svelte:head>

<div class="space-y-6">
	<SectionHeader eyebrow={areaLabel('team')} title="Activity" />

	<Card.Root>
		<Card.Content class="pt-6">
			<div class="bg-muted flex items-start gap-4 rounded-lg border p-5">
				<div class="bg-selected text-foreground rounded-md p-2.5">
					<ShieldCheck class="h-4 w-4" />
				</div>
				<div class="min-w-0 flex-1">
					<p class="text-sm font-medium">Not available yet</p>
				</div>
			</div>
		</Card.Content>
	</Card.Root>
</div>
