/**
 * The provider's tests against the shared fake tenant (`../testing/fake-tenant.ts`), plus the
 * helpers that build a provider on it and run a sign-in.
 */

import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { EntraAuthProvider } from '../EntraAuthProvider.js';
import { CLIENT, TENANT, type FakeEntra } from '../testing/fake-tenant.js';

export {
	CLIENT,
	TENANT,
	FakeEntra,
	apiTokenClaims,
	signApiToken,
	type FakeAccount
} from '../testing/fake-tenant.js';

export const REDIRECT = 'https://selva.example.test/auth/oauth/callback';
export const HMAC = 'test-hmac-secret-for-entra-provider-tests';

export async function tempDataPath(): Promise<string> {
	return fs.mkdtemp(path.join(os.tmpdir(), 'selva-entra-'));
}

export function newProvider(
	fake: FakeEntra,
	dataPath: string,
	opts: { passwordLogin?: boolean } = {}
): EntraAuthProvider {
	return new EntraAuthProvider({
		...opts,
		tenantId: TENANT,
		clientId: CLIENT,
		clientSecret: 'fake-secret',
		redirectUris: [REDIRECT],
		hmacSecret: HMAC,
		dataPath,
		fetch: fake.fetch,
		sleep: async () => {}
	});
}

/** A full sign-in round trip; with `extraScopes`, the admin's directory round trip. */
export async function signIn(
	provider: EntraAuthProvider,
	fake: FakeEntra,
	oid: string,
	opts: {
		extraScopes?: string[];
		claims?: Record<string, unknown>;
		nonce?: string;
		expectedUserId?: string;
	} = {}
) {
	const nonce = opts.nonce ?? `nonce-${oid}`;
	const code = fake.issueCode(oid, nonce, opts.claims);
	return provider.oauth.exchangeOAuthCode(code, {
		codeVerifier: 'verifier',
		nonce,
		redirectUri: REDIRECT,
		...(opts.extraScopes ? { extraScopes: opts.extraScopes } : {}),
		...(opts.expectedUserId ? { expectedUserId: opts.expectedUserId } : {})
	});
}

export const DIRECTORY_SCOPES = [
	'https://graph.microsoft.com/GroupMember.ReadBasic.All',
	'https://graph.microsoft.com/User.ReadBasic.All',
	'https://graph.microsoft.com/Group.ReadBasic.All'
];
