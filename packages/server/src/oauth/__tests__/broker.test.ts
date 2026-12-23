import { describe, it, expect, vi } from 'vitest';
import type {
	BearerClientKind,
	BearerResult,
	BrokeredTokens,
	BrokerFailure,
	DirectoryResult,
	IBearerAuth,
	PlatformPermission,
	VerifiedBearer
} from '@selvajs/platform';
import { silentLog } from '../../testing/index.js';
import {
	admitUser,
	createIssuedTokenList,
	createOAuthBroker,
	groupReadDue,
	type BrokerDeps
} from '../index.js';

const USER = 'u1';

interface World {
	roles: string[];
	storedRoles: string[];
	permissions: PlatformPermission[];
	/** Hand grants: the reconcile never removes these. */
	handGranted: PlatformPermission[];
	disabled: boolean;
	managed: boolean | null;
	linkedGroups: string[];
	memberOf: DirectoryResult<string[]>;
	refreshed: BearerResult<BrokeredTokens, BrokerFailure> | null;
}

function setup(patch: Partial<World> = {}) {
	const world: World = {
		roles: [],
		storedRoles: [],
		permissions: ['use_mcp'],
		handGranted: ['use_mcp'],
		disabled: false,
		managed: false,
		linkedGroups: ['g1'],
		memberOf: { ok: true, value: ['g1'] },
		refreshed: null,
		...patch
	};
	let uti = 0;
	const bearerFor = (userId = USER): VerifiedBearer => ({
		userId,
		kinds: ['mcp'],
		tokenId: `entra:t${++uti}`,
		expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
		roles: [...world.roles]
	});
	const refresh = vi.fn(
		async (
			_rt: string,
			_kind: BearerClientKind,
			_opts?: { forDirectory?: boolean }
		): Promise<BearerResult<BrokeredTokens, BrokerFailure>> =>
			world.refreshed ?? {
				ok: true,
				value: {
					accessToken: 'at',
					expiresIn: 3600,
					refreshToken: `rt-${uti + 1}`,
					bearer: bearerFor()
				}
			}
	);
	const bearer = { id: 'entra', refresh } as unknown as IBearerAuth;
	const memberOf = vi.fn(async () => world.memberOf);
	const syncDirectoryGroups = vi.fn(async () => {});
	const touchLastLogin = vi.fn(async () => {});
	// Role-sourced permissions follow the stored roles, as the real reconcile does.
	const reconcile = vi.fn(async () => {
		const fromRoles: PlatformPermission[] = world.storedRoles.includes('Selva.McpUser')
			? ['use_mcp']
			: [];
		world.permissions = [...new Set([...world.handGranted, ...fromRoles])];
	});
	const deps: BrokerDeps = {
		bearer,
		issued: createIssuedTokenList(),
		auth: {
			getUser: async (id) =>
				id === USER ? { id, email: 'u@x.test', disabled: world.disabled } : null,
			touchLastLogin
		},
		permissions: { getFor: async () => [...world.permissions] },
		provisioning: {
			recordRoles: async (_id, roles) => {
				const changed = [...roles].sort().join() !== [...world.storedRoles].sort().join();
				world.storedRoles = [...roles];
				return changed;
			}
		},
		directory: {
			getLink: async () =>
				world.managed === null
					? null
					: {
							userId: USER,
							externalId: 'oid',
							kind: 'member',
							managed: world.managed,
							disabledByDirectory: false
						},
			memberOf
		},
		linkedGroupIds: async () => world.linkedGroups,
		syncDirectoryGroups,
		reconcile,
		log: silentLog
	};
	return {
		world,
		deps,
		bearerFor,
		refresh,
		memberOf,
		syncDirectoryGroups,
		reconcile,
		touchLastLogin
	};
}

const redeemInput = { clientId: 'dcr_x', kind: 'mcp' as const, userId: USER, refreshToken: 'rt-0' };

describe('admitUser', () => {
	it('reconciles once when the roles changed, and not when they didn’t', async () => {
		const s = setup({ roles: ['Selva.McpUser'] });
		await admitUser(s.deps, s.bearerFor(), 'mcp', { readGroups: false });
		await admitUser(s.deps, s.bearerFor(), 'mcp', { readGroups: false });
		expect(s.reconcile).toHaveBeenCalledTimes(1);
	});

	it('refuses a disabled user, and a user without the option', async () => {
		expect(
			await admitUser(setup({ disabled: true }).deps, setup().bearerFor(), 'mcp', {
				readGroups: false
			})
		).toEqual({ ok: false, reason: 'user_disabled' });

		const s = setup({ permissions: [], handGranted: [] });
		expect(await admitUser(s.deps, s.bearerFor(), 'mcp', { readGroups: false })).toEqual({
			ok: false,
			reason: 'not_allowed'
		});
		expect(await admitUser(s.deps, s.bearerFor(), 'grasshopper', { readGroups: false })).toEqual({
			ok: false,
			reason: 'not_allowed'
		});
	});

	it('admits an instance admin without the option', async () => {
		const s = setup({ permissions: ['instance_admin'], handGranted: ['instance_admin'] });
		expect(await admitUser(s.deps, s.bearerFor(), 'grasshopper', { readGroups: false })).toEqual({
			ok: true
		});
	});

	it('never reads groups with readGroups false', async () => {
		const s = setup({ managed: true });
		await admitUser(s.deps, s.bearerFor(), 'mcp', { readGroups: false });
		expect(s.memberOf).not.toHaveBeenCalled();
	});
});

