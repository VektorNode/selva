import { afterEach, describe, expect, it } from 'vitest';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import {
	freshProviders,
	seedAcme,
	actAs,
	call,
	grantPlatformPermissions,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { PATCH } from '../+server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

describe('PATCH /api/admin/users/[id]: role-sourced platform permissions', () => {
	async function world() {
		tp = await freshProviders();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await grantPlatformPermissions(tp, bob.id, ['manage_compute']);
		await tp.config.data.provenance!.put(SYSTEM_CONTEXT, {
			userId: bob.id,
			target: { kind: 'platform', permission: 'manage_compute' },
			baseline: null,
			sources: [{ source: { kind: 'idp_role', provider: 'entra', role: 'Selva.Compute' } }],
			updatedAt: new Date().toISOString()
		});
		return { alice, bob, aliceLocals: await actAs(tp, alice.id) };
	}

	it('refuses to drop a permission an IdP role grants, with 409 MANAGED_PERMISSION', async () => {
		const { bob, aliceLocals } = await world();

		const res = await call(PATCH, {
			locals: aliceLocals,
			params: { id: bob.id },
			body: { permissions: [] }
		});

		expect(res.status).toBe(409);
		expect(res.json).toMatchObject({
			code: 'MANAGED_PERMISSION',
			details: { sources: 'idp_role:entra:Selva.Compute' }
		});
		expect(await tp!.config.data.permissions.getFor(SYSTEM_CONTEXT, bob.id)).toEqual([
			'manage_compute'
		]);
	});

	it('still lets an admin add a permission by hand next to it', async () => {
		const { bob, aliceLocals } = await world();

		const res = await call(PATCH, {
			locals: aliceLocals,
			params: { id: bob.id },
			body: { permissions: ['manage_compute', 'manage_updates'] }
		});

		expect(res.status).toBe(204);
	});
});
