<script lang="ts">
	import { areaLabel } from '#lib/settings-area.js';
	import {
		Button,
		Card,
		EmptyState,
		Input,
		toast,
		SectionHeader,
		randomId,
		ConfirmDialog
	} from '@selvajs/ui';
	import {
		Circle,
		Server,
		Plus,
		Trash2,
		Star,
		ChevronDown,
		ChevronUp,
		RefreshCw,
		Eraser,
		Power,
		Play
	} from '@lucide/svelte';
	import type { PlatformComputeServer } from '@selvajs/platform/computeServer';
	import type { TenancyMode } from '@selvajs/platform';
	import { useServerHealth } from '#lib/composables/useServerHealth.svelte.js';
	import { refreshAll } from '$app/navigation';
	import { SvelteSet } from 'svelte/reactivity';
	import { untrack, onDestroy } from 'svelte';

	const API_KEY_CLEAR = '__clear__';

	interface ServerEntry extends Omit<PlatformComputeServer, 'apiKey' | 'scope'> {
		apiKey: string;
		hasApiKey: boolean;
	}

	interface OrgRow {
		id: string;
		name: string;
		slug: string;
	}

	interface CacheCounters {
		hits: number;
		misses: number;
		evictions: number;
		entries: number;
		bytes: number;
		budgetBytes: number;
	}

	interface PageData {
		servers: (Omit<PlatformComputeServer, 'apiKey'> & { hasApiKey: boolean })[];
		defaultServerId: string;
		orgs: OrgRow[];
		tenancy: TenancyMode;
		caches: {
			solve: CacheCounters & { warmClients: number; budgetTotalBytes: number };
			definition: CacheCounters;
		};
	}
	interface Props {
		data: PageData;
	}
	let { data }: Props = $props();

	function formatCacheBytes(bytes: number): string {
		if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
		if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
		if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
		return `${bytes} B`;
	}

	/**
	 * Hit rate as a percentage, or null before any solve has consulted the cache.
	 * Reported as null rather than 0% because "no data yet" and "nothing is
	 * hitting" are different answers to the question an operator is asking.
	 */
	function hitRate(c: { hits: number; misses: number }): number | null {
		const total = c.hits + c.misses;
		return total === 0 ? null : Math.round((c.hits / total) * 100);
	}

	// Humanize an idle span (seconds since the last child request) into a compact
	// "just now / 5m / 1h 3m" label. null → '-' (unreachable or not reported).
	function formatIdle(seconds: number | null): string {
		if (seconds === null) return '-';
		if (seconds < 5) return 'just now';
		if (seconds < 60) return `${Math.round(seconds)}s`;
		const m = Math.floor(seconds / 60);
		if (m < 60) return `${m}m`;
		const h = Math.floor(m / 60);
		return `${h}h ${m % 60}m`;
	}

	// Rhino.Compute's default idle span: children still running after this long with no request should
	// have shut down.
	const DEFAULT_IDLE_SPAN_SECONDS = 3600;

	function formatTime(at: string | number): string {
		return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	}

	const statusConfig = {
		idle: { label: 'Not checked', color: 'text-muted-foreground' },
		ok: { label: 'Online', color: 'text-green-600 dark:text-green-400' },
		// Up, no child running: not billing.
		asleep: { label: 'Online · asleep', color: 'text-muted-foreground' },
		warning: { label: 'Warning', color: 'text-yellow-600 dark:text-yellow-400' },
		error: { label: 'Offline', color: 'text-red-600 dark:text-red-400' },
		checking: { label: 'Checking…', color: 'text-blue-600 dark:text-blue-400' },
		// Reachable but plugins still loading — a booting server, not a fault.
		loading: { label: 'Loading plugins…', color: 'text-blue-600 dark:text-blue-400' }
	};

	let servers = $state<ServerEntry[]>([]);
	let defaultServerId = $state('');
	let saving = $state(false);
	const dirtyIds = new SvelteSet<string>();
	// Servers the operator deleted. They stay in `servers` (struck through, with
	// Undo) until a save flushes them, so deletion follows the same stage-then-save
	// model as every other edit on this page.
	const removedIds = new SvelteSet<string>();
	let expandedPlugins = $state<Record<string, boolean>>({});
	let expandedSharing = $state<Record<string, boolean>>({});

	function toEntry(s: PageData['servers'][number]): ServerEntry {
		return {
			id: s.id,
			label: s.label,
			serverUrl: s.serverUrl,
			sharedWith: s.sharedWith === 'all' ? 'all' : [...s.sharedWith],
			apiKey: '',
			hasApiKey: s.hasApiKey
		};
	}

	function markDirty(id: string) {
		dirtyIds.add(id);
	}

	// The whole page is one unit of work: the API replaces the entire platform
	// server list in a single PUT, so a per-card save would flush every other
	// card's edits along with it.
	const pendingCount = $derived(dirtyIds.size + removedIds.size);
	const defaultChanged = $derived(
		defaultServerId !== data.defaultServerId && servers.some((s) => !removedIds.has(s.id))
	);
	const hasChanges = $derived(pendingCount > 0 || defaultChanged);

	function forgetHealth(id: string) {
		healthMap[id]?.stop();
		const { [id]: _, ...rest } = healthMap;
		healthMap = rest;
	}

	function discardChanges(id: string) {
		dirtyIds.delete(id);
		removedIds.delete(id);
		const original = data.servers.find((s) => s.id === id);
		if (!original) {
			// Newly-added server that was never saved — drop it.
			forgetHealth(id);
			servers = servers.filter((s) => s.id !== id);
			return;
		}
		const idx = servers.findIndex((s) => s.id === id);
		if (idx >= 0) servers[idx] = toEntry(original);
	}

	function discardAll() {
		for (const id of [...dirtyIds, ...removedIds]) {
			if (!data.servers.some((s) => s.id === id)) forgetHealth(id);
		}
		dirtyIds.clear();
		removedIds.clear();
		servers = data.servers.map(toEntry);
		defaultServerId = data.defaultServerId;
	}

	// Per-server health — keyed by server id. On their own they only read passively (see below); the
	// operator's Check also reads versions and plugins.
	let healthMap = $state<Record<string, ReturnType<typeof useServerHealth>>>({});

	function ensureHealth(id: string) {
		if (!healthMap[id]) {
			healthMap[id] = useServerHealth(() => id);
		}
		return healthMap[id];
	}

	$effect(() => {
		if (dirtyIds.size === 0 && removedIds.size === 0) {
			servers = data.servers.map(toEntry);
			defaultServerId = data.defaultServerId;
		}
	});

	$effect(() => {
		// Pre-create an (idle) health entry per known server so each card has a
		// Check button to drive. No probe runs here — servers stay untouched until
		// the operator explicitly checks them. `ensureHealth` writes healthMap, so
		// it must be untracked — otherwise this effect re-runs and (via its old
		// cleanup) tore down the entries it just made, leaving Check a no-op.
		const ids = data.servers.map((s) => s.id);
		untrack(() => {
			for (const id of ids) ensureHealth(id);
		});
	});

	// Passive reads never start a child or reset the idle clock, so watching a server doesn't keep it
	// billing. Only while the page is visible: a background tab has no one to show it to.
	const HEALTH_REFRESH_MS = 30_000;
	$effect(() => {
		const ids = data.servers.map((s) => s.id);
		const refreshHealth = () => {
			if (document.visibilityState !== 'visible') return;
			untrack(() => {
				for (const id of ids) void healthMap[id]?.refresh();
			});
		};
		refreshHealth();
		const timer = setInterval(refreshHealth, HEALTH_REFRESH_MS);
		document.addEventListener('visibilitychange', refreshHealth);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', refreshHealth);
		};
	});

	// Teardown only on real unmount — never coupled to data/healthMap changes.
	onDestroy(() => {
		for (const h of Object.values(healthMap)) h.stop();
	});

	function addServer() {
		const id = randomId();
		if (servers.length === 0) defaultServerId = id;
		servers = [
			...servers,
			{
				id,
				label: 'new-server',
				serverUrl: 'http://localhost:5000',
				sharedWith: 'all',
				apiKey: '',
				hasApiKey: false
			}
		];
		ensureHealth(id);
		markDirty(id);
	}

	function removeServer(server: ServerEntry) {
		if (!data.servers.some((s) => s.id === server.id)) {
			// Never saved — nothing to stage, just drop it.
			dirtyIds.delete(server.id);
			forgetHealth(server.id);
			servers = servers.filter((s) => s.id !== server.id);
		} else {
			removedIds.add(server.id);
			dirtyIds.delete(server.id);
		}
		showRemoveConfirm = false;
	}

	function undoRemove(id: string) {
		removedIds.delete(id);
	}

	function setSharedWithAll(server: ServerEntry, all: boolean) {
		server.sharedWith = all ? 'all' : [];
		markDirty(server.id);
	}

	function toggleOrg(server: ServerEntry, orgId: string) {
		if (server.sharedWith === 'all') return; // ignored when in 'all' mode
		server.sharedWith = server.sharedWith.includes(orgId)
			? server.sharedWith.filter((id) => id !== orgId)
			: [...server.sharedWith, orgId];
		markDirty(server.id);
	}

	async function save() {
		saving = true;
		try {
			const kept = servers.filter((s) => !removedIds.has(s.id));
			const payload = {
				defaultServerId: kept.some((s) => s.id === defaultServerId)
					? defaultServerId
					: (kept[0]?.id ?? ''),
				servers: kept.map(({ apiKey, hasApiKey: _, ...s }) => ({
					...s,
					...(apiKey === API_KEY_CLEAR ? { apiKey: null } : apiKey ? { apiKey } : {})
				}))
			};
			const res = await fetch('/api/admin/compute', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			if (res.ok) {
				toast.success(
					removedIds.size > 0
						? `Saved, ${removedIds.size} server${removedIds.size === 1 ? '' : 's'} removed`
						: 'Compute config saved'
				);
				for (const id of removedIds) forgetHealth(id);
				await refreshAll();
				dirtyIds.clear();
				removedIds.clear();
				// The URL or key may have changed: start each server's health over.
				for (const h of Object.values(healthMap)) h.stop();
				healthMap = {};
				for (const s of servers) void ensureHealth(s.id).refresh();
			} else {
				const err = await res.json().catch(() => ({ error: 'Unknown error' }));
				toast.error(err.message || err.error || `Failed to save (${res.status})`);
			}
		} catch {
			toast.error('Failed to save compute config');
		} finally {
			saving = false;
		}
	}

	type ServerAction = 'purge' | 'shutdown' | 'launch';

	// Per-server in-flight action so each card disables only its own buttons while a fleet action runs.
	let busyAction = $state<Record<string, ServerAction | null>>({});
	let confirmingShutdown = $state<ServerEntry | null>(null);
	let confirmingPurge = $state<ServerEntry | null>(null);
	let showShutdownConfirm = $state(false);
	let showPurgeConfirm = $state(false);
	let confirmingRemove = $state<ServerEntry | null>(null);
	let showRemoveConfirm = $state(false);

	async function runAction(server: ServerEntry, action: ServerAction) {
		busyAction[server.id] = action;
		try {
			const res = await fetch('/api/admin/compute/actions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ serverId: server.id, action })
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				toast.error(data.message || data.error || `Action failed (${res.status})`);
				// Children slower to start than the request may still come up.
				if (action === 'launch') healthMap[server.id]?.check();
				return;
			}
			if (action === 'purge') {
				// purgeAllChildren is best-effort across a round-robin pool — say so
				// honestly unless the server reported a single child (exact).
				const { totalPurged = 0, children = 0, confident } = data;
				toast.success(
					confident
						? `Purged ${totalPurged} cached solve${totalPurged === 1 ? '' : 's'}`
						: `Purged ~${totalPurged} across ${children} children (best-effort)`
				);
				showPurgeConfirm = false;
			} else if (action === 'launch') {
				const { spawned = [], active = 0 } = data;
				toast.success(
					`Started ${spawned.length} child${spawned.length === 1 ? '' : 'ren'} (${active} running)`
				);
				// Reads versions and plugins once the children have loaded them.
				healthMap[server.id]?.check();
			} else {
				const { shutdown = 0, active = 0 } = data;
				toast.success(
					`Shut down ${shutdown} child${shutdown === 1 ? '' : 'ren'} (${active} still active)`
				);
				showShutdownConfirm = false;
				// Passive, so it can't start the children it just stopped.
				void healthMap[server.id]?.refresh();
			}
		} catch {
			toast.error(action === 'launch' ? 'Failed to start children' : `Failed to ${action} server`);
		} finally {
			busyAction[server.id] = null;
		}
	}

	type LocalCacheAction = 'clear-solve-cache' | 'clear-definition-cache';

	let busyLocalCache = $state<LocalCacheAction | null>(null);
	let confirmingLocalCache = $state<{ action: LocalCacheAction; label: string } | null>(null);
	let showLocalCacheConfirm = $state(false);

	async function clearLocalCache(action: LocalCacheAction, label: string) {
		busyLocalCache = action;
		try {
			const res = await fetch('/api/admin/compute/actions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action })
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				toast.error(data.message || data.error || `Clear failed (${res.status})`);
				return;
			}
			const { entries = 0, bytes = 0 } = data;
			toast.success(
				`Cleared ${label}: ${entries.toLocaleString()} ${entries === 1 ? 'entry' : 'entries'}, ${formatCacheBytes(bytes)}`
			);
			showLocalCacheConfirm = false;
			// Counters just changed — reload so the panel doesn't show stale entries.
			await refreshAll();
		} catch {
			toast.error(`Failed to clear ${label}`);
		} finally {
			busyLocalCache = null;
		}
	}
</script>

<svelte:head>
	<title>{areaLabel('admin')} · Compute</title>
</svelte:head>

{#snippet cachePanel(
	label: string,
	holds: string,
	envVar: string,
	c: CacheCounters,
	note: string | null,
	clearAction: LocalCacheAction
)}
	{@const rate = hitRate(c)}
	{@const full = c.budgetBytes > 0 ? Math.min(100, Math.round((c.bytes / c.budgetBytes) * 100)) : 0}
	<div class="space-y-2 rounded-lg border p-4">
		<div class="flex items-baseline justify-between gap-3">
			<div>
				<p class="text-sm font-medium">{label}</p>
				<p class="text-muted-foreground text-xs">{holds}</p>
			</div>
			<div class="text-right">
				<p class="text-2xl font-semibold tabular-nums">
					{rate === null ? '—' : `${rate}%`}
				</p>
				<p class="text-muted-foreground text-xs">hit rate</p>
			</div>
		</div>

		<dl class="text-muted-foreground grid grid-cols-3 gap-2 text-xs">
			<div>
				<dt>Hits</dt>
				<dd class="text-foreground font-mono tabular-nums">{c.hits.toLocaleString()}</dd>
			</div>
			<div>
				<dt>Misses</dt>
				<dd class="text-foreground font-mono tabular-nums">{c.misses.toLocaleString()}</dd>
			</div>
			<div>
				<dt>Evictions</dt>
				<dd class="text-foreground font-mono tabular-nums">{c.evictions.toLocaleString()}</dd>
			</div>
		</dl>

		<div
			class="text-muted-foreground flex items-center justify-between gap-3 border-t pt-2 text-xs"
		>
			<span>
				{c.entries.toLocaleString()}
				{c.entries === 1 ? 'entry' : 'entries'} · {formatCacheBytes(c.bytes)} of {formatCacheBytes(
					c.budgetBytes
				)}
			</span>
			<code class="font-mono text-[10px]">{envVar}</code>
		</div>

		<div class="space-y-1">
			<div class="text-muted-foreground flex justify-between text-xs">
				<span>{full}% full</span>
				{#if full >= 90}
					<span class="text-destructive">
						Nearly full: oldest entries get evicted, raise {envVar}
					</span>
				{/if}
			</div>
			<div
				class="bg-muted h-2 overflow-hidden rounded-full"
				role="progressbar"
				aria-label="{label} fill"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={full}
			>
				<div
					class="h-full rounded-full {full >= 90
						? 'bg-destructive'
						: full >= 70
							? 'bg-warning'
							: 'bg-primary'}"
					style="width: {full}%"
				></div>
			</div>
		</div>

		{#if note}
			<p class="text-muted-foreground text-xs">{note}</p>
		{/if}

		<div class="flex justify-end">
			<Button
				variant="outline"
				size="sm"
				disabled={busyLocalCache !== null || c.entries === 0}
				onclick={() => {
					confirmingLocalCache = { action: clearAction, label: label.toLowerCase() };
					showLocalCacheConfirm = true;
				}}
			>
				<Eraser class="mr-1 h-3.5 w-3.5" />
				{busyLocalCache === clearAction ? 'Clearing…' : 'Clear'}
			</Button>
		</div>
	</div>
{/snippet}

{#snippet sharingControl(server: ServerEntry)}
	{@const isAll = server.sharedWith === 'all'}
	{@const orgIds = isAll ? new Set<string>() : new Set(server.sharedWith)}
	{@const isDefault = server.id === defaultServerId}
	<div class="space-y-2">
		<div class="flex items-center gap-3">
			<p class="text-muted-foreground text-xs">Available to</p>
			<div class="bg-muted inline-flex rounded-md p-0.5">
				<button
					class="rounded-sm px-2 py-0.5 text-xs {isAll
						? 'bg-background shadow-sm'
						: 'text-muted-foreground hover:text-foreground'}"
					onclick={() => setSharedWithAll(server, true)}
				>
					All orgs
				</button>
				<button
					class="rounded-sm px-2 py-0.5 text-xs {!isAll
						? 'bg-background shadow-sm'
						: 'text-muted-foreground hover:text-foreground'}"
					onclick={() => setSharedWithAll(server, false)}
				>
					Specific orgs
				</button>
			</div>
			{#if !isAll && data.orgs.length > 0}
				<button
					class="text-muted-foreground hover:text-foreground ml-auto flex items-center gap-1 text-xs"
					onclick={() => (expandedSharing[server.id] = !expandedSharing[server.id])}
				>
					{orgIds.size}/{data.orgs.length} selected
					{#if expandedSharing[server.id]}
						<ChevronUp class="h-3 w-3" />
					{:else}
						<ChevronDown class="h-3 w-3" />
					{/if}
				</button>
			{/if}
		</div>
		{#if !isAll && expandedSharing[server.id]}
			{#if data.orgs.length === 0}
				<p class="text-muted-foreground text-xs">No organizations exist yet.</p>
			{:else}
				<div class="grid gap-1 sm:grid-cols-2">
					{#each data.orgs as org (org.id)}
						<label class="hover:bg-hover flex items-center gap-2 rounded-sm px-2 py-1 text-xs">
							<input
								type="checkbox"
								checked={orgIds.has(org.id)}
								onchange={() => toggleOrg(server, org.id)}
								class="h-3.5 w-3.5"
							/>
							<span class="truncate">{org.name}</span>
							<span class="text-muted-foreground ml-auto font-mono text-[10px]">{org.slug}</span>
						</label>
					{/each}
				</div>
			{/if}
		{/if}
		{#if !isAll && isDefault}
			<p class="text-muted-foreground text-xs">
				The default server is available to every org regardless of this list.
			</p>
		{:else if !isAll && orgIds.size === 0}
			<p class="text-muted-foreground text-xs">No orgs selected: no org can use this server.</p>
		{/if}
	</div>
{/snippet}

{#snippet serverCard(server: ServerEntry)}
	{@const health = healthMap[server.id]?.state}
	{@const sc = statusConfig[health?.state ?? 'idle']}
	{@const isChecking = health?.state === 'checking' || health?.state === 'loading'}
	{@const pluginEntries = Object.entries(health?.plugins ?? {})}
	{@const idleTooLong =
		(health?.activeChildren ?? 0) > 0 &&
		(health?.idleSpanSeconds ?? 0) >= DEFAULT_IDLE_SPAN_SECONDS}
	{@const isRemoved = removedIds.has(server.id)}
	{@const isDirty = dirtyIds.has(server.id) && !isRemoved}
	<div
		class="space-y-3 rounded-lg border p-4 transition-colors {isRemoved
			? 'border-destructive/40 bg-destructive/5'
			: isDirty
				? 'border-amber-400/60 bg-amber-50/30 dark:border-amber-500/40 dark:bg-amber-950/10'
				: 'bg-muted'}"
	>
		{#if isRemoved}
			<div class="flex items-center justify-between gap-3">
				<p class="text-destructive text-xs font-medium">
					<span class="line-through">{server.label}</span> will be removed when you save
				</p>
				<Button
					variant="ghost"
					size="sm"
					onclick={() => undoRemove(server.id)}
					disabled={saving}
					class="h-7"
				>
					Undo
				</Button>
			</div>
		{/if}
		<div
			class="flex flex-wrap items-center justify-between gap-2 {isRemoved
				? 'pointer-events-none opacity-50'
				: ''}"
		>
			<div class="flex items-center gap-2">
				<Input
					placeholder="label"
					value={server.label}
					oninput={(e) => {
						const input = e.target as HTMLInputElement;
						server.label = input.value.toLowerCase().replace(/[^a-z0-9_-]/g, '');
						input.value = server.label;
						markDirty(server.id);
					}}
					class="h-7 w-32 font-mono text-xs"
				/>
				{#if server.id === defaultServerId}
					<span
						class="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400"
					>
						<Star class="h-3 w-3" /> default
					</span>
				{:else}
					<button
						class="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline"
						onclick={() => {
							defaultServerId = server.id;
							markDirty(server.id);
						}}
					>
						set as default
					</button>
				{/if}
			</div>
			<div class="flex flex-wrap items-center gap-3">
				<div
					class="flex items-center gap-1.5"
					title={health?.failureSummary ??
						(health?.updatedAt ? `Updated ${formatTime(health.updatedAt)}` : undefined)}
				>
					<Circle class="h-2.5 w-2.5 shrink-0 fill-current {sc.color}" />
					<span class="text-xs font-medium {sc.color}">{sc.label}</span>
				</div>
				<Button
					variant="outline"
					size="sm"
					onclick={() => healthMap[server.id]?.check()}
					disabled={isChecking}
					class="h-7"
					title="Read this server's state, plus versions and plugins while children run. Never starts children."
				>
					<RefreshCw class="mr-1.5 h-3.5 w-3.5 {isChecking ? 'animate-spin' : ''}" />
					{isChecking ? 'Checking…' : 'Check'}
				</Button>
				{#if health?.reachable}
					{@const busy = busyAction[server.id]}
					{#if health.asleep}
						<Button
							variant="outline"
							size="sm"
							onclick={() => runAction(server, 'launch')}
							disabled={busy !== null && busy !== undefined}
							class="h-7"
							title="Start the server's children. They bill until they idle out."
						>
							<Play class="mr-1.5 h-3.5 w-3.5" />
							{busy === 'launch' ? 'Starting…' : 'Start children'}
						</Button>
					{/if}
					<Button
						variant="outline"
						size="sm"
						onclick={() => {
							confirmingPurge = server;
							showPurgeConfirm = true;
						}}
						disabled={busy !== null && busy !== undefined}
						class="h-7"
						title="Clear cached solve results on this server's children (best-effort)"
					>
						<Eraser class="mr-1.5 h-3.5 w-3.5" />
						{busy === 'purge' ? 'Purging…' : 'Purge cache'}
					</Button>
					{#if !health.asleep}
						<Button
							variant="outline"
							size="sm"
							onclick={() => {
								confirmingShutdown = server;
								showShutdownConfirm = true;
							}}
							disabled={busy !== null && busy !== undefined}
							class="text-destructive hover:text-destructive h-7"
							title="Shut down all child processes (they respawn on the next request)"
						>
							<Power class="mr-1.5 h-3.5 w-3.5" />
							{busy === 'shutdown' ? 'Shutting down…' : 'Shutdown children'}
						</Button>
					{/if}
				{/if}
				{#if isDirty}
					<Button
						variant="ghost"
						size="sm"
						onclick={() => discardChanges(server.id)}
						disabled={saving}
						class="text-muted-foreground hover:text-foreground h-7"
						title="Revert this server to its saved values"
					>
						Discard
					</Button>
				{/if}
				<Button
					variant="ghost"
					size="sm"
					onclick={() => {
						confirmingRemove = server;
						showRemoveConfirm = true;
					}}
					disabled={server.id === defaultServerId}
					title={server.id === defaultServerId
						? 'Set another server as default before deleting'
						: undefined}
					class="text-destructive hover:text-destructive h-7 w-7 p-0"
				>
					<Trash2 class="h-3.5 w-3.5" />
				</Button>
			</div>
		</div>

		{#if health?.failureSummary && !health.reachable && !isRemoved}
			<p class="text-muted-foreground text-xs">{health.failureSummary}</p>
		{/if}

		{#if health?.reachable && !isRemoved}
			<div class="grid grid-cols-3 gap-2">
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Rhino</p>
					<p class="mt-0.5 text-xs font-medium">{health.rhinoVersion ?? '-'}</p>
				</div>
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Compute</p>
					<p class="mt-0.5 text-xs font-medium">{health.computeVersion ?? '-'}</p>
				</div>
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Selva Plugin</p>
					<p class="mt-0.5 text-xs font-medium">
						{#if health.selvaInstalled}
							{health.selvaVersion}
						{:else if health.state === 'loading'}
							<span class="text-muted-foreground">Loading…</span>
						{:else if !health.inventoryReadAt}
							<span class="text-muted-foreground">Not read yet</span>
						{:else}
							<span class="text-red-600 dark:text-red-400">Not installed</span>
						{/if}
					</p>
				</div>
			</div>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Children</p>
					<p class="mt-0.5 text-xs font-medium">
						{#if health.activeChildren === null}
							-
						{:else if health.activeChildren === 0}
							0 · not billing
						{:else}
							{health.activeChildren} running
						{/if}
					</p>
				</div>
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Idle for</p>
					<p class="mt-0.5 text-xs font-medium {idleTooLong ? 'text-warning' : ''}">
						{formatIdle(health.idleSpanSeconds)}
					</p>
				</div>
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Solve timeout</p>
					<p class="mt-0.5 text-xs font-medium">
						{health.limits ? `${health.limits.timeoutSeconds} s` : '100 s (assumed)'}
					</p>
				</div>
				<div class="bg-muted rounded-md px-3 py-2">
					<p class="text-muted-foreground text-xs">Max request</p>
					<p class="mt-0.5 text-xs font-medium">
						{health.limits
							? `${Math.round(health.limits.maxRequestBytes / (1024 * 1024))} MB`
							: 'Not reported'}
					</p>
				</div>
			</div>
			{#if idleTooLong}
				<p class="text-warning text-xs">
					{health.activeChildren} child{health.activeChildren === 1 ? '' : 'ren'} still running after
					{formatIdle(health.idleSpanSeconds)} without a request. With Rhino.Compute's default idle span
					of 1 h they should have shut down. On the server, look for a solve that never finished, or for
					something calling Rhino.Compute directly.
				</p>
			{/if}
			{#if health.inventoryReadAt && !health.inventoryCurrent}
				<p class="text-muted-foreground text-xs">
					Versions and plugins as of {formatTime(health.inventoryReadAt)}. Check while children run
					to read them again.
				</p>
			{:else if !health.inventoryReadAt && health.asleep}
				<p class="text-muted-foreground text-xs">
					Versions and plugins come from a running child. Start children to read them.
				</p>
			{/if}
			{#if !health.limits}
				<p class="text-muted-foreground text-xs">
					This server doesn't report its limits, so Selva assumes Rhino.Compute's defaults and
					re-uploads the definition on every solve. The VektorNode build of Rhino.Compute reports
					them.
				</p>
			{/if}
		{/if}

		<div class="grid gap-2 lg:grid-cols-2 {isRemoved ? 'pointer-events-none opacity-50' : ''}">
			<div class="space-y-1">
				<p class="text-muted-foreground text-xs">Server URL</p>
				<Input
					placeholder="http://localhost:5000"
					bind:value={server.serverUrl}
					oninput={() => markDirty(server.id)}
					class="font-mono text-xs"
				/>
			</div>
			<div class="space-y-1">
				<p class="text-muted-foreground text-xs">API Key (optional)</p>
				<div class="flex gap-1.5">
					<Input
						type="password"
						placeholder={server.hasApiKey && server.apiKey !== API_KEY_CLEAR && !server.apiKey
							? 'Key set - enter new value to replace'
							: server.apiKey === API_KEY_CLEAR
								? 'Key will be cleared on save'
								: ''}
						value={server.apiKey === API_KEY_CLEAR ? '' : server.apiKey}
						disabled={server.apiKey === API_KEY_CLEAR}
						oninput={(e) => {
							server.apiKey = (e.target as HTMLInputElement).value;
							markDirty(server.id);
						}}
						class="font-mono text-xs"
					/>
					{#if server.hasApiKey && server.apiKey !== API_KEY_CLEAR && !server.apiKey}
						<button
							class="text-muted-foreground hover:text-destructive shrink-0 text-xs underline-offset-2 hover:underline"
							onclick={() => {
								server.apiKey = API_KEY_CLEAR;
								markDirty(server.id);
							}}
						>
							Clear
						</button>
					{:else if server.apiKey === API_KEY_CLEAR}
						<button
							class="text-muted-foreground hover:text-foreground shrink-0 text-xs underline-offset-2 hover:underline"
							onclick={() => (server.apiKey = '')}
						>
							Undo
						</button>
					{/if}
				</div>
			</div>
		</div>

		{#if data.tenancy !== 'single' && !isRemoved}
			{@render sharingControl(server)}
		{/if}

		{#if health?.reachable && pluginEntries.length > 0 && !isRemoved}
			<div>
				<button
					class="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs"
					onclick={() => (expandedPlugins[server.id] = !expandedPlugins[server.id])}
				>
					{#if expandedPlugins[server.id]}
						<ChevronUp class="h-3 w-3" />
					{:else}
						<ChevronDown class="h-3 w-3" />
					{/if}
					{pluginEntries.length} Grasshopper plugin{pluginEntries.length === 1 ? '' : 's'}
				</button>
				{#if expandedPlugins[server.id]}
					<div class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
						{#each pluginEntries as [name, version] (name)}
							<div class="bg-muted flex items-center justify-between rounded-md px-3 py-1.5">
								<span class="text-xs font-medium">{name}</span>
								<span class="text-muted-foreground text-xs">{version}</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

<div class="space-y-6">
	<SectionHeader
		eyebrow={areaLabel('admin')}
		title="Compute"
		description={data.tenancy === 'single'
			? undefined
			: 'Share a server with specific orgs to offer it to them. With SELVA_FLAG_ALLOW_ORG_COMPUTE_OVERRIDE on, orgs can also add their own servers.'}
	/>

	<Card.Root>
		<Card.Content class="space-y-3 pt-6">
			{#if servers.length === 0}
				<EmptyState icon={Server} title="No servers configured">
					{#snippet actions()}
						<Button variant="outline" size="sm" onclick={addServer}>
							<Plus class="mr-1.5 h-3.5 w-3.5" />
							Add server
						</Button>
					{/snippet}
				</EmptyState>
			{:else}
				{#each servers as server (server.id)}
					{@render serverCard(server)}
				{/each}
				<button
					type="button"
					onclick={addServer}
					class="border-border-strong text-muted-foreground hover:border-input hover:text-foreground hover:bg-hover flex w-full items-center justify-center gap-2 rounded-lg border border-dashed py-4 text-sm font-medium transition-colors"
				>
					<Plus class="h-4 w-4" />
					Add another server
				</button>
			{/if}
		</Card.Content>
	</Card.Root>

	{#if hasChanges}
		<div
			class="bg-background/95 sticky bottom-4 z-10 flex items-center justify-between gap-4 rounded-lg border border-amber-400/60 p-3 shadow-lg backdrop-blur dark:border-amber-500/40"
		>
			<p class="text-sm font-medium">
				{pendingCount === 0
					? 'Default server changed'
					: `${pendingCount} unsaved change${pendingCount === 1 ? '' : 's'}`}
				{#if removedIds.size > 0}
					<span class="text-muted-foreground font-normal">
						· {removedIds.size} pending removal
					</span>
				{/if}
			</p>
			<div class="flex items-center gap-2">
				<Button variant="ghost" size="sm" onclick={discardAll} disabled={saving}>
					Discard all
				</Button>
				<Button size="sm" onclick={save} disabled={saving}>
					{saving ? 'Saving…' : 'Save changes'}
				</Button>
			</div>
		</div>
	{/if}

	<SectionHeader
		title="Caching"
		description="Counters are for this Selva instance and reset when it restarts. Behind a load balancer each instance keeps its own, so Clear empties only this one."
	/>

	<Card.Root>
		<Card.Content class="@container pt-6">
			<div class="grid gap-3 @xl:grid-cols-2">
				{@render cachePanel(
					'Solve cache',
					'Results, so identical inputs skip Rhino entirely',
					'COMPUTE_SOLVE_CACHE_MB',
					data.caches.solve,
					`Budget is per compute server: ${data.caches.solve.warmClients} warm, so up to ${formatCacheBytes(data.caches.solve.budgetTotalBytes)} total right now.`,
					'clear-solve-cache'
				)}
				{@render cachePanel(
					'Definition cache',
					'.gh bytes, so a solve skips the storage read',
					'COMPUTE_DEFINITION_CACHE_MB',
					data.caches.definition,
					null,
					'clear-definition-cache'
				)}
			</div>
		</Card.Content>
	</Card.Root>
</div>

<ConfirmDialog
	bind:open={showShutdownConfirm}
	title="Shutdown children?"
	description={confirmingShutdown
		? `Shut down all child processes on "${confirmingShutdown.label}"? Running solves are interrupted. Children respawn on the next request.`
		: undefined}
	confirmLabel="Shutdown"
	pendingLabel="Shutting down…"
	variant="destructive"
	onConfirm={async () => {
		if (confirmingShutdown) await runAction(confirmingShutdown, 'shutdown');
	}}
/>

<ConfirmDialog
	bind:open={showPurgeConfirm}
	title="Purge cache?"
	description={confirmingPurge
		? `Clear cached solve results on "${confirmingPurge.label}"? Best-effort across its children.`
		: undefined}
	confirmLabel="Purge"
	pendingLabel="Purging…"
	onConfirm={async () => {
		if (confirmingPurge) await runAction(confirmingPurge, 'purge');
	}}
/>

<ConfirmDialog
	bind:open={showLocalCacheConfirm}
	title="Clear this cache?"
	description={confirmingLocalCache?.action === 'clear-solve-cache'
		? 'The next solve of each definition runs on Rhino.Compute again.'
		: 'The next solve of each definition re-reads it from storage.'}
	confirmLabel="Clear"
	pendingLabel="Clearing…"
	onConfirm={async () => {
		if (confirmingLocalCache)
			await clearLocalCache(confirmingLocalCache.action, confirmingLocalCache.label);
	}}
/>

<ConfirmDialog
	bind:open={showRemoveConfirm}
	title="Remove this server?"
	description={confirmingRemove
		? `Remove "${confirmingRemove.label}"? Nothing changes until you save.`
		: undefined}
	confirmLabel="Remove"
	variant="destructive"
	onConfirm={() => {
		if (confirmingRemove) removeServer(confirmingRemove);
	}}
/>
