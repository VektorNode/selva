/**
 * `POST /api/v1/definitions/{guid}/solve` — the definition-addressed solve.
 *
 * It shares its whole core with `/api/v1/compute`, so what needs asserting here
 * is the *difference*: this route takes the guid from the path, requires a real
 * logged-in context, and has NO share-token branch. A share token that solved
 * here would bypass the per-definition access rules the core skips for share
 * access — the token grants one definition on one channel, and nothing on this
 * path validates it.
 *
 * No compute server is configured here, so a request that clears every gate
 * stops at server resolution with 503 COMPUTE_UNAVAILABLE. That is what the
 * "admitted" cases assert.
 */

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import {
	freshProviders,
	seedAcme,
	seedDefinition,
	seedShareLink,
	actAs,
	anon,
	call,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { resetComputeRateLimit } from '#lib/server/computeRateLimit.server.js';
import { resetIdempotencyStore } from '#lib/server/computeIdempotency.server.js';
import { serverResolver } from '#lib/server/compute/serverResolver.server.js';
import { engine } from '#lib/server/compute/engine.server.js';
import { POST as computePOST } from '../../../../compute/+server.js';
import { POST } from '../+server.js';

let tp: TestProviders | null = null;

beforeEach(() => {
	resetComputeRateLimit();
	resetIdempotencyStore();
});

afterEach(async () => {
	resetComputeRateLimit();
	resetIdempotencyStore();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

describe('POST /api/v1/definitions/{guid}/solve — access', () => {
	it('rejects an anonymous caller with 401', async () => {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: anon(tp),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {} }
		});

		expect(res.status).toBe(401);
	});

	it('ignores a share token — the token grants nothing on this path', async () => {
		tp = await freshProviders({ flags: { ENABLE_SHARING: true } });
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });
		const { rawToken } = await seedShareLink(tp, {
			definitionId: def.record.guid,
			createdBy: alice.id,
			maxSolves: null
		});

		// The exact request that /api/v1/compute would admit anonymously.
		const res = await call(POST, {
			locals: anon(tp),
			params: { guid: def.record.guid },
			url: `http://test.local/api/v1/definitions/${def.record.guid}/solve?token=${rawToken}`,
			body: { inputs: [], values: {} }
		});

		expect(res.status).toBe(401);
	});

	it('404s a definition the caller cannot see', async () => {
		tp = await freshProviders();
		const { bob, alicesPrivate, alice } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: await actAs(tp, bob.id),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {} }
		});

		// Never 403 — that would confirm the guid exists to a caller outside it.
		expect(res.status).toBe(404);
	});

	it('admits the definition owner past the access gate', async () => {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: await actAs(tp, alice.id),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {} }
		});

		// No compute server is configured, so an admitted request stops there.
		expect(res.status).toBe(503);
		expect((res.json as { code?: string }).code).toBe('COMPUTE_UNAVAILABLE');
	});
});

describe('both solve routes — refusals', () => {
	afterEach(() => vi.restoreAllMocks());

	async function onBothRoutes(headers: Record<string, string> = {}) {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });
		const guid = def.record.guid;
		const locals = await actAs(tp, alice.id);
		return [
			await call(POST, { locals, params: { guid }, headers: { ...headers }, body: { values: {} } }),
			await call(computePOST, {
				locals,
				headers: { ...headers },
				body: { values: {}, definitionUrl: `local:${guid}` }
			})
		];
	}

	it('refuse a body over what the compute server reports it takes', async () => {
		vi.spyOn(engine, 'largestReportedRequestBytes').mockReturnValue(1_000);
		for (const res of await onBothRoutes({ 'content-length': '1001' })) {
			expect(res.status).toBe(413);
			expect(res.json).toMatchObject({ code: 'VALIDATION_FAILED' });
		}
	});

	it('take a body over 256 MB when the compute server reports it does', async () => {
		const mb = 1024 * 1024;
		vi.spyOn(engine, 'largestReportedRequestBytes').mockReturnValue(500 * mb);
		// Admitted, so it stops at the missing compute server.
		for (const res of await onBothRoutes({ 'content-length': String(300 * mb) })) {
			expect(res.status).toBe(503);
		}
	});

	it.each([
		[{ kind: 'timeout', durationMs: 1, message: 'slow' }, 504, 'COMPUTE_UNAVAILABLE'],
		[{ kind: 'too_large' }, 413, 'UNPROCESSABLE'],
		[{ kind: 'request_too_large', durationMs: 1, message: 'big' }, 413, 'VALIDATION_FAILED'],
		[
			{
				kind: 'shed',
				durationMs: 1,
				reason: 'queue_full',
				retryAfterSeconds: 1,
				message: 'busy'
			},
			503,
			'COMPUTE_UNAVAILABLE'
		]
	] as const)('answer $kind with a code', async (outcome, status, code) => {
		vi.spyOn(serverResolver, 'resolve').mockResolvedValue({
			id: 'server',
			serverUrl: 'http://compute.test'
		} as never);
		vi.spyOn(engine, 'solve').mockResolvedValue(outcome);
		for (const res of await onBothRoutes()) {
			expect(res.status).toBe(status);
			expect(res.json).toMatchObject({ message: expect.any(String), code });
		}
	});
});

describe('POST /api/v1/definitions/{guid}/solve — body', () => {
	it('rejects a definitionUrl naming a different definition', async () => {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: await actAs(tp, alice.id),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {}, definitionUrl: 'local:some-other-guid' }
		});

		expect(res.status).toBe(400);
		expect(JSON.stringify(res.json)).toMatch(/definitionUrl/);
	});

	it('accepts a definitionUrl that agrees with the path', async () => {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: await actAs(tp, alice.id),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {}, definitionUrl: `local:${def.record.guid}` }
		});

		expect(res.status).toBe(503);
	});

	it('rejects an invalid channel', async () => {
		tp = await freshProviders();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });

		const res = await call(POST, {
			locals: await actAs(tp, alice.id),
			params: { guid: def.record.guid },
			body: { inputs: [], values: {}, channel: 'preview' }
		});

		expect(res.status).toBe(400);
	});
});

describe('POST /api/v1/definitions/{guid}/solve — detached (Prefer: respond-async)', () => {
	it('answers 202 at once, and the poll returns what the request would have', async () => {
		tp = await freshProviders();
		const { alice, bob, alicesPrivate } = await seedAcme(tp);
		const def = await seedDefinition(tp, { projectId: alicesPrivate.id, ownerId: alice.id });
		const aliceLocals = await actAs(tp, alice.id);

		const accepted = await call(POST, {
			locals: aliceLocals,
			params: { guid: def.record.guid },
			headers: { Prefer: 'respond-async' },
			body: { inputs: [], values: {} }
		});
		expect(accepted.status).toBe(202);
		const { solveId } = accepted.json as { solveId: string };

		const solves = await import('../../../../solves/[solveId]/+server.js');
		// Another user can't tell the solve exists.
		const stranger = await call(solves.GET, {
			locals: await actAs(tp, bob.id),
			params: { solveId },
			url: `http://test.local/api/v1/solves/${solveId}?wait=0`
		});
		expect(stranger.status).toBe(404);

		// No compute server is configured, so the solve ends in the same 503 a synchronous one gets.
		const polled = await call(solves.GET, {
			locals: aliceLocals,
			params: { solveId },
			url: `http://test.local/api/v1/solves/${solveId}?wait=5`
		});
		expect(polled.status).toBe(503);
		expect((polled.json as { code?: string }).code).toBe('COMPUTE_UNAVAILABLE');
	});
});
