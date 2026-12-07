import * as fs from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EntraAuthProvider } from '../EntraAuthProvider.js';
import { devEndpoints } from '../endpoints.js';
import {
	CLIENT,
	DIRECTORY_SCOPES,
	FakeEntra,
	HMAC,
	REDIRECT,
	TENANT,
	signIn,
	tempDataPath
} from './fake-entra.js';

describe('devEndpoints', () => {
	it.each([
		'http://localhost:5280',
		'http://127.0.0.1:5280',
		'http://[::1]:5280',
		'http://host.docker.internal:5280/'
	])('accepts %s', (authority) => {
		const endpoints = devEndpoints(authority);
		expect(endpoints.graph).toBe(`${endpoints.login}/graph/v1.0`);
	});

	it.each([
		'https://login.microsoftonline.com',
		'http://localhost.evil.example:5280',
		'http://10.0.0.5:5280',
		'http://localhost:5280/tenant',
		'ftp://localhost',
		'not a url'
	])('refuses %s', (authority) => {
		expect(() => devEndpoints(authority)).toThrow(/ENTRA_DEV_AUTHORITY/);
	});

	it('stops the boot from env when the authority is off-machine', async () => {
		const dataPath = await tempDataPath();
		try {
			expect(() =>
				EntraAuthProvider.fromEnv({
					DATA_PATH: dataPath,
					SELVA_HMAC_KEY: HMAC,
					ENTRA_TENANT_ID: TENANT,
					ENTRA_CLIENT_ID: CLIENT,
					ENTRA_CLIENT_SECRET: 's',
					ORIGIN: 'https://selva.example.test',
					ENTRA_DEV_AUTHORITY: 'https://idp.example.com'
				})
			).toThrow(/this machine/);
		} finally {
			await fs.rm(dataPath, { recursive: true, force: true });
		}
	});
});

describe('against a development authority', () => {
	const endpoints = devEndpoints('http://localhost:5280');
	let dataPath: string;
	let fake: FakeEntra;
	let provider: EntraAuthProvider;

	beforeEach(async () => {
		dataPath = await tempDataPath();
		fake = new FakeEntra({ endpoints });
		provider = new EntraAuthProvider({
			tenantId: TENANT,
			clientId: CLIENT,
			clientSecret: 's',
			redirectUris: [REDIRECT],
			hmacSecret: HMAC,
			dataPath,
			fetch: fake.fetch,
			endpoints
		});
	});

	afterEach(async () => {
		await fs.rm(dataPath, { recursive: true, force: true });
	});

	it('sends the browser there and trusts only its issuer', async () => {
		const url = await provider.oauth.getOAuthAuthorizationUrl('azure', '/', {
			state: 's',
			nonce: 'n',
			codeChallenge: 'c',
			redirectUri: REDIRECT
		});
		expect(url.startsWith(`http://localhost:5280/${TENANT}/oauth2/v2.0/authorize?`)).toBe(true);

		const m = fake.addUser({
			externalId: crypto.randomUUID(),
			displayName: 'Member',
			username: 'm@tenant.example.test',
			acct: 0
		});
		expect(await signIn(provider, fake, m.externalId)).toMatchObject({ created: true });

		const microsoftIssued = fake.issueCode(m.externalId, 'n', {
			iss: `https://login.microsoftonline.com/${TENANT}/v2.0`
		});
		expect(
			await provider.oauth.exchangeOAuthCode(microsoftIssued, {
				codeVerifier: 'v',
				nonce: 'n',
				redirectUri: REDIRECT
			})
		).toBeNull();
	});

	it('pages the directory on its Graph', async () => {
		const admin = fake.addUser({
			externalId: crypto.randomUUID(),
			displayName: 'Admin',
			username: 'admin@tenant.example.test',
			acct: 0
		});
		for (let i = 0; i < 150; i++) {
			fake.addUser({
				externalId: crypto.randomUUID(),
				displayName: `Person ${String(i).padStart(3, '0')}`,
				username: `p${i}@tenant.example.test`,
				acct: 0
			});
		}
		const signedIn = await signIn(provider, fake, admin.externalId, {
			extraScopes: DIRECTORY_SCOPES
		});
		const first = await provider.directory.searchUsers(signedIn!.user.id, '');
		if (!first.ok) throw new Error(first.reason);
		expect(first.value.items).toHaveLength(100);
		expect(first.value.next?.startsWith(`${endpoints.graph}/users?`)).toBe(true);

		const second = await provider.directory.searchUsers(signedIn!.user.id, '', first.value.next);
		if (!second.ok) throw new Error(second.reason);
		expect(second.value.items).toHaveLength(51);
	});
});
