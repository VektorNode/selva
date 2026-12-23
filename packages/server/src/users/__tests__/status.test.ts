import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	SYSTEM_CONTEXT,
	type DirectoryLink,
	type IAuthProvider,
	type IDirectory,
	type ProvisionedGrant
} from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	grantPlatformPermissions,
	seedAcme,
	seedOrgMember,
	seedUser,
	silentLog
} from '../../testing/index.js';
import { disableUser, enableUser, type UserStatusDeps } from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

/** Just the link bookkeeping the cores touch. */
function fakeDirectory(links: DirectoryLink[]): IDirectory {
	return {
		id: 'fake',
		getLink: async (userId: string) => links.find((l) => l.userId === userId) ?? null,
		updateLink: async (userId: string, patch: Partial<DirectoryLink>) => {
			const link = links.find((l) => l.userId === userId);
			if (link) Object.assign(link, patch);
		}
	} as unknown as IDirectory;
}

function link(userId: string, patch: Partial<DirectoryLink> = {}): DirectoryLink {
	return {
		userId,
		externalId: crypto.randomUUID(),
		kind: 'member',
		managed: true,
		disabledByDirectory: false,
		...patch
	};
}

/** The harness's auth provider with an IdP role that maps to `instance_admin`. */
function withAdminRole(auth: IAuthProvider, userId: string): IAuthProvider {
	const grant: ProvisionedGrant = {
		scope: 'platform',
		permission: 'instance_admin',
		source: { kind: 'idp_role', provider: 'fake', role: 'Admin' }
	};
	return Object.assign(Object.create(auth) as IAuthProvider, {
		provisioning: {
			desiredGrants: async (id: string) => (id === userId ? [grant] : []),
			usersWithRole: async () => [userId]
		}
	});
}

function depsFor(h: HandlerHarness, extra: Partial<UserStatusDeps> = {}): UserStatusDeps {
	const { auth, data, events } = h.config;
	return {
		auth,
		permissions: data.permissions,
		orgs: data.orgs,
		apiTokens: data.apiTokens,
		events: events!,
		log: silentLog,
		...extra
	};
}

async function seedToken(h: HandlerHarness, userId: string, orgId: string): Promise<string> {
	const tokenHash = `hash-${crypto.randomUUID()}`;
	const now = new Date();
	await h.config.data.apiTokens!.create(SYSTEM_CONTEXT, {
		id: crypto.randomUUID(),
		userId,
		createdBy: userId,
		orgId,
		name: 'laptop',
		tokenHash,
		scopes: ['read:all'],
		createdAt: now.toISOString(),
		expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
		lastUsedAt: null,
		revokedAt: null
	});
	return tokenHash;
}

const disabled = async (h: HandlerHarness, id: string) => (await h.auth.findById(id))?.disabled;

describe('disableUser', () => {
	it('an admin disable revokes tokens, emits user.disabled and clears the directory flag', async () => {
		tp = await freshHarness();
		const { acme, alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const tokenHash = await seedToken(tp, bob.id, acme.id);
		const links = [link(bob.id, { disabledByDirectory: true })];
		const { ctx } = await actAs(tp, alice.id);

		const outcome = await disableUser(
			depsFor(tp, { directory: fakeDirectory(links) }),
			ctx,
			bob.id,
			{
				origin: 'admin'
			}
		);

		expect(outcome).toEqual({ kind: 'ok' });
		expect(await disabled(tp, bob.id)).toBe(true);
		expect(links[0].disabledByDirectory).toBe(false);
		const token = await tp.config.data.apiTokens!.getByTokenHash(SYSTEM_CONTEXT, tokenHash);
		expect(token?.revokedAt ?? 'gone').toBeTruthy();
		const types = tp.events.filter((e) => 'userId' in e && e.userId === bob.id).map((e) => e.type);
		expect(types).toContain('user.disabled');
		expect(types).not.toContain('user.disabled_by_directory');
	});

	it('a directory disable sets the flag and emits both events', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const links = [link(bob.id)];
		const { ctx } = await actAs(tp, alice.id);

		const outcome = await disableUser(
			depsFor(tp, { directory: fakeDirectory(links) }),
			ctx,
			bob.id,
			{
				origin: 'directory'
			}
		);

		expect(outcome).toEqual({ kind: 'ok' });
		expect(links[0].disabledByDirectory).toBe(true);
		const types = tp.events.map((e) => e.type);
		expect(types).toContain('user.disabled');
		expect(types).toContain('user.disabled_by_directory');
	});

	it('refuses an admin target to an actor without instance_admin, writing nothing', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['manage_instance_users']);
		await grantPlatformPermissions(tp, bob.id, ['instance_admin']);
		const { ctx } = await actAs(tp, alice.id);

		expect(await disableUser(depsFor(tp), ctx, bob.id, { origin: 'directory' })).toEqual({
			kind: 'admin_target'
		});
		expect(await disabled(tp, bob.id)).toBeFalsy();
		expect(await tp.config.data.permissions.getFor(SYSTEM_CONTEXT, bob.id)).toEqual([
			'instance_admin'
		]);
	});

	it('refuses the last instance admin without a write', async () => {
		tp = await freshHarness();
		const { alice } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const { ctx } = await actAs(tp, alice.id);

		expect(await disableUser(depsFor(tp), ctx, alice.id, { origin: 'admin' })).toEqual({
			kind: 'last_admin'
		});
		expect(await disabled(tp, alice.id)).toBeFalsy();
	});

	it('refuses an org’s only owner without a write', async () => {
		tp = await freshHarness();
		const { acme, alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await seedOrgMember(tp, { orgId: acme.id, userId: bob.id, role: 'owner' });
		const { ctx } = await actAs(tp, alice.id);

		expect(await disableUser(depsFor(tp), ctx, bob.id, { origin: 'admin' })).toEqual({
			kind: 'sole_owner',
			orgId: acme.id,
			orgName: 'Acme'
		});
		expect(await disabled(tp, bob.id)).toBeFalsy();
	});

	it('restores the admin’s permissions when the provider’s disable fails', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await grantPlatformPermissions(tp, bob.id, ['instance_admin', 'manage_compute']);
		vi.spyOn(tp.config.auth, 'disableUser').mockRejectedValueOnce(new Error('disk full'));
		const { ctx } = await actAs(tp, alice.id);

		await expect(disableUser(depsFor(tp), ctx, bob.id, { origin: 'admin' })).rejects.toThrow(
			'disk full'
		);
		expect(await tp.config.data.permissions.getFor(SYSTEM_CONTEXT, bob.id)).toEqual([
			'instance_admin',
			'manage_compute'
		]);
	});
});

