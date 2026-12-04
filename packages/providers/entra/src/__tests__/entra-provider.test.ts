import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ILogger } from '@selvajs/platform';
import { EntraAuthProvider, callbackUrls } from '../EntraAuthProvider.js';
import {
	CLIENT,
	DIRECTORY_SCOPES,
	FakeEntra,
	HMAC,
	REDIRECT,
	TENANT,
	newProvider,
	signIn,
	tempDataPath
} from './fake-entra.js';

let dataPath: string;
let fake: FakeEntra;
let provider: EntraAuthProvider;

beforeEach(async () => {
	dataPath = await tempDataPath();
	fake = new FakeEntra();
	provider = newProvider(fake, dataPath);
});

afterEach(async () => {
	await fs.rm(dataPath, { recursive: true, force: true });
});

function member(upn = `m-${crypto.randomUUID().slice(0, 6)}@tenant.example.test`) {
	return fake.addUser({
		externalId: crypto.randomUUID(),
		displayName: 'Member',
		username: upn,
		acct: 0
	});
}

function guest(upn: string, email?: string) {
	return fake.addUser({
		externalId: crypto.randomUUID(),
		displayName: 'Guest',
		username: upn,
		acct: 1,
		...(email ? { email } : {})
	});
}

describe('first sign-in', () => {
	it('creates a passwordless user, links it, and reports a member as verified', async () => {
		const m = member();
		const result = await signIn(provider, fake, m.externalId);

		expect(result).toMatchObject({ created: true, emailVerified: true });
		expect(result!.user.email).toBe(m.username);
		expect(result!.user.metadata).toEqual({ displayName: 'Member' });
		expect((await provider.userStore.findById(result!.user.id))?.passwordHash).toBeNull();
		expect(await provider.verifyToken(result!.sessionToken)).toMatchObject({ id: result!.user.id });
		expect(await provider.directory.getLink(result!.user.id)).toMatchObject({ kind: 'member' });

		const again = await signIn(provider, fake, m.externalId);
		expect(again).toMatchObject({ created: false, user: { id: result!.user.id } });
	});

	it('auto-links a member to a passwordless, unlinked account with their UPN', async () => {
		const m = member('Hans.Dampf@tenant.example.test');
		const existing = await provider.createUser('hans.dampf@tenant.example.test');

		const result = await signIn(provider, fake, m.externalId);

		expect(result).toMatchObject({ created: false, user: { id: existing.id } });
	});

	it('refuses a member whose UPN belongs to a password account', async () => {
		const m = member('owner@tenant.example.test');
		await provider.userStore.createUser('owner@tenant.example.test', 'pass12345678');
		const warn = vi.fn();
		provider = new EntraAuthProvider({
			tenantId: TENANT,
			clientId: CLIENT,
			clientSecret: 's',
			redirectUris: [REDIRECT],
			hmacSecret: HMAC,
			dataPath,
			fetch: fake.fetch,
			logger: { warn } as unknown as ILogger
		});

		expect(await signIn(provider, fake, m.externalId)).toBeNull();
		expect(warn).toHaveBeenCalledWith(
			'Entra sign-in refused',
			expect.objectContaining({ oid: m.externalId, reason: 'email_taken' })
		);
	});

	it('never auto-links a guest, and reports their email as unverified', async () => {
		const g = guest('guest_partner.example#EXT#@tenant.example.test', 'guest@partner.example');
		await provider.createUser('guest_partner.example#EXT#@tenant.example.test');

		const result = await signIn(provider, fake, g.externalId);

		expect(result).toMatchObject({ created: true, emailVerified: false });
		expect(result!.user.email).toBe('guest@partner.example');
	});

	it('treats a missing acct claim as a guest', async () => {
		const noAcct = fake.addUser({
			externalId: crypto.randomUUID(),
			displayName: 'No acct',
			username: 'noacct@tenant.example.test'
		});
		expect(await signIn(provider, fake, noAcct.externalId)).toMatchObject({
			emailVerified: false
		});
	});

	it('links an imported user through the pending UPN; a guest with that name does not', async () => {
		const imported = await provider.userStore.importUser({
			id: crypto.randomUUID(),
			email: 'imported@tenant.example.test',
			createdAt: '2025-01-01T00:00:00.000Z'
		});
		await provider.linkStore.addPending({
			userId: imported.id,
			upn: 'Imported@tenant.example.test',
			createdAt: ''
		});

		const g = guest('imported@tenant.example.test', 'other@partner.example');
		const asGuest = await signIn(provider, fake, g.externalId);
		expect(asGuest!.user.id).not.toBe(imported.id);

		const m = member('imported@tenant.example.test');
		expect((await signIn(provider, fake, m.externalId))!.user.id).toBe(imported.id);
		expect(await provider.linkStore.pendingByUpn('imported@tenant.example.test')).toBeNull();
	});

	it('two exchanges for one new account at once make one user and one link', async () => {
		const m = member();
		const [a, b] = await Promise.all([
			signIn(provider, fake, m.externalId),
			signIn(provider, fake, m.externalId)
		]);
		expect(a!.user.id).toBe(b!.user.id);
		expect(await provider.linkStore.all()).toHaveLength(1);
		expect(await provider.userStore.listUsers()).toHaveLength(1);
	});
});

