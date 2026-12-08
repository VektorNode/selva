<script lang="ts">
	import { Button, Card, AlertDialog } from '@selvajs/ui';
	import {
		RefreshCw,
		CircleCheck,
		Info,
		TriangleAlert,
		CircleX,
		ArrowUpCircle,
		ArrowDownCircle
	} from '@lucide/svelte';
	import { deriveOutcome, type OutcomeSeverity } from '#lib/update-outcome.js';

	interface NodeCompatibility {
		compatible: boolean | null;
		required: string | null;
		running: string;
	}

	interface Props {
		currentVersion?: string;
		latestVersion?: string | null;
		updateAvailable?: boolean;
		/** The channel's release is older than the installed one. */
		downgrade?: boolean;
		channel?: 'stable' | 'beta';
		isRunning?: boolean;
		isRestarting?: boolean;
		logs?: string;
		exitCode?: number | null;
		nodeCompatibility?: NodeCompatibility;
		dataCompatibility?: { compatible: boolean | null; installed: number; target: number | null };
		onRun?: () => void;
	}

	let {
		currentVersion,
		latestVersion = null,
		updateAvailable = false,
		downgrade = false,
		channel = 'stable',
		isRunning = false,
		isRestarting = false,
		logs = '',
		exitCode = null,
		nodeCompatibility = { compatible: null, required: null, running: '' },
		dataCompatibility = { compatible: null, installed: 1, target: null },
		onRun
	}: Props = $props();

	// Only a definite `false` blocks. `null` means we couldn't determine the
	// requirement (registry down, no engines field, unparseable range) — never
	// strand an operator behind a check that couldn't run (issue #176).
	const nodeBlocked = $derived(nodeCompatibility.compatible === false);

	// Typed override: the operator retypes the target version to proceed anyway.
	// A mismatched update will NOT self-roll-back — the health probe passes
	// regardless — so this needs more friction than a second click.
	let overrideInput = $state('');
	let overrideArmed = $state(false);
	const overrideSatisfied = $derived(
		overrideArmed && !!latestVersion && overrideInput.trim() === latestVersion
	);
	// No override: the runner refuses the same install before it stops the app.
	const dataBlocked = $derived(dataCompatibility.compatible === false);
	// Only when both versions are known: an unreachable registry reports `latest: null` and must
	// not strand the operator. Read at page load, so a release published since needs a reload.
	const upToDate = $derived(!updateAvailable && !!currentVersion && !!latestVersion);
	const runDisabled = $derived(
		isRunning || upToDate || dataBlocked || (nodeBlocked && !overrideSatisfied)
	);

	const channelLabel = $derived(channel === 'beta' ? 'beta' : 'stable');

	let logEl = $state<HTMLPreElement>();
	let showRunConfirm = $state(false);

	// Only classify once the run has finished (exitCode set). While running we
	// show live progress instead, so a transient mid-run log line can't be
	// misread as a final verdict.
	let outcome = $derived(exitCode === null ? null : deriveOutcome(exitCode, logs));

	const severityStyles: Record<
		OutcomeSeverity,
		{ text: string; border: string; bg: string; icon: typeof CircleCheck }
	> = {
		success: {
			text: 'text-success',
			border: 'border-success/40',
			bg: 'bg-success/10',
			icon: CircleCheck
		},
		info: {
			text: 'text-foreground',
			border: 'border-border',
			bg: 'bg-muted',
			icon: Info
		},
		warning: {
			text: 'text-warning',
			border: 'border-warning/40',
			bg: 'bg-warning/10',
			icon: TriangleAlert
		},
		critical: {
			text: 'text-destructive',
			border: 'border-destructive/40',
			bg: 'bg-destructive/10',
			icon: CircleX
		},
		pending: {
			text: 'text-muted-foreground',
			border: 'border-border',
			bg: 'bg-muted',
			icon: RefreshCw
		}
	};

	$effect(() => {
		// Auto-scroll to bottom whenever logs change
		if (logs && logEl) {
			logEl.scrollTop = logEl.scrollHeight;
		}
	});

	function buttonLabel() {
		if (isRestarting) return 'Restarting & verifying…';
		if (isRunning) return 'Running…';
		if (upToDate) return 'Up to date';
		return 'Run Update';
	}

	function handleRunClick() {
		showRunConfirm = true;
	}

	function confirmRun() {
		showRunConfirm = false;
		onRun?.();
	}
</script>