describe('enableUser', () => {
	it('lifts the disable, clears the directory flag, emits user.enabled and reconciles', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await tp.config.auth.disableUser(bob.id);
		const links = [link(bob.id, { disabledByDirectory: true })];
		const reconcile = vi.fn(async () => {});
		const { ctx } = await actAs(tp, alice.id);

		const outcome = await enableUser(
			depsFor(tp, { directory: fakeDirectory(links), reconcile }),
			ctx,
			bob.id,
			{ origin: 'admin' }
		);

		expect(outcome).toEqual({ kind: 'ok' });
		expect(await disabled(tp, bob.id)).toBe(false);
		expect(links[0].disabledByDirectory).toBe(false);
		expect(reconcile).toHaveBeenCalledWith(bob.id);
		expect(tp.events.map((e) => e.type)).toContain('user.enabled');
	});

	it('refuses a manage_instance_users actor when the IdP role grants a platform permission', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['manage_instance_users']);
		await tp.config.auth.disableUser(bob.id);
		const reconcile = vi.fn(async () => {});
		const { ctx } = await actAs(tp, alice.id);
		const deps = depsFor(tp, { auth: withAdminRole(tp.config.auth, bob.id), reconcile });

		expect(await enableUser(deps, ctx, bob.id, { origin: 'admin' })).toEqual({
			kind: 'admin_target'
		});
		expect(await disabled(tp, bob.id)).toBe(true);
		expect(reconcile).not.toHaveBeenCalled();

		// A sign-in re-enables as system.
		expect(await enableUser(deps, SYSTEM_CONTEXT, bob.id, { origin: 'directory' })).toEqual({
			kind: 'ok'
		});
		expect(await disabled(tp, bob.id)).toBe(false);
	});

	it('leaves a hand-set instance_admin revoked by the disable gone', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await grantPlatformPermissions(tp, bob.id, ['instance_admin']);
		const { ctx } = await actAs(tp, alice.id);
		await disableUser(depsFor(tp), ctx, bob.id, { origin: 'admin' });

		await enableUser(depsFor(tp), ctx, bob.id, { origin: 'admin' });

		expect(await tp.config.data.permissions.getFor(SYSTEM_CONTEXT, bob.id)).toEqual([]);
	});

	it('is not_supported without enableUser on the provider, and not_found for nobody', async () => {
		tp = await freshHarness();
		const { alice } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const { ctx } = await actAs(tp, alice.id);
		const noEnable = Object.assign(Object.create(tp.config.auth) as IAuthProvider, {
			enableUser: undefined
		});

		expect(
			await enableUser(depsFor(tp, { auth: noEnable }), ctx, alice.id, { origin: 'admin' })
		).toEqual({ kind: 'not_supported' });
		const nobody = (await seedUser(tp, 'gone@acme.test')).id;
		await tp.config.auth.deleteUser(nobody);
		expect(await enableUser(depsFor(tp), ctx, nobody, { origin: 'admin' })).toEqual({
			kind: 'not_found'
		});
	});
});