describe('ID token checks', () => {
	const cases: [string, Record<string, unknown>][] = [
		['another tenant', { tid: '00000000-0000-0000-0000-000000000000' }],
		['another audience', { aud: 'someone-else' }],
		['an expired token', { exp: Math.floor(Date.now() / 1000) - 3600 }],
		['another issuer', { iss: 'https://login.microsoftonline.com/common/v2.0' }]
	];
	for (const [label, claims] of cases) {
		it(`refuses ${label}`, async () => {
			const m = member();
			expect(await signIn(provider, fake, m.externalId, { claims })).toBeNull();
		});
	}

	it('refuses a nonce the cookie didn’t carry', async () => {
		const m = member();
		const code = fake.issueCode(m.externalId, 'issued-nonce');
		expect(
			await provider.oauth.exchangeOAuthCode(code, {
				codeVerifier: 'v',
				nonce: 'other-nonce',
				redirectUri: REDIRECT
			})
		).toBeNull();
	});

	it('refuses a redirect URI that is not the instance’s', async () => {
		const m = member();
		const code = fake.issueCode(m.externalId, 'n');
		expect(
			await provider.oauth.exchangeOAuthCode(code, {
				codeVerifier: 'v',
				nonce: 'n',
				redirectUri: 'https://evil.example/auth/oauth/callback'
			})
		).toBeNull();
		await expect(
			provider.oauth.getOAuthAuthorizationUrl('azure', '/', {
				state: 's',
				nonce: 'n',
				codeChallenge: 'c',
				redirectUri: 'https://evil.example/auth/oauth/callback'
			})
		).rejects.toThrow();
	});

	it('logs Entra’s error and codes, never its description', async () => {
		const warn = vi.fn();
		provider = new EntraAuthProvider({
			tenantId: TENANT,
			clientId: CLIENT,
			clientSecret: 's',
			redirectUris: [REDIRECT],
			hmacSecret: HMAC,
			dataPath,
			fetch: fake.fetch,
			logger: { warn } as unknown as ILogger
		});
		await provider.oauth.exchangeOAuthCode('never-issued', {
			codeVerifier: 'v',
			nonce: 'n',
			redirectUri: REDIRECT
		});
		expect(warn).toHaveBeenCalledWith('Entra refused the code exchange', {
			component: 'entra',
			error: 'invalid_grant',
			error_codes: [70008]
		});
		expect(JSON.stringify(warn.mock.calls)).not.toContain('upn@x');
	});
});

describe('claims the provider keeps', () => {
	it('stores missing roles as none, and present ones as given', async () => {
		const m = member();
		const first = await signIn(provider, fake, m.externalId);
		expect((await provider.linkStore.byUserId(first!.user.id))?.roles).toEqual([]);

		await signIn(provider, fake, m.externalId, { claims: { roles: ['Selva.Admin'] } });
		expect((await provider.linkStore.byUserId(first!.user.id))?.roles).toEqual(['Selva.Admin']);
		expect(await provider.provisioning.usersWithRole('Selva.Admin')).toEqual([first!.user.id]);
	});

	it('follows a renamed member’s UPN, and keeps the old address while another holds it', async () => {
		const m = member('old@tenant.example.test');
		const first = await signIn(provider, fake, m.externalId);
		m.username = 'new@tenant.example.test';
		await signIn(provider, fake, m.externalId);
		expect((await provider.getUser(first!.user.id))?.email).toBe('new@tenant.example.test');

		await provider.userStore.createUser('taken@tenant.example.test', 'pass12345678');
		m.username = 'taken@tenant.example.test';
		const third = await signIn(provider, fake, m.externalId);
		expect(third).not.toBeNull();
		expect((await provider.getUser(first!.user.id))?.email).toBe('new@tenant.example.test');
	});
});

