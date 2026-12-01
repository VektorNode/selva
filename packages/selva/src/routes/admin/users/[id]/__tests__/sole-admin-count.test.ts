/**
 * The sole-`instance_admin` lock mirrors the §2 invariant. It comes from the
 * permission store's count over every row, never from a page of users: a
 * 200-row page can hide a second admin and lock a row the server would release.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { ProviderError } from '@selvajs/platform';
import {
	freshProviders,
	seedUser,
	actAs,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { load } from '../+page.server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

type LoadResult = { soleInstanceAdmin: boolean };

async function runLoad(locals: unknown, id: string): Promise<LoadResult> {
	return (await load({ locals, params: { id } } as unknown as Parameters<
		typeof load
	>[0])) as LoadResult;
}

describe('/admin/users/[id] sole-instance-admin lock', () => {
	it('locks the only admin', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'a@acme.test', ['instance_admin']);
		const locals = await actAs(tp, admin.id);
		expect((await runLoad(locals, admin.id)).soleInstanceAdmin).toBe(true);
	});

	it('does not lock an admin when another one exists', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'a@acme.test', ['instance_admin']);
		await seedUser(tp, 'b@acme.test', ['instance_admin']);
		const locals = await actAs(tp, admin.id);
		expect((await runLoad(locals, admin.id)).soleInstanceAdmin).toBe(false);
	});

	it('does not lock when the count fails', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'a@acme.test', ['instance_admin']);
		vi.spyOn(tp.config.data.permissions, 'countInstanceAdminsExcluding').mockRejectedValue(
			new ProviderError('boom', 500)
		);
		const locals = await actAs(tp, admin.id);
		// The server refuses the removal either way (409); an unexplained lock is worse.
		expect((await runLoad(locals, admin.id)).soleInstanceAdmin).toBe(false);
	});
});
