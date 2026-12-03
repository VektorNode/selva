/**
 * A fake Entra tenant behind the provider's `fetch` seam: the token endpoint signs real ID
 * tokens with a key the keys endpoint serves, and a small Graph answers the calls the directory
 * makes. Nothing here talks to the network.
 */

import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';
import type { FakeDirectoryGroup, FakeDirectoryUser } from '@selvajs/platform/testing';
import { EntraAuthProvider } from '../EntraAuthProvider.js';

export const TENANT = '11111111-2222-3333-4444-555555555555';
export const CLIENT = '99999999-8888-7777-6666-555555555555';
export const REDIRECT = 'https://selva.example.test/auth/oauth/callback';
export const HMAC = 'test-hmac-secret-for-entra-provider-tests';

export interface FakeAccount extends FakeDirectoryUser {
	/** 0 member, 1 guest, undefined: claim missing. */
	acct?: number;
	email?: string;
	roles?: string[];
}

interface IssuedCode {
	oid: string;
	nonce: string;
	claims: Record<string, unknown>;
}

const keyPair = generateKeyPair('RS256');

export class FakeEntra {
	readonly users = new Map<string, FakeAccount>();
	readonly groups = new Map<string, FakeDirectoryGroup>();
	readonly failingMemberReads = new Set<string>();
	private readonly codes = new Map<string, IssuedCode>();
	private readonly accessTokens = new Map<string, string>();
	private counter = 0;
	private jwk: JWK | null = null;
	/** Every access token handed out, to prove none reaches disk. */
	readonly issuedTokens: string[] = [];