describe('Graph tokens', () => {
	it('a plain sign-in leaves no directory token; the directory round trip does', async () => {
		const m = member();
		const result = await signIn(provider, fake, m.externalId);
		expect(provider.directory.hasDirectoryToken(result!.user.id)).toBe(false);

		await signIn(provider, fake, m.externalId, { extraScopes: DIRECTORY_SCOPES });
		expect(provider.directory.hasDirectoryToken(result!.user.id)).toBe(true);
	});

	it('writes no token to disk after a full flow', async () => {
		const m = member();
		const group = { externalId: crypto.randomUUID(), displayName: 'G', members: [m.externalId] };
		fake.addGroup(group);
		const result = await signIn(provider, fake, m.externalId, { extraScopes: DIRECTORY_SCOPES });
		await provider.directory.linkGroup(result!.user.id, group.externalId);
		await signIn(provider, fake, m.externalId);
		await provider.directory.memberOf(result!.user.id, [group.externalId]);

		const files = await fs.readdir(dataPath);
		const text = (
			await Promise.all(files.map((f) => fs.readFile(path.join(dataPath, f), 'utf-8')))
		).join('\n');
		expect(fake.issuedTokens.length).toBeGreaterThan(0);
		for (const token of fake.issuedTokens) expect(text).not.toContain(token);
		expect(text).not.toMatch(/eyJ[\w-]+\.[\w-]+\./);
	});
});

describe('startup', () => {
	const env = (extra: Record<string, string> = {}) => ({
		DATA_PATH: dataPath,
		SELVA_HMAC_KEY: HMAC,
		ENTRA_TENANT_ID: TENANT,
		ENTRA_CLIENT_ID: CLIENT,
		ENTRA_CLIENT_SECRET: 's',
		ORIGIN: 'https://selva.example.test',
		...extra
	});

	it('starts from env with local data', () => {
		expect(EntraAuthProvider.fromEnv(env())).toBeInstanceOf(EntraAuthProvider);
	});

	it('refuses a data provider other than local', () => {
		expect(() => EntraAuthProvider.fromEnv(env({ SELVA_DATA_PROVIDER: 'supabase' }))).toThrow(
			/SELVA_DATA_PROVIDER=local/
		);
	});

	it('refuses an entra-links.json of another tenant', async () => {
		await fs.writeFile(
			path.join(dataPath, 'entra-links.json'),
			JSON.stringify({ version: 1, tenantId: 'other-tenant', links: [], pending: [] })
		);
		expect(() => EntraAuthProvider.fromEnv(env())).toThrow(/belongs to tenant other-tenant/);
	});

	it('builds one callback per sign-in address, from ENTRA_ORIGINS or ORIGIN', () => {
		expect(callbackUrls({ ORIGIN: 'https://a.example' })).toEqual([
			'https://a.example/auth/oauth/callback'
		]);
		expect(
			callbackUrls({
				ORIGIN: 'https://a.example',
				ENTRA_ORIGINS: 'https://ext.example, https://int.example'
			})
		).toEqual([
			'https://ext.example/auth/oauth/callback',
			'https://int.example/auth/oauth/callback'
		]);
		expect(() => callbackUrls({})).toThrow(/ENTRA_ORIGINS or ORIGIN/);
		expect(() => callbackUrls({ ENTRA_ORIGINS: 'https://a.example/path' })).toThrow();
	});

	it('accepts a sign-in on either of two addresses', async () => {
		const two = new EntraAuthProvider({
			tenantId: TENANT,
			clientId: CLIENT,
			clientSecret: 's',
			redirectUris: callbackUrls({ ENTRA_ORIGINS: 'https://ext.example,https://int.example' }),
			hmacSecret: HMAC,
			dataPath,
			fetch: fake.fetch
		});
		for (const origin of ['https://ext.example', 'https://int.example']) {
			const url = new URL(
				await two.oauth.getOAuthAuthorizationUrl('azure', '/', {
					state: 's',
					nonce: 'n',
					codeChallenge: 'c',
					redirectUri: `${origin}/auth/oauth/callback`
				})
			);
			expect(url.searchParams.get('redirect_uri')).toBe(`${origin}/auth/oauth/callback`);
		}
	});
});