describe('broker.redeem', () => {
	it('notes the token with its kind, client and a connection id stable across renewals', async () => {
		const s = setup();
		const broker = createOAuthBroker(s.deps);

		const first = await broker.redeem(redeemInput);
		expect(first.ok).toBe(true);
		const firstEntry = s.deps.issued.lookup('entra:t1');
		expect(firstEntry).toMatchObject({ kind: 'mcp', clientId: 'dcr_x', userId: USER });

		await broker.redeem(redeemInput);
		expect(s.deps.issued.lookup('entra:t2')?.connectionId).toBe(firstEntry?.connectionId);
	});

	it('withdrawing the role in Entra ends access at the next renewal', async () => {
		const s = setup({ roles: ['Selva.McpUser'], permissions: [], handGranted: [] });
		const broker = createOAuthBroker(s.deps);
		expect((await broker.redeem(redeemInput)).ok).toBe(true);

		s.world.roles = [];
		expect(await broker.redeem(redeemInput)).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(s.world.permissions).not.toContain('use_mcp');
	});

	it('keeps a hand-granted option through a token without roles', async () => {
		const s = setup({ roles: [], storedRoles: ['Other'] });
		expect((await createOAuthBroker(s.deps).redeem(redeemInput)).ok).toBe(true);
	});

	it('refuses a renewal that comes back for another user', async () => {
		const s = setup();
		s.world.refreshed = {
			ok: true,
			value: { accessToken: 'a', expiresIn: 1, refreshToken: 'r', bearer: s.bearerFor('u2') }
		};
		expect(await createOAuthBroker(s.deps).redeem(redeemInput)).toMatchObject({
			ok: false,
			error: 'invalid_grant'
		});
	});

	it('maps the IdP’s refusal to invalid_grant and an outage to temporarily_unavailable', async () => {
		const s = setup({ refreshed: { ok: false, reason: 'refused' } });
		expect(await createOAuthBroker(s.deps).redeem(redeemInput)).toMatchObject({
			error: 'invalid_grant'
		});
		s.world.refreshed = { ok: false, reason: 'unavailable' };
		expect(await createOAuthBroker(s.deps).redeem(redeemInput)).toMatchObject({
			error: 'temporarily_unavailable'
		});
	});

	it('never touches lastLoginAt', async () => {
		const s = setup();
		await createOAuthBroker(s.deps).redeem(redeemInput);
		expect(s.touchLastLogin).not.toHaveBeenCalled();
	});

	it('a managed user in no linked group is refused, and nobody is disabled', async () => {
		const s = setup({ managed: true, memberOf: { ok: true, value: [] } });
		expect(await createOAuthBroker(s.deps).redeem(redeemInput)).toMatchObject({
			error: 'invalid_grant'
		});
		expect(s.world.disabled).toBe(false);
	});

	it('a managed user in a linked group is admitted and their groups synced', async () => {
		const s = setup({ managed: true });
		expect((await createOAuthBroker(s.deps).redeem(redeemInput)).ok).toBe(true);
		expect(s.refresh).toHaveBeenCalledWith('rt-0', 'mcp', { forDirectory: true });
		expect(s.syncDirectoryGroups).toHaveBeenCalledWith(USER, { ok: true, value: ['g1'] });
	});

	it('a failed group read admits', async () => {
		const s = setup({ managed: true, memberOf: { ok: false, reason: 'unavailable' } });
		expect((await createOAuthBroker(s.deps).redeem(redeemInput)).ok).toBe(true);
		expect(s.syncDirectoryGroups).not.toHaveBeenCalled();
	});

	it('an unmanaged user is never read', async () => {
		const s = setup({ managed: false });
		await createOAuthBroker(s.deps).redeem(redeemInput);
		expect(s.refresh).toHaveBeenCalledWith('rt-0', 'mcp', { forDirectory: false });
		expect(s.memberOf).not.toHaveBeenCalled();
	});
});

describe('groupReadDue', () => {
	it('is false for an unmanaged link, no link, and with no group linked', async () => {
		expect(await groupReadDue(setup({ managed: false }).deps, USER)).toBe(false);
		expect(await groupReadDue(setup({ managed: null }).deps, USER)).toBe(false);
		expect(await groupReadDue(setup({ managed: true, linkedGroups: [] }).deps, USER)).toBe(false);
		expect(await groupReadDue(setup({ managed: true }).deps, USER)).toBe(true);
	});
});
