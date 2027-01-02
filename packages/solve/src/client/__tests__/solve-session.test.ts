import { describe, expect, it, vi } from 'vitest';
import { createSolveSession } from '../session/solve-session.js';
import { createRequestResponseDriver } from '../drivers/request-response.js';
import type { SolveDriver, SolveReporter } from '../drivers/driver.js';
import type { UISchema } from '@selvajs/schemas';
import type { SolveResult } from '../../shared/solve-fn.js';

// Covers the session shell's dispatch decisions, including the `forceSolve` path used
// for dynamic-value-list reconciliation. Pure transition logic is pinned in
// solve-session-core.test.ts; this file pins how the shell turns those decisions into
// driver.solve() calls.

function schema(instanceSolve?: boolean): UISchema {
	return {
		id: 'test',
		name: 'Test',
		instanceSolve,
		inputs: [{ id: 'a', paramId: 'a', paramType: 'text', default: 'x' }],
		outputs: [{ id: 'out' }],
		layout: { type: 'flat', groups: [{ items: [] }] }
	} as unknown as UISchema;
}

// Records every solve dispatch with the snapshot of values it received.
function recordingDriver(): SolveDriver & { solves: Record<string, unknown>[] } {
	const solves: Record<string, unknown>[] = [];
	return {
		solves,
		solve(values) {
			solves.push(values);
		},
		cancel() {},
		get isSolving() {
			return false;
		}
	};
}

describe('createSolveSession.setValue', () => {
	it('auto-solve mode dispatches on every value change', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(1);
		expect(driver.solves[0].a).toBe('y');
	});

	it('manual mode defers: marks pending, no dispatch', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(0);
		expect(session.hasPendingChanges).toBe(true);
	});

	it('forceSolve dispatches even in manual mode and clears the dirty flags', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		// Reconcile a system-initiated change (e.g. a pruned dynamic-list selection).
		session.setValue('a', 'reconciled', true);
		expect(driver.solves.length).toBe(1);
		expect(driver.solves[0].a).toBe('reconciled');
		// The forced solve produces the matching output, so nothing is left pending.
		expect(session.hasPendingChanges).toBe(false);
	});

	it('forceSolve in auto mode still dispatches exactly once', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		session.setValue('a', 'y', true);
		expect(driver.solves.length).toBe(1);
	});

	it('never echoes output-keyed values back to the driver', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		// A solve result merges outputs into the session's values map (how widgets
		// like dynamic value lists read them) — e.g. a multi-MB options payload.
		session.report({ outputs: { out: { options: { huge: 'payload' } } } });
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(1);
		expect(driver.solves[0].a).toBe('y');
		// The output entry lives in session.values for widgets…
		expect(session.values.out).toBeDefined();
		// …but must not travel back through the transport.
		expect(driver.solves[0]).not.toHaveProperty('out');
	});
});