describe('password sign-in switch', () => {
	const ADMIN = 'break-glass@example.test';
	const PASSWORD = 'pass12345678';

	it('is off by default: no password sign-in, no invites, a password session is refused', async () => {
		expect(provider.passwordAuth).toBeUndefined();
		expect(provider.allowsInvites).toBe(false);

		await provider.userStore.createUser(ADMIN, PASSWORD);
		const on = newProvider(fake, dataPath, { passwordLogin: true });
		const login = await on.passwordAuth!.verifyLogin(ADMIN, PASSWORD);
		if (login.kind !== 'success') throw new Error('break-glass sign-in failed');

		expect(await on.verifyToken(login.sessionToken)).toMatchObject({ email: ADMIN });
		expect(await provider.verifyToken(login.sessionToken)).toBeNull();
	});

	it('still verifies an Entra user while the switch is off', async () => {
		const result = await signIn(provider, fake, member().externalId);
		expect(await provider.verifyToken(result!.sessionToken)).toMatchObject({
			id: result!.user.id
		});
	});

	it('refuses an Entra-linked account that has a password, and never creates one', async () => {
		const on = newProvider(fake, dataPath, { passwordLogin: true });
		const user = await on.userStore.createUser('linked@tenant.example.test', PASSWORD);
		await on.linkStore.add({
			oid: crypto.randomUUID(),
			userId: user.id,
			kind: 'member',
			linkedAt: new Date().toISOString(),
			linkedVia: 'signin',
			managed: false,
			disabledByDirectory: false,
			roles: []
		});

		expect(await on.passwordAuth!.verifyLogin('linked@tenant.example.test', PASSWORD)).toEqual({
			kind: 'failed',
			reason: 'invalid_credentials'
		});
		expect((await on.userStore.findById(user.id))?.lastLoginAt).toBeUndefined();
		await expect(on.passwordAuth!.createUserWithPassword(ADMIN, PASSWORD)).rejects.toMatchObject({
			statusCode: 403
		});
		expect(on.passwordAuth!.registerUser).toBeUndefined();
	});

	it('reads ENTRA_PASSWORD_LOGIN from env and warns with a count when it is on', async () => {
		const base = {
			DATA_PATH: dataPath,
			SELVA_HMAC_KEY: HMAC,
			ENTRA_TENANT_ID: TENANT,
			ENTRA_CLIENT_ID: CLIENT,
			ENTRA_CLIENT_SECRET: 's',
			ORIGIN: 'https://selva.example.test'
		};
		expect(EntraAuthProvider.fromEnv(base).passwordAuth).toBeUndefined();
		expect(
			EntraAuthProvider.fromEnv({ ...base, ENTRA_PASSWORD_LOGIN: 'false' }).passwordAuth
		).toBeUndefined();

		await provider.userStore.createUser(ADMIN, PASSWORD);
		const warn = vi.fn();
		const logger = { warn, info: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as ILogger;
		for (const value of ['true', '1', 'YES']) {
			const on = EntraAuthProvider.fromEnv({ ...base, ENTRA_PASSWORD_LOGIN: value }, logger);
			expect(on.passwordAuth).toBeDefined();
		}
		await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(3));
		expect(warn.mock.calls[0][1]).toEqual({ passwordAccounts: 1 });
		expect(JSON.stringify(warn.mock.calls)).not.toContain(ADMIN);
	});
});

describe('directory round trip with another account', () => {
	it('returns null before it creates, links or keeps a token for the other account', async () => {
		const admin = member('admin@tenant.example.test');
		const adminId = (await signIn(provider, fake, admin.externalId))!.user.id;
		const other = member('other@tenant.example.test');

		const result = await signIn(provider, fake, other.externalId, {
			extraScopes: DIRECTORY_SCOPES,
			expectedUserId: adminId
		});

		expect(result).toBeNull();
		expect(await provider.userStore.findByEmail('other@tenant.example.test')).toBeNull();
		expect(await provider.linkStore.byOid(other.externalId)).toBeNull();
		expect(provider.directory.hasDirectoryToken(adminId)).toBe(false);
	});

	it('lets the expected account through', async () => {
		const admin = member('admin2@tenant.example.test');
		const adminId = (await signIn(provider, fake, admin.externalId))!.user.id;
		const result = await signIn(provider, fake, admin.externalId, {
			extraScopes: DIRECTORY_SCOPES,
			expectedUserId: adminId
		});
		expect(result?.user.id).toBe(adminId);
		expect(provider.directory.hasDirectoryToken(adminId)).toBe(true);
	});
});

describe('directory ids', () => {
	async function adminWithToken() {
		const admin = member('dir-admin@tenant.example.test');
		const id = (await signIn(provider, fake, admin.externalId))!.user.id;
		await signIn(provider, fake, admin.externalId, { extraScopes: DIRECTORY_SCOPES });
		return id;
	}

	it('stores the id Graph answers with, lowercase, for a person and a group', async () => {
		const actor = await adminWithToken();
		const person = member('picked@tenant.example.test');
		const groupId = crypto.randomUUID();
		fake.addGroup({ externalId: groupId, displayName: 'Picked', members: [] });

		const provisioned = await provider.directory.provisionUser(
			actor,
			person.externalId.toUpperCase()
		);
		expect(provisioned.ok).toBe(true);
		expect(await provider.linkStore.byOid(person.externalId)).not.toBeNull();

		const linked = await provider.directory.linkGroup(actor, groupId.toUpperCase());
		expect(linked).toMatchObject({ ok: true, value: { externalId: groupId } });
	});

	it('refuses a sign-in name or anything else that is not an object id', async () => {
		const actor = await adminWithToken();
		member('by-name@tenant.example.test');
		expect(await provider.directory.provisionUser(actor, 'by-name@tenant.example.test')).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(await provider.directory.linkGroup(actor, 'Selva users')).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(await provider.userStore.findByEmail('by-name@tenant.example.test')).toBeNull();
	});
});
