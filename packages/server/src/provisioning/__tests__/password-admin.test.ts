import { afterEach, describe, expect, it } from 'vitest';
import { SYSTEM_CONTEXT as S, ProviderError, listAll } from '@selvajs/platform';
import { verifyPasswordHash, type LocalAuthProvider } from '@selvajs/local-provider';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import { seedOrg, seedUser } from '../../testing/index.js';
import { createPasswordAdmin } from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

async function setup() {
	tp = await freshHarness();
	const founder = await seedUser(tp, 'founder@selva.test');
	const org = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: founder.id });
	const users = (tp.config.auth as LocalAuthProvider).userStore!;
	return { tp, org, users, deps: { users, data: tp.config.data } };
}

describe('createPasswordAdmin', () => {
	it('creates a password account that is instance_admin and owner of the only org', async () => {
		const { tp, org, users, deps } = await setup();

		const outcome = await createPasswordAdmin(deps, {
			email: 'rescue@selva.test',
			password: 'correct horse'
		});

		expect(outcome).toMatchObject({ kind: 'ok', orgId: org.id });
		if (outcome.kind !== 'ok') return;
		const stored = await users.findById(outcome.userId);
		expect(await verifyPasswordHash('correct horse', stored!.passwordHash!)).toBe(true);
		expect(await tp.config.data.permissions.getFor(S, outcome.userId)).toContain('instance_admin');
		expect((await tp.config.data.orgs.getOrgMember(S, org.id, outcome.userId))?.role).toBe('owner');
	});

	it('refuses an address that exists and writes nothing', async () => {
		const { tp, org, deps } = await setup();
		await deps.users.createUser('rescue@selva.test', 'first password');
		const membersBefore = await listAll((p) => tp.config.data.orgs.listOrgMembers(S, org.id, p));

		await expect(
			createPasswordAdmin(deps, { email: 'Rescue@selva.test', password: 'other password' })
		).rejects.toSatisfy((e) => e instanceof ProviderError && e.statusCode === 409);
		expect(await listAll((p) => tp.config.data.orgs.listOrgMembers(S, org.id, p))).toHaveLength(
			membersBefore.length
		);
	});

	it('refuses several orgs without an orgId, before creating anyone', async () => {
		const { tp, users, deps } = await setup();
		const other = await seedUser(tp, 'other@selva.test');
		const second = await seedOrg(tp, { name: 'Beta', slug: 'beta', ownerId: other.id });

		const input = { email: 'rescue@selva.test', password: 'correct horse' };
		expect(await createPasswordAdmin(deps, input)).toEqual({ kind: 'org_required' });
		expect(await users.findByEmail('rescue@selva.test')).toBeNull();
		expect(await createPasswordAdmin(deps, { ...input, orgId: 'nope' })).toEqual({
			kind: 'org_not_found'
		});

		const ok = await createPasswordAdmin(deps, { ...input, orgId: second.id });
		expect(ok).toMatchObject({ kind: 'ok', orgId: second.id });
	});
});