// The request/response driver's client-side result memo. Verifies a slider returning to
// a solved value serves from memory (no onSolve call), and that a definition rebuild
// drops the memo so a stale result can't cross the swap.
describe('createRequestResponseDriver — client memo', () => {
	// Collects reported results so the memo hit/miss can be observed without a session.
	function collectingReporter(): SolveReporter & { reports: SolveResult[]; errors: string[] } {
		const reports: SolveResult[] = [];
		const errors: string[] = [];
		return {
			reports,
			errors,
			report: (r) => reports.push(r),
			reportError: (m) => errors.push(m),
			reportAborted: () => {}
		};
	}

	// Lets the throttle's fire-and-forget execute settle.
	const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

	it('serves a repeated input from the memo without calling onSolve again', async () => {
		const onSolve = vi.fn(async (values: Record<string, unknown>): Promise<SolveResult> => ({
			outputs: { echo: values.a }
		}));
		const reporter = collectingReporter();
		const driver = createRequestResponseDriver(onSolve, () => reporter, {
			solveDeadlineMs: 100_000
		});

		driver.solve({ a: 1 });
		await flush();
		driver.solve({ a: 2 });
		await flush();
		driver.solve({ a: 1 }); // repeat — should hit the memo
		await flush();

		expect(onSolve).toHaveBeenCalledTimes(2); // only the two distinct inputs
		expect(reporter.reports).toHaveLength(3); // but all three solves reported
		expect(reporter.reports[2]).toEqual({ outputs: { echo: 1 }, values: { a: 1 } });
	});

	it('reset drops the memo so the next identical solve re-runs', async () => {
		const onSolve = vi.fn(async (): Promise<SolveResult> => ({ outputs: {} }));
		const reporter = collectingReporter();
		const driver = createRequestResponseDriver(onSolve, () => reporter, {
			solveDeadlineMs: 100_000
		});

		driver.solve({ a: 1 });
		await flush();
		driver.reset?.();
		driver.solve({ a: 1 }); // memo cleared → real solve again
		await flush();

		expect(onSolve).toHaveBeenCalledTimes(2);
	});

	it('a second definition re-solves inputs the first one already answered', async () => {
		const onSolve = vi.fn(async (): Promise<SolveResult> => ({ outputs: {} }));
		const held: { session?: ReturnType<typeof createSolveSession> } = {};
		const driver = createRequestResponseDriver(onSolve, () => held.session!, {
			solveDeadlineMs: 100_000
		});
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		held.session = session;

		session.setValue('a', 'same');
		await flush();
		session.rebuild(schema(true), 's2');
		session.setValue('a', 'same');
		await flush();
		await flush();

		const solvedSame = onSolve.mock.calls.filter(([v]: unknown[]) => {
			return (v as Record<string, unknown>).a === 'same';
		});
		expect(solvedSame).toHaveLength(2);
	});
});

// What a host reads at a commit gesture. The memo case is the one that matters: it is the
// only path where "what the viewer shows" and "what the last solve produced" can disagree.
describe('createSolveSession.lastResult', () => {
	const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

	it('is null before the first solve', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		expect(session.lastResult).toBeNull();
	});

	it('a memo hit leaves the host holding the cached result, not the last solved one', async () => {
		const onSolve = async (values: Record<string, unknown>): Promise<SolveResult> => ({
			outputs: { echo: values.a },
			source: { raw: values.a }
		});
		// The driver reads the reporter lazily, so it can be wired to the session it drives.
		const held: { session?: ReturnType<typeof createSolveSession> } = {};
		const driver = createRequestResponseDriver(onSolve, () => held.session!, {
			solveDeadlineMs: 100_000
		});
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		held.session = session;

		session.setValue('a', 'A');
		await flush();
		session.setValue('a', 'B');
		await flush();
		session.setValue('a', 'A'); // memo hit — onSolve never runs
		await flush();

		expect(session.lastResult?.source).toEqual({ raw: 'A' });
		expect(session.lastResult?.values).toEqual({ a: 'A' });
	});

	it('never retains meshes', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({ outputs: { out: 1 }, meshes: [{ id: 'm' }] });
		// Retaining GPU-backed handles would hand out disposed instances after the next solve.
		expect(session.lastResult).not.toHaveProperty('meshes');
		expect(session.meshes).toHaveLength(1);
	});

	it('rebuild clears it — a retained result belongs to the previous definition', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({ outputs: { out: 1 } });
		session.rebuild(schema(true), 's2');
		expect(session.lastResult).toBeNull();
	});

	it('reportError preserves it — the viewer still shows the last good geometry', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({ outputs: { out: 1 }, source: { raw: 'good' } });
		session.reportError('boom');
		expect(session.lastResult?.source).toEqual({ raw: 'good' });
	});
});

