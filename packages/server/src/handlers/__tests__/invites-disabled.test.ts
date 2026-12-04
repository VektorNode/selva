/**
 * A provider whose directory decides who has an account (`allowsInvites: false`) refuses new
 * and resent invites, but still lists and revokes the ones made before.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import { seedAcme, actAs, callHandler } from '../../testing/index.js';
import { createInvite, listInvites, resendInvite, revokeInvite } from '../invites.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

const BODY = { email: 'newhire@acme.test', orgRole: 'member', permissions: [] };

function turnInvitesOff(h: HandlerHarness) {
	(h.config.auth as { allowsInvites?: boolean }).allowsInvites = false;
}

describe('invites with allowsInvites: false', () => {
	it('refuses a new invite', async () => {
		tp = await freshHarness();
		const { alice, acme } = await seedAcme(tp);
		turnInvitesOff(tp);
		const res = await callHandler(createInvite, {
			locals: await actAs(tp, alice.id),
			params: { orgId: acme.id },
			body: BODY
		});
		expect(res.status).toBe(409);
		const listed = await callHandler(listInvites, {
			locals: await actAs(tp, alice.id),
			params: { orgId: acme.id }
		});
		expect((listed.json as { items: unknown[] }).items).toHaveLength(0);
	});

	it('refuses a resend, but lists and revokes an older invite', async () => {
		tp = await freshHarness();
		const { alice, acme } = await seedAcme(tp);
		const locals = await actAs(tp, alice.id);
		const minted = await callHandler(createInvite, {
			locals,
			params: { orgId: acme.id },
			body: BODY
		});
		expect(minted.status).toBe(201);
		const { id } = minted.json as { id: string };
		turnInvitesOff(tp);

		const resent = await callHandler(resendInvite, { locals, params: { orgId: acme.id, id } });
		expect(resent.status).toBe(409);

		const listed = await callHandler(listInvites, { locals, params: { orgId: acme.id } });
		expect((listed.json as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([id]);

		const revoked = await callHandler(revokeInvite, { locals, params: { orgId: acme.id, id } });
		expect(revoked.status).toBe(204);
	});

	it('mints as before when the provider does not set the field', async () => {
		tp = await freshHarness();
		const { alice, acme } = await seedAcme(tp);
		expect(tp.config.auth.allowsInvites).toBeUndefined();
		const res = await callHandler(createInvite, {
			locals: await actAs(tp, alice.id),
			params: { orgId: acme.id },
			body: BODY
		});
		expect(res.status).toBe(201);
	});
});
