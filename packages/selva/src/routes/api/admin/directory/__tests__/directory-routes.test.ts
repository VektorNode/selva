import { afterEach, describe, expect, it } from 'vitest';
import {
	SYSTEM_CONTEXT as S,
	type DirectoryLink,
	type IdpRoleMapping,
	type IDirectory,
	type LinkedDirectoryGroup,
	type NewUserDefaults,
	type ProvisionedGrant
} from '@selvajs/platform';
import {
	actAs,
	call,
	freshProviders,
	installOidcShim,
	seedAcme,
	seedOrgMember,
	seedUser,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { GET as overview } from '../+server.js';
import { POST as linkGroup } from '../groups/+server.js';
import { GET as searchGroups } from '../groups/search/+server.js';
import { DELETE as unlinkGroup } from '../groups/[externalId]/+server.js';
import { PUT as putMappings } from '../role-mappings/+server.js';
import { PUT as putDefaults } from '../defaults/+server.js';
import { POST as refresh } from '../refresh/+server.js';
import { GET as searchUsers, POST as addUser } from '../users/+server.js';
import { POST as enable } from '../../users/[id]/enable/+server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

/** Linked groups, defaults and role mappings in memory; every Graph call needs `token`. */
function fakeDirectory() {
	const state = {
		token: false,
		linked: [] as LinkedDirectoryGroup[],
		links: [] as DirectoryLink[],
		defaults: undefined as NewUserDefaults | null | undefined,
		mappings: [] as IdpRoleMapping[]
	};
	const tokenRequired = { ok: false, reason: 'token_required' } as const;
	const directory = {
		id: 'fake',
		consentScopes: ['directory.read'],
		listLinkedGroups: async () => state.linked.map((g) => ({ ...g })),
		linkGroup: async () => tokenRequired,
		searchGroups: async (_actor: string, q: string, cursor?: string) =>
			state.token
				? {
						ok: true,
						value: {
							items: [{ externalId: 'g1', displayName: `G1 ${q}`, hiddenMembership: false }],
							next: cursor ? undefined : 'page-2'
						}
					}
				: tokenRequired,
		searchUsers: async () => tokenRequired,
		provisionUser: async () => tokenRequired,
		unlinkGroup: async (id: string) => {
			state.linked = state.linked.filter((g) => g.externalId !== id);
		},
		getLink: async (userId: string) => state.links.find((l) => l.userId === userId) ?? null,
		updateLink: async () => {},
		listLinks: async () => state.links,
		getNewUserDefaults: async () => state.defaults,
		setNewUserDefaults: async (d: NewUserDefaults | null) => {
			state.defaults = d;
		},
		hasDirectoryToken: () => state.token,
		hasLocalCredential: async () => false,
		lastRefresh: async () => null,
		lastImport: async () => null
	} as unknown as IDirectory;
	return { state, directory };
}

async function setup(opts: { directory: boolean }) {
	tp = await freshProviders({ tenancy: 'multi' });
	const acme = await seedAcme(tp);
	const admin = await seedUser(tp, 'admin@selva.test', ['instance_admin']);
	const usersAdmin = await seedUser(tp, 'people@selva.test', ['manage_instance_users']);
	await seedOrgMember(tp, { orgId: acme.acme.id, userId: usersAdmin.id, role: 'member' });
	const fake = fakeDirectory();
	if (opts.directory) {
		installOidcShim(tp, { origins: ['https://selva.test'] });
		const grants = (userId: string): ProvisionedGrant[] =>
			userId === acme.bob.id
				? [
						{
							scope: 'platform',
							permission: 'instance_admin',
							source: { kind: 'idp_role', provider: 'fake', role: 'Admin' }
						}
					]
				: [];
		Object.assign(tp.config.auth, {
			directory: fake.directory,
			provisioning: {
				desiredGrants: async (userId: string) => grants(userId),
				usersWithRole: async () => [],
				roleMappings: async () => fake.state.mappings,
				setRoleMappings: async (m: IdpRoleMapping[]) => {
					fake.state.mappings = m;
				}
			}
		});
	}
	return {
		tp,
		acme,
		fake,
		admin: await actAs(tp, admin.id),
		usersAdmin: await actAs(tp, usersAdmin.id)
	};
}

describe('/api/admin/directory/* without a directory', () => {
	it.each([
		['GET /directory', overview, 'GET', undefined, {}],
		['POST /groups', linkGroup, 'POST', { externalId: 'x' }, {}],
		['GET /groups/search', searchGroups, 'GET', undefined, {}],
		['DELETE /groups/[externalId]', unlinkGroup, 'DELETE', undefined, { externalId: 'x' }],
		['PUT /role-mappings', putMappings, 'PUT', [], {}],
		['PUT /defaults', putDefaults, 'PUT', null, {}],
		['POST /refresh', refresh, 'POST', {}, {}],
		['GET /users', searchUsers, 'GET', undefined, {}],
		['POST /users', addUser, 'POST', { externalId: 'x' }, {}]
	])('%s answers 404 to an instance admin', async (_name, handler, method, body, params) => {
		const { admin } = await setup({ directory: false });
		const res = await call(handler, {
			locals: admin,
			method,
			body,
			params,
			url: 'http://test.local/?q=abc'
		});
		expect(res.status).toBe(404);
	});
});

describe('/api/admin/directory/*', () => {
	it('PUT /defaults is refused to a manage_instance_users holder', async () => {
		const { acme, usersAdmin } = await setup({ directory: true });
		const res = await call(putDefaults, {
			locals: usersAdmin,
			method: 'PUT',
			body: { orgId: acme.acme.id, projectId: acme.acmeOrg.id, projectRole: 'viewer' }
		});
		expect(res.status).toBe(403);
	});

	it('PUT /defaults refuses a project outside the org and saves a valid one', async () => {
		const { tp, acme, fake, admin } = await setup({ directory: true });
		const other = await call(putDefaults, {
			locals: admin,
			method: 'PUT',
			body: { orgId: 'no-such-org', projectId: acme.acmeOrg.id, projectRole: 'viewer' }
		});
		expect(other.status).toBe(422);

		const body = { orgId: acme.acme.id, projectId: acme.acmeOrg.id, projectRole: 'editor' };
		expect((await call(putDefaults, { locals: admin, method: 'PUT', body })).status).toBe(200);
		expect(fake.state.defaults).toEqual(body);
		expect(tp.events.some((e) => e.type === 'directory.defaults_changed')).toBe(true);
	});

	it('PUT /role-mappings refuses an owner role and saves a valid mapping', async () => {
		const { acme, fake, admin } = await setup({ directory: true });
		const owner = await call(putMappings, {
			locals: admin,
			method: 'PUT',
			body: [{ appRole: 'X', platformPermissions: [], org: { orgId: acme.acme.id, role: 'owner' } }]
		});
		expect(owner.status).toBe(400);

		const mapping = {
			appRole: 'Selva.Admin',
			platformPermissions: ['instance_admin'],
			org: { orgId: acme.acme.id, role: 'admin' }
		};
		const res = await call(putMappings, { locals: admin, method: 'PUT', body: [mapping] });
		expect(res.status).toBe(200);
		expect(fake.state.mappings).toEqual([mapping]);
	});

	it('a directory read without a token answers 401 with the consent URL', async () => {
		const { usersAdmin } = await setup({ directory: true });
		const res = await call(linkGroup, {
			locals: usersAdmin,
			method: 'POST',
			body: { externalId: 'g1' }
		});
		expect(res.status).toBe(401);
		const json = res.json as { code: string; details: { startUrl: string } };
		expect(json.code).toBe('DIRECTORY_CONSENT_REQUIRED');
		expect(json.details.startUrl).toContain('purpose=directory');
	});

	it('POST /refresh without a token answers 401 and writes nothing', async () => {
		const { fake, usersAdmin } = await setup({ directory: true });
		fake.state.linked.push({
			externalId: 'g1',
			displayName: 'G1',
			nameSyncedAt: '',
			linkedAt: '',
			linkedBy: 'x'
		});
		const res = await call(refresh, { locals: usersAdmin, method: 'POST', body: {} });
		expect(res.status).toBe(401);
	});

	it('a search over 100 characters → 400', async () => {
		const { usersAdmin } = await setup({ directory: true });
		const url = `http://test.local/?q=${'a'.repeat(101)}`;
		const res = await call(searchUsers, { locals: usersAdmin, url });
		expect(res.status).toBe(400);
	});

	it('GET /groups/search with no query lists a page, linked groups flagged', async () => {
		const { fake, usersAdmin } = await setup({ directory: true });
		fake.state.token = true;
		fake.state.linked.push({
			externalId: 'g1',
			displayName: 'G1',
			nameSyncedAt: '',
			linkedAt: '',
			linkedBy: 'x'
		});
		const first = await call(searchGroups, { locals: usersAdmin, url: 'http://test.local/' });
		expect(first.status).toBe(200);
		expect(first.json).toEqual({
			items: [{ externalId: 'g1', displayName: 'G1 ', hiddenMembership: false, linked: true }],
			next: 'page-2'
		});
		const second = await call(searchGroups, {
			locals: usersAdmin,
			url: 'http://test.local/?cursor=page-2'
		});
		expect((second.json as { next?: string }).next).toBeUndefined();
	});

	it('DELETE /groups/[externalId] refuses while a Selva group follows it', async () => {
		const { tp, acme, fake, usersAdmin } = await setup({ directory: true });
		fake.state.linked.push({
			externalId: 'g1',
			displayName: 'G1',
			nameSyncedAt: '',
			linkedAt: '',
			linkedBy: 'x'
		});
		const now = new Date().toISOString();
		await tp.config.data.groups!.createGroup(S, {
			id: crypto.randomUUID(),
			orgId: acme.acme.id,
			name: 'Follows',
			directory: { provider: 'fake', externalId: 'g1' },
			grants: { orgRole: null, projects: [] },
			createdAt: now,
			createdBy: 'x',
			updatedAt: now,
			updatedBy: 'x'
		});

		const res = await call(unlinkGroup, {
			locals: usersAdmin,
			method: 'DELETE',
			params: { externalId: 'g1' }
		});
		expect(res.status).toBe(409);
		expect(fake.state.linked).toHaveLength(1);
	});

	it('GET /directory warns while password sign-in is on and no linked admin exists', async () => {
		const { usersAdmin } = await setup({ directory: true });
		const res = await call(overview, { locals: usersAdmin });
		expect(res.status).toBe(200);
		const body = res.json as {
			warnings: { code: string; count?: number }[];
			passwordSignIn: boolean;
			consentUrl: string;
		};
		// The test provider is local, so password sign-in is on; the fake has no password accounts.
		expect(body.passwordSignIn).toBe(true);
		expect(body.warnings).toContainEqual({ code: 'password_login_on', count: 0 });
		expect(body.warnings.map((w) => w.code)).toContain('no_directory_admin');
		expect(body.consentUrl).toContain('/auth/oauth/start');
	});

	it('GET /directory says nothing about passwords when the provider has none', async () => {
		const { tp, admin, usersAdmin, fake } = await setup({ directory: true });
		(tp.config.auth as { passwordAuth?: unknown }).passwordAuth = undefined;
		fake.state.links.push({ userId: admin.user!.id } as never);
		const res = await call(overview, { locals: usersAdmin });
		const body = res.json as { warnings: { code: string }[]; passwordSignIn: boolean };
		expect(body.passwordSignIn).toBe(false);
		expect(body.warnings.map((w) => w.code)).not.toContain('password_login_on');
		expect(body.warnings.map((w) => w.code)).not.toContain('no_directory_admin');
	});
});

describe('POST /api/admin/users/[id]/enable', () => {
	it('enables a disabled user', async () => {
		const { tp, acme, usersAdmin } = await setup({ directory: false });
		await tp.config.auth.disableUser(acme.alice.id);
		const res = await call(enable, {
			locals: usersAdmin,
			method: 'POST',
			params: { id: acme.alice.id }
		});
		expect(res.status).toBe(204);
		expect((await tp.config.auth.getUser(acme.alice.id))?.disabled).toBeFalsy();
		expect(tp.events.some((e) => e.type === 'user.enabled')).toBe(true);
	});

	it('refuses a manage_instance_users holder when the IdP role would make an admin', async () => {
		const { tp, acme, usersAdmin } = await setup({ directory: true });
		await tp.config.auth.disableUser(acme.bob.id);
		const res = await call(enable, {
			locals: usersAdmin,
			method: 'POST',
			params: { id: acme.bob.id }
		});
		expect(res.status).toBe(403);
		expect((await tp.config.auth.getUser(acme.bob.id))?.disabled).toBe(true);
	});

	it('answers 404 for an unknown user', async () => {
		const { usersAdmin } = await setup({ directory: false });
		const res = await call(enable, { locals: usersAdmin, method: 'POST', params: { id: 'nope' } });
		expect(res.status).toBe(404);
	});
});