// The subscribe() seam replaced the session's former $state backing when it moved out of
// @selvajs/ui into this framework-free package. A reactive host subscribes once and
// republishes; if a mutation path forgets to emit, that host silently stops updating —
// which is exactly the failure these pin.
describe('createSolveSession.subscribe', () => {
	/** Subscribes and counts notifications. */
	function watch(session: ReturnType<typeof createSolveSession>) {
		let count = 0;
		const off = session.subscribe(() => {
			count += 1;
		});
		return {
			get count() {
				return count;
			},
			off
		};
	}

	it('notifies on a dispatching value change', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		const w = watch(session);
		session.setValue('a', 'y');
		expect(w.count).toBe(1);
	});

	it('notifies on a deferred (manual-mode) value change, which dispatches nothing', () => {
		const session = createSolveSession({
			schema: schema(false),
			scopeKey: 's',
			driver: recordingDriver()
		});
		const w = watch(session);
		session.setValue('a', 'y');
		// No solve was dispatched, but hasPendingChanges flipped — a host must still repaint.
		expect(w.count).toBe(1);
		expect(session.hasPendingChanges).toBe(true);
	});

	it('notifies on report and reportError', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		const w = watch(session);
		session.report({ outputs: { out: 1 } });
		expect(w.count).toBe(1);
		session.reportError('boom');
		expect(w.count).toBe(2);
		expect(session.error).toBe('boom');
	});

	it('notifies on rebuild in both the dispatching and gated paths', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		const w = watch(session);
		session.rebuild(schema(true), 's2'); // seeds values -> dispatches
		expect(w.count).toBe(1);
		session.rebuild(schema(false), 's3'); // manual mode -> no dispatch, still a state change
		expect(w.count).toBe(2);
	});

	it('stops notifying after unsubscribe', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		const w = watch(session);
		session.setValue('a', 'y');
		w.off();
		session.setValue('a', 'z');
		expect(w.count).toBe(1);
	});

	it('does not hand the live values map to the driver', () => {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		session.setValue('a', 'y');
		const dispatched = driver.solves[0];
		// A later change must not retroactively mutate a payload the transport already holds.
		session.setValue('a', 'z');
		expect(dispatched.a).toBe('y');
	});
});

describe('createSolveSession — holding a result behind its messages', () => {
	function heldSession() {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({
			outputs: { out: 'clean' },
			meshes: [{ id: 'clean' }]
		});
		session.report({
			outputs: { out: 'flagged' },
			warnings: ['check this'],
			// Only an authored message holds a result; a bare warning no longer gates.
			diagnostics: [{ level: 'warning', message: 'check this', isGate: true }],
			meshes: [{ id: 'flagged' }]
		});
		return session;
	}

	it('withholds the flagged result while surfacing its messages', () => {
		const session = heldSession();
		expect(session.awaitingAck).toBe(true);
		expect(session.computeWarnings).toEqual(['check this']);
		expect(session.values.out).toBe('clean');
		expect(session.meshes).toEqual([{ id: 'clean' }]);
	});

	it('acknowledge() applies the held result without re-solving', () => {
		const session = heldSession();
		session.acknowledge();
		expect(session.awaitingAck).toBe(false);
		expect(session.values.out).toBe('flagged');
		expect(session.meshes).toEqual([{ id: 'flagged' }]);
		expect(session.hasNeverSolved).toBe(false);
	});

	it('discard() drops it, leaving the last accepted result on screen', () => {
		const session = heldSession();
		session.discard();
		expect(session.awaitingAck).toBe(false);
		expect(session.values.out).toBe('clean');
		expect(session.meshes).toEqual([{ id: 'clean' }]);
		// The reason stays visible in the footer even though nothing was applied.
		expect(session.computeWarnings).toEqual(['check this']);
	});

	it('a blocked solve replaces the result on screen with nothing', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({ outputs: { out: 'clean' }, meshes: [{ id: 'clean' }] });
		session.report({ outputs: {}, errors: ['refused'], blocked: true });
		expect(session.blocked).toBe(true);
		expect(session.awaitingAck).toBe(false);
		expect(session.values.out).toBe(null);
		expect(session.meshes).toEqual([]);
		expect(session.computeErrors).toEqual(['refused']);
	});

	it.each([
		['blocked', { blocked: true }],
		['aborted', { aborted: true }]
	])('a %s solve keeps the options the form is drawn from', (_, outcome) => {
		const withOptions = {
			...schema(true),
			outputs: [{ id: 'out' }, { id: 'options', type: 'dynamicValueList' }]
		} as unknown as UISchema;
		const session = createSolveSession({
			schema: withOptions,
			scopeKey: 's',
			driver: recordingDriver()
		});
		const options = { targetInputId: 'a', options: { x: 'x' } };
		session.report({ outputs: { out: 'clean', options } });
		session.report({ outputs: {}, ...outcome });
		expect(session.values.out).toBe(null);
		expect(session.values.options).toEqual(options);
	});

	it('both are no-ops when nothing is held', () => {
		const session = createSolveSession({
			schema: schema(true),
			scopeKey: 's',
			driver: recordingDriver()
		});
		session.report({ outputs: { out: 'clean' } });
		session.acknowledge();
		session.discard();
		expect(session.values.out).toBe('clean');
		expect(session.awaitingAck).toBe(false);
	});
});

