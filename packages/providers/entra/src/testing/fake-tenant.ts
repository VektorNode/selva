/**
 * A fake Entra tenant: the token endpoint signs real ID tokens with a key the keys endpoint
 * serves, and a small Graph answers the calls the directory makes. It is a `fetch`, so the unit
 * tests call it in-process and the development sandbox serves it over HTTP. No network.
 */

import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';
import type { FakeDirectoryGroup, FakeDirectoryUser } from '@selvajs/platform/testing';
import { MICROSOFT_ENDPOINTS, type EntraEndpoints } from '../endpoints.js';

export const TENANT = '11111111-2222-3333-4444-555555555555';
export const CLIENT = '99999999-8888-7777-6666-555555555555';

export interface FakeAccount extends FakeDirectoryUser {
	/** 0 member, 1 guest, undefined: claim missing. */
	acct?: number;
	email?: string;
	roles?: string[];
}

export interface FakeTenantOptions {
	endpoints?: EntraEndpoints;
	tenant?: string;
	client?: string;
}

interface IssuedCode {
	oid: string;
	nonce: string;
	claims: Record<string, unknown>;
}

const keyPair = generateKeyPair('RS256');
const otherKeyPair = generateKeyPair('RS256');

/** Claims of a Selva API access token, as Entra v2 issues it to the confidential client. */
export function apiTokenClaims(
	oid: string,
	scp: string,
	roles?: string[],
	opts: FakeTenantOptions = {}
): Record<string, unknown> {
	const tenant = opts.tenant ?? TENANT;
	const client = opts.client ?? CLIENT;
	return {
		ver: '2.0',
		iss: `${(opts.endpoints ?? MICROSOFT_ENDPOINTS).login}/${tenant}/v2.0`,
		tid: tenant,
		aud: client,
		azp: client,
		azpacr: '1',
		scp,
		oid,
		uti: crypto.randomUUID().replaceAll('-', ''),
		...(roles ? { roles } : {})
	};
}

/** Signs `claims` with the tenant's key; `header` and `expiresIn` (seconds, may be negative) override. */
export async function signApiToken(
	claims: Record<string, unknown>,
	opts: { header?: Record<string, unknown>; expiresIn?: number; key?: 'tenant' | 'other' } = {}
): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	const exp = now + (opts.expiresIn ?? 3600);
	const key = opts.key === 'other' ? (await otherKeyPair).privateKey : (await keyPair).privateKey;
	return new SignJWT({ ...claims })
		.setProtectedHeader({ alg: 'RS256', kid: 'fake-key', ...opts.header } as never)
		.setIssuedAt(Math.min(now, exp - 60))
		.setNotBefore(Math.min(now, exp - 60))
		.setExpirationTime(exp)
		.sign(key);
}

export class FakeEntra {
	readonly users = new Map<string, FakeAccount>();
	readonly groups = new Map<string, FakeDirectoryGroup>();
	readonly failingMemberReads = new Set<string>();
	readonly endpoints: EntraEndpoints;
	readonly tenant: string;
	readonly client: string;
	private readonly codes = new Map<string, IssuedCode>();
	private readonly accessTokens = new Map<string, string>();
	private counter = 0;
	private jwk: JWK | null = null;
	/** Every access token handed out, to prove none reaches disk. */
	readonly issuedTokens: string[] = [];
	/** Refresh token → account, for the broker's API tokens. */
	private readonly refreshTokens = new Map<string, string>();
	/** Statuses the token endpoint answers before it answers properly. */
	readonly failTokenCalls: number[] = [];
	/** The next API token request is refused with `invalid_grant`. */
	refuseNextApiToken = false;
	/** API answers carry no refresh token. */
	omitRefreshToken = false;
	/** Overrides the `scp` of API tokens. */
	apiScp: string | null = null;
	/** The Graph renewal for the group read fails. */
	failGraphToken = false;
	/** Every token endpoint request, as the form it posted. */
	readonly tokenRequests: URLSearchParams[] = [];

	constructor(opts: FakeTenantOptions = {}) {
		this.endpoints = opts.endpoints ?? MICROSOFT_ENDPOINTS;
		this.tenant = opts.tenant ?? TENANT;
		this.client = opts.client ?? CLIENT;
	}

	get issuer(): string {
		return `${this.endpoints.login}/${this.tenant}/v2.0`;
	}

