import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProviders, type TestProviders } from '#lib/server/__tests__/fixtures.js';
import { getBootHealth } from '#lib/server/bootHealth.server.js';
import { handle } from '../hooks.server';
import { hookEvent } from './hook-requests';

let tp: TestProviders;

beforeEach(async () => {
	tp = await freshProviders();
});

afterEach(async () => {
	// The first request kicks the boot health check; let it finish before its providers go.
	await getBootHealth();
	await tp.cleanup();
});

const through = (path: string, response: Response) =>
	handle({ event: hookEvent(path), resolve: vi.fn(async () => response) });

describe('response headers from the hook', () => {
	it.each([
		['/_app/immutable/x.js', 'public, max-age=31536000, immutable'],
		['/favicon.svg', 'public, max-age=604800'],
		['/api/v1/openapi.json', 'private, no-store'],
		['/login', null]
	])('sets Cache-Control for %s to %s', async (path, expected) => {
		const res = await through(path, new Response('ok'));
		expect(res.headers.get('Cache-Control')).toBe(expected);
		expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
		expect(res.headers.get('X-Request-Id')).toBeTruthy();
	});

	it('keeps the Cache-Control an API route set itself', async () => {
		const res = await through(
			'/api/v1/openapi.json',
			new Response('ok', { headers: { 'Cache-Control': 'no-store' } })
		);
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it("copies the request id into an API error's body, and nowhere else", async () => {
		const failure = () =>
			new Response(JSON.stringify({ message: 'no', code: 'NOT_FOUND' }), {
				status: 404,
				headers: { 'Content-Type': 'application/json' }
			});
		const api = await through('/api/v1/openapi.json', failure());
		expect(await api.json()).toEqual({
			message: 'no',
			code: 'NOT_FOUND',
			requestId: api.headers.get('X-Request-Id')
		});
		const page = await through('/login', failure());
		expect(await page.json()).toEqual({ message: 'no', code: 'NOT_FOUND' });
	});
});