describe('createSolveSession live channel', () => {
	function eventDriver() {
		const listeners = new Set<(e: import('@selvajs/schemas').SolveEvent) => void>();
		let solving = false;
		const driver: SolveDriver = {
			solve() {},
			cancel() {},
			get isSolving() {
				return solving;
			},
			onEvent(listener) {
				listeners.add(listener);
				return () => listeners.delete(listener);
			}
		};
		return {
			driver,
			listeners,
			setSolving: (v: boolean) => (solving = v),
			send: (type: string, payload = {}) =>
				listeners.forEach((l) => l({ solveId: 's1', seq: ++seqN, at: '', type, payload }))
		};
	}
	let seqN = 0;

	it('folds events into live and notifies', () => {
		const d = eventDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver: d.driver });
		const listener = vi.fn();
		session.subscribe(listener);
		d.send('diagnostic', { level: 'warning', message: 'Too thin' });
		expect(session.live.diagnostics).toEqual([{ level: 'warning', message: 'Too thin' }]);
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('dispose unsubscribes from the driver', () => {
		const d = eventDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver: d.driver });
		session.dispose();
		expect(d.listeners.size).toBe(0);
	});

	it('phase reads solving, then review, then blocked', () => {
		const d = eventDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver: d.driver });
		expect(session.phase).toBe('idle');
		d.setSolving(true);
		expect(session.phase).toBe('solving');
		d.setSolving(false);
		session.report({
			outputs: {},
			diagnostics: [{ level: 'warning', message: 'w', isGate: true }]
		});
		expect(session.phase).toBe('review');
		session.report({ outputs: {}, blocked: true, aborted: true });
		expect(session.phase).toBe('blocked');
	});
});

// ============================================================================
// Settlement: the one outcome per solve a host acts on
// ============================================================================

// A driver whose queue the test controls: `queued` stands in for a newer solve waiting
// behind the one now reporting.
function queueingDriver(): SolveDriver & { solves: Record<string, unknown>[]; queued: boolean } {
	const solves: Record<string, unknown>[] = [];
	return {
		solves,
		queued: false,
		solve(values) {
			solves.push(values);
		},
		cancel() {},
		get isSolving() {
			return false;
		},
		get hasQueued() {
			return this.queued;
		}
	};
}

const GATE = [{ level: 'warning' as const, message: 'check this', isGate: true }];

