/**
 * The admin status read must not wake a sleeping server: `/version` and `/plugins` reach a child,
 * and on rhino.compute that starts one and resets the idle clock, so the children bill for another
 * idle span. Only the proxy-local routes are free.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import {
	freshProviders,
	seedAcme,
	actAs,
	call,
	grantPlatformPermissions,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { PUT } from '../+server.js';
import { GET } from '../status/+server.js';

const SERVER_ID = '22222222-2222-4222-8222-222222222222';

let tp: TestProviders | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	await tp?.cleanup();
	tp = null;
});

/** Routes by path; each test gets its own host, as the inventory memory outlives a test. */
function computeServer(host: string, routes: Record<string, () => Response>) {
	const paths: string[] = [];
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = new URL(typeof input === 'string' ? input : (input as Request).url);
		const path = url.pathname + url.search;
		paths.push(path);
		const make = routes[path];
		return make ? make() : new Response('', { status: 404 });
	});
	return { url: `http://${host}:6500`, paths };
}

async function operatorWith(serverUrl: string) {
	const h = await freshProviders();
	tp = h;
	const { alice } = await seedAcme(h);
	await grantPlatformPermissions(h, alice.id, ['manage_compute']);
	const locals = await actAs(h, alice.id);
	const saved = await call(PUT, {
		locals,
		method: 'PUT',
		body: {
			servers: [{ id: SERVER_ID, label: 'compute', serverUrl, sharedWith: 'all' }],
			defaultServerId: SERVER_ID
		}
	});
	expect(saved.status).toBeLessThan(300);
	return (query = '') =>
		call(GET, {
			locals,
			url: `http://test.local/api/admin/compute/status?serverId=${SERVER_ID}${query}`
		});
}

const deployment = (id: string) => () =>
	Response.json({ timeoutSeconds: 100, maxRequestBytes: 1 << 20, deploymentId: id });
const inventory = {
	'/version': () => Response.json({ rhino: '8.34', compute: '8.17.0', git_sha: null }),
	'/plugins/gh/installed': () => Response.json({ Selva: '0.26.2' })
};
const WAKES = ['/', '/version', '/plugins/gh/installed'];

describe('GET /api/admin/compute/status', () => {
	it('reads a sleeping server without waking it', async () => {
		const server = computeServer('sleeping', {
			'/idlespan': () => new Response('5400'),
			'/activechildren?initialize=false': () => new Response('0'),
			'/limits': deployment('d1'),
			...inventory
		});
		const status = await operatorWith(server.url);

		const res = await status();

		expect(res.json).toMatchObject({
			reachable: true,
			ready: true,
			asleep: true,
			activeChildren: 0
		});
		expect(server.paths.filter((p) => WAKES.includes(p))).toEqual([]);
	});

	it('reads the inventory of a running server once per deployment', async () => {
		let id = 'd1';
		const server = computeServer('running', {
			'/idlespan': () => new Response('10'),
			'/activechildren?initialize=false': () => new Response('2'),
			'/limits': () => deployment(id)(),
			...inventory
		});
		const status = await operatorWith(server.url);

		expect((await status()).json).toMatchObject({
			ready: true,
			selvaVersion: '0.26.2',
			computeVersion: '8.17.0',
			inventoryCurrent: true
		});
		const reads = () => server.paths.filter((p) => p === '/version').length;
		expect(reads()).toBe(1);

		await status();
		expect(reads()).toBe(1);

		id = 'd2';
		await status();
		expect(reads()).toBe(2);
	});

	it('never reaches a child when passive, and shows the last inventory it read', async () => {
		let id = 'd1';
		const server = computeServer('watched', {
			'/idlespan': () => new Response('10'),
			'/activechildren?initialize=false': () => new Response('2'),
			'/limits': () => deployment(id)(),
			...inventory
		});
		const status = await operatorWith(server.url);
		await status();
		id = 'd2';
		server.paths.length = 0;

		const res = await status('&passive=1');

		expect(res.json).toMatchObject({ selvaVersion: '0.26.2', inventoryCurrent: false });
		expect(server.paths.filter((p) => WAKES.includes(p))).toEqual([]);
	});
});