	readonly fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
		this.handle(String(input), init)) as typeof fetch;

	addUser(user: FakeAccount): FakeAccount {
		this.users.set(user.externalId, user);
		return user;
	}

	addGroup(group: FakeDirectoryGroup): void {
		this.groups.set(group.externalId, { ...group, members: [...group.members] });
	}

	/** A code the broker redeems for an API token of the account. */
	issueApiCode(oid: string): string {
		const code = `api-code-${++this.counter}`;
		this.codes.set(code, { oid, nonce: '', claims: { api: true } });
		return code;
	}

	/** A refresh token as the broker would hold it after a sign-in. */
	issueRefreshToken(oid: string): string {
		const token = `rt-${oid}-${++this.counter}`;
		this.refreshTokens.set(token, oid);
		return token;
	}

	/** A code whose ID token carries `claims` on top of the account's own. */
	issueCode(oid: string, nonce: string, claims: Record<string, unknown> = {}): string {
		const code = `code-${++this.counter}`;
		this.codes.set(code, { oid, nonce, claims });
		return code;
	}

	private async handle(href: string, init?: RequestInit): Promise<Response> {
		// Graph first: in the sandbox it sits under the login origin.
		if (href.startsWith(`${this.endpoints.graph}/`)) {
			return this.graph(new URL(href), href.slice(this.endpoints.graph.length + 1), init);
		}
		if (href.startsWith(`${this.endpoints.login}/${this.tenant}/`)) {
			const { pathname } = new URL(href);
			if (pathname.endsWith('/discovery/v2.0/keys')) {
				return json({ keys: [await this.publicJwk()] });
			}
			if (pathname.endsWith('/oauth2/v2.0/token')) return this.token(init);
		}
		return new Response('not found', { status: 404 });
	}

	private async publicJwk(): Promise<JWK> {
		this.jwk ??= { ...(await exportJWK((await keyPair).publicKey)), kid: 'fake-key', alg: 'RS256' };
		return this.jwk;
	}

	private async token(init?: RequestInit): Promise<Response> {
		const body = new URLSearchParams(String(init?.body ?? ''));
		this.tokenRequests.push(body);
		const failure = this.failTokenCalls.shift();
		if (failure) return json({ error: 'temporarily_unavailable' }, failure);
		if (body.get('grant_type') === 'refresh_token') return this.refreshGrant(body);
		if (this.codes.get(body.get('code') ?? '')?.claims.api) {
			const oid = this.codes.get(body.get('code')!)!.oid;
			this.codes.delete(body.get('code')!);
			return this.apiAnswer(oid, body.get('scope') ?? '');
		}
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
			tid: this.tenant,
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
			.setIssuer((claims.iss as string) ?? this.issuer)
			.setAudience((claims.aud as string) ?? this.client)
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

	private async refreshGrant(body: URLSearchParams): Promise<Response> {
		const oid = this.refreshTokens.get(body.get('refresh_token') ?? '');
		if (!oid) return json({ error: 'invalid_grant', error_codes: [9002313] }, 400);
		const scope = body.get('scope') ?? '';
		if (scope === 'https://graph.microsoft.com/User.Read') {
			if (this.failGraphToken) return json({ error: 'invalid_grant' }, 400);
			const graphToken = `graph-${oid}-${++this.counter}`;
			this.accessTokens.set(graphToken, oid);
			return json({ access_token: graphToken, expires_in: 3600 });
		}
		return this.apiAnswer(oid, scope);
	}

	private async apiAnswer(oid: string, scope: string): Promise<Response> {
		if (this.refuseNextApiToken) {
			this.refuseNextApiToken = false;
			return json({ error: 'invalid_grant', error_codes: [50105] }, 400);
		}
		const scp = this.apiScp ?? /\/(Selva\.\w+)/.exec(scope)?.[1] ?? '';
		const accessToken = await signApiToken(
			apiTokenClaims(oid, scp, this.users.get(oid)?.roles, this)
		);
		this.issuedTokens.push(accessToken);
		return json({
			access_token: accessToken,
			token_type: 'Bearer',
			expires_in: 3600,
			...(this.omitRefreshToken ? {} : { refresh_token: this.issueRefreshToken(oid) })
		});
	}

	/** `path` is everything after the Graph base, without the query. */
	private graph(url: URL, path: string, init?: RequestInit): Response {
		const auth = new Headers(init?.headers).get('Authorization') ?? '';
		const me = this.accessTokens.get(auth.replace(/^Bearer /, ''));
		if (!me) return json({ error: { code: 'InvalidAuthenticationToken' } }, 401);
		const parts = path.split('?')[0].split('/');
		const search = (url.searchParams.get('$search') ?? '').toLowerCase();
		const term = /:([^"]*)"/.exec(search)?.[1] ?? '';

		if (parts[0] === 'me' && parts[1] === 'memberOf') {
			const groups = [...this.groups.values()].filter((g) => g.members.includes(me));
			return json({ value: groups.map((g) => ({ id: g.externalId })) });
		}
		if (parts[0] === 'users' && parts.length === 1) {
			const hits = [...this.users.values()].filter(
				(u) =>
					u.displayName.toLowerCase().includes(term) ||
					u.username.toLowerCase().startsWith(term) ||
					!!u.mail?.toLowerCase().startsWith(term)
			);
			return json(listing(url, hits.map(graphUser)));
		}
		if (parts[0] === 'users') {
			const user = this.users.get(decodeURIComponent(parts[1]).toLowerCase());
			return user
				? json(graphUser(user))
				: json({ error: { code: 'Request_ResourceNotFound' } }, 404);
		}
		if (parts[0] === 'groups' && parts.length === 1) {
			const hits = [...this.groups.values()].filter((g) =>
				g.displayName.toLowerCase().includes(term)
			);
			return json(listing(url, hits.map(graphGroup)));
		}
		const group = this.groups.get(decodeURIComponent(parts[1] ?? '').toLowerCase());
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

/** Graph's collection answer: `$orderby`, `$count` and `$top` with a `$skiptoken` next link. */
function listing<T extends { displayName: string }>(url: URL, items: T[]) {
	const sorted = url.searchParams.get('$orderby')
		? [...items].sort((a, b) => a.displayName.localeCompare(b.displayName))
		: items;
	const top = Number(url.searchParams.get('$top') ?? sorted.length) || sorted.length;
	const skip = Number(url.searchParams.get('$skiptoken') ?? 0);
	const next = new URL(url);
	next.searchParams.set('$skiptoken', String(skip + top));
	return {
		value: sorted.slice(skip, skip + top),
		...(url.searchParams.get('$count') === 'true' ? { '@odata.count': sorted.length } : {}),
		...(skip + top < sorted.length ? { '@odata.nextLink': next.toString() } : {})
	};
}

function graphGroup(g: FakeDirectoryGroup) {
	return {
		id: g.externalId,
		displayName: g.displayName,
		mail: g.mail ?? null,
		visibility: g.hiddenMembership ? 'HiddenMembership' : 'Private'
	};
}

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}