describe('createSolveSession — settlement', () => {
	it('solve() resolves with the applied result once it lands', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		const settled = session.solve();
		session.report({ outputs: { out: 1 }, values: { a: 'x' } });
		await expect(settled).resolves.toEqual({
			status: 'applied',
			result: { outputs: { out: 1 }, values: { a: 'x' } },
			diagnostics: []
		});
	});

	it('waits past a result a queued solve will replace, and resolves with the latest', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		const listener = vi.fn();
		session.onSettled(listener);
		const settled = session.solve();

		driver.queued = true;
		session.report({ outputs: { out: 'old' } });
		expect(listener).not.toHaveBeenCalled();

		driver.queued = false;
		session.report({ outputs: { out: 'new' } });
		await expect(settled).resolves.toMatchObject({
			status: 'applied',
			result: { outputs: { out: 'new' } }
		});
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('settles a held result only when the user accepts or rejects it', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		const listener = vi.fn();
		session.onSettled(listener);

		session.report({ outputs: { out: 'flagged' }, diagnostics: GATE });
		expect(listener).not.toHaveBeenCalled();
		session.acknowledge();
		expect(listener).toHaveBeenLastCalledWith(
			expect.objectContaining({ status: 'applied', diagnostics: GATE })
		);

		session.report({ outputs: { out: 'again' }, diagnostics: GATE });
		session.discard();
		expect(listener).toHaveBeenLastCalledWith({ status: 'discarded', diagnostics: GATE });
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it('names a refused, an aborted and a failed solve', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });

		const blocked = session.solve();
		session.report({
			outputs: {},
			blocked: true,
			diagnostics: [{ level: 'error', message: 'no' }]
		});
		await expect(blocked).resolves.toEqual({
			status: 'blocked',
			diagnostics: [{ level: 'error', message: 'no' }]
		});

		const stopped = session.solve();
		session.report({ outputs: {}, blocked: true, aborted: true });
		await expect(stopped).resolves.toMatchObject({ status: 'aborted' });

		const cancelled = session.solve();
		session.reportAborted();
		await expect(cancelled).resolves.toEqual({ status: 'aborted', diagnostics: [] });

		const failed = session.solve();
		session.reportError('Compute unreachable');
		await expect(failed).resolves.toEqual({ status: 'failed', error: 'Compute unreachable' });
	});

	it('settles a solve the user did not ask for, so a host can follow auto-solves', () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		const listener = vi.fn();
		const stop = session.onSettled(listener);
		session.setValue('a', 'y');
		session.report({ outputs: { out: 'y' } });
		expect(listener).toHaveBeenCalledWith(expect.objectContaining({ status: 'applied' }));
		stop();
		session.report({ outputs: { out: 'z' } });
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('resolves a waiting solve as aborted on rebuild and on dispose, so nothing hangs', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		const beforeRebuild = session.solve();
		session.rebuild(schema(false), 's2');
		await expect(beforeRebuild).resolves.toEqual({ status: 'aborted', diagnostics: [] });

		const beforeDispose = session.solve();
		session.dispose();
		await expect(beforeDispose).resolves.toEqual({ status: 'aborted', diagnostics: [] });
	});
});

describe('createSolveSession.ensureSolved', () => {
	it('answers from the result on screen when the inputs have not changed', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		session.report({ outputs: { out: 1 } });
		const dispatched = driver.solves.length;
		await expect(session.ensureSolved()).resolves.toMatchObject({
			status: 'applied',
			result: { outputs: { out: 1 } }
		});
		expect(driver.solves.length).toBe(dispatched);
	});

	it('solves first when inputs changed or nothing has solved yet', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		const first = session.ensureSolved();
		expect(driver.solves).toHaveLength(1);
		session.report({ outputs: { out: 1 } });
		await first;

		session.setValue('a', 'changed');
		const second = session.ensureSolved();
		expect(driver.solves).toHaveLength(2);
		expect(driver.solves[1].a).toBe('changed');
		session.report({ outputs: { out: 2 } });
		await expect(second).resolves.toMatchObject({ result: { outputs: { out: 2 } } });
	});

	it('waits for a result under review instead of solving again', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(false), scopeKey: 's', driver });
		session.report({ outputs: { out: 'flagged' }, diagnostics: GATE });
		const settled = session.ensureSolved();
		expect(driver.solves).toHaveLength(0);
		session.acknowledge();
		await expect(settled).resolves.toMatchObject({ status: 'applied' });
	});
});