	readonly fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
		this.handle(new URL(String(input)), init)) as typeof fetch;

	addUser(user: FakeAccount): FakeAccount {
		this.users.set(user.externalId, user);
		return user;
	}

	addGroup(group: FakeDirectoryGroup): void {
		this.groups.set(group.externalId, { ...group, members: [...group.members] });
	}

	/** A code whose ID token carries `claims` on top of the account's own. */
	issueCode(oid: string, nonce: string, claims: Record<string, unknown> = {}): string {
		const code = `code-${++this.counter}`;
		this.codes.set(code, { oid, nonce, claims });
		return code;
	}

	private async handle(url: URL, init?: RequestInit): Promise<Response> {
		if (url.host === 'login.microsoftonline.com') {
			if (url.pathname.endsWith('/discovery/v2.0/keys')) {
				return json({ keys: [await this.publicJwk()] });
			}
			if (url.pathname.endsWith('/oauth2/v2.0/token')) return this.token(init);
		}
		if (url.host === 'graph.microsoft.com') return this.graph(url, init);
		return new Response('not found', { status: 404 });
	}

	private async publicJwk(): Promise<JWK> {
		this.jwk ??= { ...(await exportJWK((await keyPair).publicKey)), kid: 'fake-key', alg: 'RS256' };
		return this.jwk;
	}

	private async token(init?: RequestInit): Promise<Response> {
		const body = new URLSearchParams(String(init?.body ?? ''));
		const issued = this.codes.get(body.get('code') ?? '');
		if (!issued) {
			return json(
				{ error: 'invalid_grant', error_description: 'secret upn@x', error_codes: [70008] },
				400
			);
		}
		this.codes.delete(body.get('code')!);
		const account = this.users.get(issued.oid);
		const now = Math.floor(Date.now() / 1000);
		const claims: Record<string, unknown> = {
			tid: TENANT,
			oid: issued.oid,
			nonce: issued.nonce,
			preferred_username: account?.username,
			name: account?.displayName,
			...(account?.acct !== undefined ? { acct: account.acct } : {}),
			...(account?.email ? { email: account.email } : {}),
			...(account?.roles ? { roles: account.roles } : {}),
			...issued.claims
		};
		const jwt = new SignJWT(claims)
			.setProtectedHeader({ alg: 'RS256', kid: 'fake-key' })
			.setIssuer((claims.iss as string) ?? `https://login.microsoftonline.com/${TENANT}/v2.0`)
			.setAudience((claims.aud as string) ?? CLIENT)
			.setIssuedAt(now)
			.setNotBefore(now)
			.setExpirationTime((claims.exp as number) ?? now + 3600);
		const accessToken = `at-${issued.oid}-${++this.counter}`;
		this.accessTokens.set(accessToken, issued.oid);
		this.issuedTokens.push(accessToken);
		return json({
			id_token: await jwt.sign((await keyPair).privateKey),
			access_token: accessToken,
			expires_in: 3600
		});
	}

	private graph(url: URL, init?: RequestInit): Response {
		const auth = new Headers(init?.headers).get('Authorization') ?? '';
		const me = this.accessTokens.get(auth.replace(/^Bearer /, ''));
		if (!me) return json({ error: { code: 'InvalidAuthenticationToken' } }, 401);
		const parts = url.pathname.replace(/^\/v1\.0\//, '').split('/');
		const search = (url.searchParams.get('$search') ?? '').toLowerCase();
		const term = /:([^"]*)"/.exec(search)?.[1] ?? '';

		if (parts[0] === 'me' && parts[1] === 'memberOf') {
			const groups = [...this.groups.values()].filter((g) => g.members.includes(me));
			return json({ value: groups.map((g) => ({ id: g.externalId })) });
		}
		if (parts[0] === 'users' && parts.length === 1) {
			const hits = [...this.users.values()].filter(
				(u) =>
					u.displayName.toLowerCase().includes(term) || u.username.toLowerCase().startsWith(term)
			);
			return json({ value: hits.map(graphUser) });
		}
		if (parts[0] === 'users') {
			const user = this.users.get(decodeURIComponent(parts[1]));
			return user
				? json(graphUser(user))
				: json({ error: { code: 'Request_ResourceNotFound' } }, 404);
		}
		if (parts[0] === 'groups' && parts.length === 1) {
			const hits = [...this.groups.values()].filter((g) =>
				g.displayName.toLowerCase().includes(term)
			);
			return json({ value: hits.map(graphGroup) });
		}
		const group = this.groups.get(decodeURIComponent(parts[1] ?? ''));
		if (!group) return json({ error: { code: 'Request_ResourceNotFound' } }, 404);
		if (parts[2] === 'members') {
			if (this.failingMemberReads.has(group.externalId)) {
				return json({ error: { code: 'Authorization_RequestDenied' } }, 403);
			}
			const users = group.members.flatMap((id) => {
				const u = this.users.get(id);
				return u ? [{ id: u.externalId, userPrincipalName: u.username }] : [];
			});
			return json({ value: users });
		}
		return json(graphGroup(group));
	}
}

function graphUser(u: FakeAccount) {
	return {
		id: u.externalId,
		displayName: u.displayName,
		mail: u.mail ?? null,
		userPrincipalName: u.username
	};
}

function graphGroup(g: FakeDirectoryGroup) {
	return {
		id: g.externalId,
		displayName: g.displayName,
		visibility: g.hiddenMembership ? 'HiddenMembership' : 'Private'
	};
}

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

export async function tempDataPath(): Promise<string> {
	return fs.mkdtemp(path.join(os.tmpdir(), 'selva-entra-'));
}

export function newProvider(fake: FakeEntra, dataPath: string): EntraAuthProvider {
	return new EntraAuthProvider({
		tenantId: TENANT,
		clientId: CLIENT,
		clientSecret: 'fake-secret',
		redirectUris: [REDIRECT],
		hmacSecret: HMAC,
		dataPath,
		fetch: fake.fetch
	});
}

/** A full sign-in round trip; with `extraScopes`, the admin's directory round trip. */
export async function signIn(
	provider: EntraAuthProvider,
	fake: FakeEntra,
	oid: string,
	opts: { extraScopes?: string[]; claims?: Record<string, unknown>; nonce?: string } = {}
) {
	const nonce = opts.nonce ?? `nonce-${oid}`;
	const code = fake.issueCode(oid, nonce, opts.claims);
	return provider.oauth.exchangeOAuthCode(code, {
		codeVerifier: 'verifier',
		nonce,
		redirectUri: REDIRECT,
		...(opts.extraScopes ? { extraScopes: opts.extraScopes } : {})
	});
}

export const DIRECTORY_SCOPES = [
	'https://graph.microsoft.com/GroupMember.ReadBasic.All',
	'https://graph.microsoft.com/User.ReadBasic.All',
	'https://graph.microsoft.com/Group.ReadBasic.All'
];
