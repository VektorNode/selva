import { describe, it, expect } from 'vitest';
import { env } from '#lib/server/env.js';
import { getSolveEventBus } from '../bus.server';
import { bindLiveSolve, liveOwnerKey, solveEndedKind } from '../liveSolve.server';

describe('bindLiveSolve', () => {
	it.each([
		[undefined, undefined, undefined],
		[undefined, 'https://public.selva.test', 'https://public.selva.test'],
		['http://compute-callback.test/', 'https://public.selva.test', 'http://compute-callback.test']
	])(
		'uses the configured callback origin and preserves lifecycle events (%s, %s)',
		(callback, origin, expected) => {
			const previousCallback = env.SELVA_EVENT_CALLBACK_ORIGIN;
			const previousOrigin = env.ORIGIN;
			const events: string[] = [];
			const ownerKey = 'user:u1';
			const streamId = 'test-live-solve';
			const close = getSolveEventBus().openStream(streamId, ownerKey, (event) =>
				events.push(event.type)
			);
			try {
				env.SELVA_EVENT_CALLBACK_ORIGIN = callback;
				env.ORIGIN = origin;
				const live = bindLiveSolve({ ownerKey, streamId, tokenTtlMs: 60_000 });
				live.end('ok');
				expect(events).toEqual(['solveStarted', 'solveEnded']);
				expect(live.selvaEvents?.url).toBe(
					expected ? `${expected}/api/v1/solve-events/${live.selvaEvents?.solveId}` : undefined
				);
			} finally {
				close?.();
				env.SELVA_EVENT_CALLBACK_ORIGIN = previousCallback;
				env.ORIGIN = previousOrigin;
			}
		}
	);
});

describe('liveOwnerKey', () => {
	it('is the user, and nothing for a caller without one', () => {
		expect(liveOwnerKey('u1')).toBe('user:u1');
		expect(liveOwnerKey(null)).toBeNull();
		expect(liveOwnerKey('')).toBeNull();
	});
});

describe('solveEndedKind', () => {
	const ok = (outcome?: unknown) => ({
		kind: 'ok',
		envelope: { result: outcome === undefined ? {} : { selva: { outcome } } }
	});

	it("reads a completed solve's verdict from the selva block", () => {
		expect(solveEndedKind(ok())).toBe('ok');
		expect(solveEndedKind(ok({ diagnostics: [], blocked: true, aborted: false }))).toBe('blocked');
		expect(solveEndedKind(ok({ diagnostics: [], blocked: true, aborted: true }))).toBe('aborted');
	});

	it('maps the failures', () => {
		expect(solveEndedKind({ kind: 'client_abort' })).toBe('aborted');
		expect(solveEndedKind({ kind: 'timeout' })).toBe('aborted');
		expect(solveEndedKind({ kind: 'shed' })).toBe('error');
		expect(solveEndedKind({ kind: 'compute_error' })).toBe('error');
	});
});
