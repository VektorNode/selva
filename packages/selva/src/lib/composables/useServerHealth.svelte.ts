import { browser } from '$app/env';

export interface ServerHealthState {
	state: 'idle' | 'checking' | 'loading' | 'ok' | 'asleep' | 'warning' | 'error';
	reachable: boolean;
	// A Check retries until this: the server is asleep, or its plugin inventory is read for the
	// deployment running now, so `selvaInstalled` is authoritative.
	ready: boolean;
	rhinoVersion: string | null;
	computeVersion: string | null;
	selvaInstalled: boolean;
	selvaVersion: string | null;
	plugins: Record<string, string>;
	/** When the versions and plugins shown were read; null when never. */
	inventoryReadAt: string | null;
	/** False when they may predate the deployment running now. */
	inventoryCurrent: boolean;
	activeChildren: number | null;
	/** No child runs, so the server isn't billing. */
	asleep: boolean;
	idleSpanSeconds: number | null;
	/** What the server reports from `/limits`; `null` when it can't. */
	limits: { timeoutSeconds: number; maxRequestBytes: number } | null;
	/**
	 * Why the last probe failed, when the server classified it. Null while
	 * reachable. Shown to the operator instead of a bare "error" pill.
	 */
	failureSummary: string | null;
	/** When this state was read. */
	updatedAt: number | null;
}

// A Check retries a booting server for up to this long, so an operator who starts children sees
// them come up without re-clicking.
const RETRY_WINDOW_MS = 60000;
const RETRY_INTERVAL_MS = 5000;

export function useServerHealth(serverId: () => string) {
	let state = $state<ServerHealthState>({
		state: 'idle',
		reachable: false,
		ready: false,
		rhinoVersion: null,
		computeVersion: null,
		selvaInstalled: false,
		selvaVersion: null,
		plugins: {},
		inventoryReadAt: null,
		inventoryCurrent: false,
		activeChildren: null,
		asleep: false,
		idleSpanSeconds: null,
		limits: null,
		failureSummary: null,
		updatedAt: null
	});

	let timerId: ReturnType<typeof setTimeout> | null = null;
	let deadline = 0;
	let destroyed = false;
	let inFlight = false;

	// Set when the server says the failure cannot resolve itself (connection
	// refused, rejected API key). Ends the retry window early — see `attempt`.
	let terminal = false;

	// Return value is the retry loop's stop condition.
	async function probe(passive: boolean): Promise<boolean> {
		if (!browser || destroyed) return false;
		inFlight = true;
		try {
			const res = await fetch(
				`/api/admin/compute/status?serverId=${serverId()}${passive ? '&passive=1' : ''}`
			);
			if (destroyed) return false;
			if (!res.ok) {
				state = { ...state, reachable: false, ready: false };
				return false;
			}
			const data = await res.json();
			const reachable: boolean = data.reachable;
			const ready: boolean = data.ready ?? reachable;
			const asleep: boolean = data.asleep === true;
			const inventoryKnown = data.inventoryReadAt != null;
			// Absent field (older server) means "keep the old behaviour and retry".
			terminal = !reachable && data.retryable === false;
			state = {
				reachable,
				ready,
				failureSummary: data.failureSummary ?? null,
				rhinoVersion: data.rhinoVersion,
				computeVersion: data.computeVersion,
				selvaInstalled: data.selvaInstalled,
				selvaVersion: data.selvaVersion,
				plugins: data.plugins ?? {},
				inventoryReadAt: data.inventoryReadAt ?? null,
				inventoryCurrent: data.inventoryCurrent === true,
				activeChildren: data.activeChildren ?? null,
				asleep,
				idleSpanSeconds: data.idleSpanSeconds ?? null,
				limits: data.limits ?? null,
				updatedAt: Date.now(),
				// A Check on a running server that hasn't read its plugins yet is a boot in progress:
				// 'loading', not 'warning'. A passive read never reads them, so it shows what it has.
				state: !reachable
					? 'error'
					: asleep
						? 'asleep'
						: !ready && !passive
							? 'loading'
							: inventoryKnown && !data.selvaInstalled
								? 'warning'
								: 'ok'
			};
			return ready;
		} catch {
			// A fetch that never reached our own API says nothing about the compute
			// server — keep retrying.
			terminal = false;
			if (!destroyed) state = { ...state, reachable: false, ready: false };
			return false;
		} finally {
			inFlight = false;
		}
	}

	async function attempt() {
		const ready = await probe(false);
		if (destroyed || ready) return;
		if (terminal) {
			// The server told us waiting cannot help. Settle on the real reason now
			// rather than spinning out the window.
			state = { ...state, state: 'error', reachable: false, ready: false };
			return;
		}
		if (Date.now() < deadline) {
			// Keep the pill in an in-progress state between retries: 'loading' when
			// the server is up and enumerating plugins, 'checking' otherwise. Never
			// flash a terminal 'error'/'warning' while we still intend to retry.
			if (state.state !== 'loading') state = { ...state, state: 'checking' };
			timerId = setTimeout(() => {
				timerId = null;
				void attempt();
			}, RETRY_INTERVAL_MS);
		} else if (!state.reachable) {
			state = { ...state, state: 'error', reachable: false, ready: false };
		} else {
			// Reachable but never became ready within the window: don't leave it
			// stuck on 'loading' — the server is up but Selva couldn't be confirmed.
			state = { ...state, state: 'warning' };
		}
	}

	/** The operator's Check: reads versions and plugins too, while children already run. */
	function check() {
		if (!browser || destroyed) return;
		if (timerId !== null) {
			clearTimeout(timerId);
			timerId = null;
		}
		deadline = Date.now() + RETRY_WINDOW_MS;
		terminal = false;
		state = { ...state, state: 'checking', failureSummary: null };
		attempt();
	}

	/** One passive read, safe to repeat: it never starts a child or resets the idle clock. */
	async function refresh() {
		// A Check in progress reads more and owns the pill.
		if (!browser || destroyed || inFlight || timerId !== null) return;
		await probe(true);
	}

	function stop() {
		destroyed = true;
		if (timerId !== null) {
			clearTimeout(timerId);
			timerId = null;
		}
	}

	return {
		get state() {
			return state;
		},
		check,
		refresh,
		stop
	};
}