<Card.Root>
	<Card.Header>
		<div class="flex items-start justify-between gap-3">
			<Card.Title>Application Update</Card.Title>
			{#if currentVersion}
				<span
					class="rounded-full border px-2 py-0.5 font-mono text-xs {updateAvailable
						? 'border-warning/40 bg-warning/10 text-warning'
						: 'border-border bg-muted text-muted-foreground'}"
					title="Currently installed @selvajs/selva version"
				>
					v{currentVersion}
				</span>
			{/if}
		</div>
	</Card.Header>
	<Card.Content class="space-y-4">
		{#if updateAvailable && latestVersion && downgrade}
			<div
				class="border-warning/40 bg-warning/10 text-warning flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
				role="status"
			>
				<ArrowDownCircle class="h-4 w-4 shrink-0" />
				<span>
					The {channelLabel} release is older than this one: updating moves back from
					<span class="font-mono">v{currentVersion}</span> to
					<span class="font-mono">v{latestVersion}</span>.
				</span>
			</div>
		{:else if updateAvailable && latestVersion}
			<div
				class="border-warning/40 bg-warning/10 text-warning flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
				role="status"
			>
				<ArrowUpCircle class="h-4 w-4 shrink-0" />
				<span>
					{channelLabel} release available: <span class="font-mono">v{currentVersion}</span> →
					<span class="font-mono">v{latestVersion}</span>
				</span>
			</div>
		{:else if currentVersion && latestVersion}
			<p class="text-muted-foreground text-sm">
				You're on the latest {channelLabel} release (<span class="font-mono">
					v{currentVersion}
				</span>).
			</p>
		{/if}
		{#if dataBlocked}
			<div
				class="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-3 text-sm"
				role="alert"
			>
				<TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" />
				<div class="space-y-1">
					<p class="font-medium">
						Update blocked: <span class="font-mono">v{latestVersion}</span> cannot read this deployment's
						data
					</p>
					<p class="text-muted-foreground text-xs">
						It reads data format {dataCompatibility.target}; this deployment is on format
						{dataCompatibility.installed}. Installing it would leave stored data, such as Compute
						API keys, unreadable. Switch the release channel back to stay on this version. To go
						back anyway, follow "Going back to an older release" in the admin guide.
					</p>
				</div>
			</div>
		{/if}
		{#if nodeBlocked}
			<div
				class="border-destructive/40 bg-destructive/10 space-y-3 rounded-md border px-3 py-3 text-sm"
				role="alert"
			>
				<div class="text-destructive flex items-start gap-2">
					<TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" />
					<div class="space-y-1">
						<p class="font-medium">Update blocked: this release needs a newer Node</p>
						<p class="text-muted-foreground text-xs">
							<span class="font-mono">v{latestVersion}</span> requires Node
							<span class="font-mono">{nodeCompatibility.required}</span>, but this host runs
							<span class="font-mono">v{nodeCompatibility.running}</span>. The health check would
							still pass, so a failed update would <span class="font-medium">not</span> roll back. Upgrade
							Node on the server first.
						</p>
					</div>
				</div>

				{#if !overrideArmed}
					<button
						type="button"
						class="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2"
						onclick={() => (overrideArmed = true)}
					>
						Override anyway (advanced)
					</button>
				{:else}
					<div class="space-y-2">
						<label class="text-muted-foreground block text-xs" for="node-override">
							Type <span class="text-foreground font-mono">{latestVersion}</span> to confirm you accept
							a deployment that may fail under real traffic:
						</label>
						<input
							id="node-override"
							class="border-input bg-background w-full rounded-md border px-2 py-1 font-mono text-xs"
							bind:value={overrideInput}
							placeholder={latestVersion ?? ''}
							autocomplete="off"
							spellcheck="false"
						/>
					</div>
				{/if}
			</div>
		{/if}
		<Button onclick={handleRunClick} disabled={runDisabled} variant="destructive">
			{buttonLabel()}
		</Button>
		{#if isRestarting && exitCode === null}
			<div
				class="border-border bg-muted text-muted-foreground flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
			>
				<RefreshCw class="h-4 w-4 animate-spin" />
				<span>PM2 is restarting the app…</span>
			</div>
		{/if}
		{#if outcome}
			{@const style = severityStyles[outcome.severity]}
			{@const Icon = style.icon}
			<div
				class="flex items-start gap-3 rounded-md border px-3 py-3 {style.border} {style.bg}"
				role={outcome.severity === 'critical' ? 'alert' : 'status'}
				aria-live={outcome.severity === 'critical' ? 'assertive' : 'polite'}
			>
				<Icon class="mt-0.5 h-5 w-5 shrink-0 {style.text}" />
				<div class="min-w-0 space-y-1">
					<p class="text-sm font-medium {style.text}">{outcome.title}</p>
					{#if outcome.from && outcome.to && outcome.from !== outcome.to}
						<p class="text-muted-foreground font-mono text-xs">
							{outcome.from} → {outcome.to}
						</p>
					{/if}
					{#if outcome.detail}
						<p class="text-muted-foreground text-xs whitespace-pre-line">{outcome.detail}</p>
					{/if}
				</div>
			</div>
		{/if}

		{#if logs}
			<div class="space-y-2">
				<h4 class="text-sm font-medium">Update Logs</h4>
				<pre
					bind:this={logEl}
					class="bg-muted text-foreground max-h-96 overflow-auto rounded-md p-4 font-mono text-xs">{logs}</pre>
			</div>
		{/if}
	</Card.Content>
</Card.Root>

<AlertDialog.Root open={showRunConfirm} onOpenChange={(o) => (showRunConfirm = o)}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{nodeBlocked ? 'Run Update despite the Node mismatch?' : 'Run Update?'}
			</AlertDialog.Title>
			{#if nodeBlocked}
				<AlertDialog.Description class="text-destructive">
					This release requires Node {nodeCompatibility.required} and the host runs v{nodeCompatibility.running}.
					The health check will pass regardless, so this update will not roll itself back if routes
					start failing.
				</AlertDialog.Description>
			{/if}
			<AlertDialog.Description>
				{#if downgrade}
					Moves @selvajs/* back to the older {channelLabel} release
					<span class="font-mono">v{latestVersion}</span> and restarts. The app is unavailable until the
					restart completes.
				{:else}
					Updates @selvajs/* to the latest {channelLabel} release and restarts. The app is unavailable
					until the restart completes.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action onclick={confirmRun} disabled={isRunning}>Continue</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