describe('createSolveSession.hold', () => {
	it('sends nothing while held, then one solve of the latest values on release', async () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		session.hold(true);
		const solved = session.solve();
		session.setValue('a', 'edited');
		const ensured = session.ensureSolved();
		session.loadValues({ a: 'saved' });
		expect(driver.solves).toHaveLength(0);

		session.hold(false);
		expect(driver.solves).toEqual([expect.objectContaining({ a: 'saved' })]);
		session.report({ outputs: { out: 1 } });
		await expect(solved).resolves.toMatchObject({ status: 'applied' });
		await expect(ensured).resolves.toMatchObject({ status: 'applied' });
	});

	it('sends nothing on release when nothing asked to solve', () => {
		const driver = queueingDriver();
		const session = createSolveSession({ schema: schema(true), scopeKey: 's', driver });
		session.hold(true);
		session.hold(false);
		expect(driver.solves).toHaveLength(0);
	});
});

describe('createRequestResponseDriver — ending a solve', () => {
	function collectingReporter() {
		const log: string[] = [];
		const reporter: SolveReporter = {
			report: () => log.push('report'),
			reportError: (m) => log.push(`error: ${m}`),
			reportAborted: () => log.push('aborted')
		};
		return { log, reporter };
	}
	const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

	it('reports a cancelled solve as aborted instead of saying nothing', async () => {
		const { log, reporter } = collectingReporter();
		const onSolve = (_v: Record<string, unknown>, signal: AbortSignal) =>
			new Promise<SolveResult>((_, reject) =>
				signal.addEventListener('abort', () => reject(new DOMException('stop', 'AbortError')))
			);
		const driver = createRequestResponseDriver(onSolve, () => reporter, {
			solveDeadlineMs: 100_000
		});
		driver.solve({ a: 1 });
		driver.cancel();
		await flush();
		expect(log).toEqual(['aborted']);
	});

	it('reports a solve past its deadline as an error the user can read', async () => {
		vi.useFakeTimers();
		try {
			const { log, reporter } = collectingReporter();
			const onSolve = (_v: Record<string, unknown>, signal: AbortSignal) =>
				new Promise<SolveResult>((_, reject) =>
					signal.addEventListener('abort', () => reject(signal.reason))
				);
			const driver = createRequestResponseDriver(onSolve, () => reporter, {
				solveDeadlineMs: 2_000
			});
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			driver.solve({ a: 1 });
			await vi.advanceTimersByTimeAsync(2_001);
			expect(log).toEqual(['error: The solve took longer than 2 s and was stopped.']);
		} finally {
			vi.useRealTimers();
		}
	});

	it("reports the deadline in the host's own words", async () => {
		vi.useFakeTimers();
		try {
			const { log, reporter } = collectingReporter();
			const onSolve = (_v: Record<string, unknown>, signal: AbortSignal) =>
				new Promise<SolveResult>((_, reject) =>
					signal.addEventListener('abort', () => reject(signal.reason))
				);
			const driver = createRequestResponseDriver(onSolve, () => reporter, {
				solveDeadlineMs: 2_000,
				timeoutMessage: (seconds) => `Nach ${seconds} s abgebrochen.`
			});
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			driver.solve({ a: 1 });
			await vi.advanceTimersByTimeAsync(2_001);
			expect(log).toEqual(['error: Nach 2 s abgebrochen.']);
		} finally {
			vi.useRealTimers();
		}
	});

	it('says a newer solve is queued while the current one reports', async () => {
		let release!: () => void;
		const seen: boolean[] = [];
		const onSolve = (values: Record<string, unknown>) =>
			values.a === 1
				? new Promise<SolveResult>((resolve) => (release = () => resolve({ outputs: {} })))
				: Promise.resolve({ outputs: {} });
		const driver = createRequestResponseDriver(
			onSolve,
			() => ({
				report: () => seen.push(driver.hasQueued ?? false),
				reportError: () => {},
				reportAborted: () => {}
			}),
			{ solveDeadlineMs: 100_000 }
		);
		driver.solve({ a: 1 });
		driver.solve({ a: 2 });
		release();
		await flush();
		await flush();
		expect(seen).toEqual([true, false]);
	});
});

describe('createSolveSession.setValue with an unchanged value', () => {
	function typedSchema(paramType: string): UISchema {
		return {
			...schema(true),
			inputs: [{ id: 'a', paramId: 'a', paramType, default: 'x' }]
		} as unknown as UISchema;
	}

	function solvedWith(paramType: string, value: unknown) {
		const driver = recordingDriver();
		const session = createSolveSession({ schema: typedSchema(paramType), scopeKey: 's', driver });
		session.setValue('a', value);
		return { driver, session, solvesBefore: driver.solves.length };
	}

	// A field reporting on input and again on blur.
	it('does not solve again for the value the last solve sent', () => {
		const { driver, session, solvesBefore } = solvedWith('text', 'y');
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(solvesBefore);
	});

	it('solves a value changed and changed back', () => {
		const { driver, session, solvesBefore } = solvedWith('text', 'y');
		session.setValue('a', 'z');
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(solvesBefore + 2);
	});

	it('retries the same value after a failed solve', () => {
		const { driver, session, solvesBefore } = solvedWith('text', 'y');
		session.reportError('boom');
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(solvesBefore + 1);
	});

	it('retries the same value after an aborted solve', () => {
		const { driver, session, solvesBefore } = solvedWith('text', 'y');
		session.reportAborted();
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(solvesBefore + 1);
	});

	it('solves when forced', () => {
		const { driver, session, solvesBefore } = solvedWith('text', 'y');
		session.setValue('a', 'y', true);
		expect(driver.solves.length).toBe(solvesBefore + 1);
	});

	// Options can change under the same selection; a file can be re-picked after a clear.
	it.each(['dynamicValueList', 'file'])('re-sends an unchanged %s', (paramType) => {
		const { driver, session, solvesBefore } = solvedWith(paramType, 'y');
		session.setValue('a', 'y');
		expect(driver.solves.length).toBe(solvesBefore + 1);
	});

	it('treats an object value as changed', () => {
		const value = { name: 'f.txt' };
		const { driver, session, solvesBefore } = solvedWith('text', value);
		session.setValue('a', value);
		expect(driver.solves.length).toBe(solvesBefore + 1);
	});
});

describe('createSolveSession adjustValues', () => {
	// `b` only counts while `a` is 'on'.
	const adjustValues = (_: UISchema, values: Record<string, unknown>) =>
		values.a === 'on' || values.b === 0 ? {} : { b: 0 };

	function setup(instanceSolve: boolean) {
		const driver = recordingDriver();
		const session = createSolveSession({
			schema: {
				...schema(instanceSolve),
				inputs: [
					{ id: 'a', paramType: 'text', default: 'on' },
					{ id: 'b', paramType: 'number', default: 0 }
				]
			} as unknown as UISchema,
			scopeKey: 's',
			driver,
			adjustValues
		});
		return { driver, session };
	}

	it('sends the adjusted values with the change that caused them', () => {
		const { driver, session } = setup(true);
		session.setValue('b', 7);
		session.setValue('a', 'off');
		expect(driver.solves.at(-1)).toEqual({ a: 'off', b: 0 });
		expect(session.values.b).toBe(0);
		expect(driver.solves).toHaveLength(2);
	});

	it('shows them in manual mode before anything is sent', () => {
		const { driver, session } = setup(false);
		session.setValue('b', 7);
		session.setValue('a', 'off');
		expect(session.values.b).toBe(0);
		expect(driver.solves).toHaveLength(0);
	});

	it('applies to loaded values', () => {
		const { driver, session } = setup(true);
		session.loadValues({ a: 'off', b: 7 });
		expect(driver.solves).toEqual([{ a: 'off', b: 0 }]);
	});
});
