import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
	BearerClientKind,
	BrokeredTokens,
	DirectoryLink,
	IBearerAuth,
	VerifiedBearer
} from '@selvajs/platform';
import {
	actAs,
	freshProviders,
	grantPlatformPermissions,
	installOidcShim,
	seedAcme,
	sessionTokenFor,
	silentLog,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { issuedTokenList } from '#lib/server/oauth/server.js';

const { POST: register } = await import('../register/+server');
const { POST: token } = await import('../token/+server');
const { GET: serverMeta } = await import('../../.well-known/oauth-authorization-server/+server');
const { load, actions } = await import('../authorize/+page.server');
const { GET: callback } = await import('../../auth/oauth/callback/+server');

const ORIGIN = 'https://selva.test';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const LOOPBACK = 'http://127.0.0.1:53121/callback';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

// Route handlers read only these fields; the cast keeps each test to what it uses.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyEvent = any;

let tp: TestProviders;

afterEach(async () => {
	vi.restoreAllMocks();
	await tp?.cleanup();
});

/**
 * Microsoft, faked: `codes` says whose sign-in a code is, tokens are `ms.at.<n>`, and a refresh
 * token `ms.rt.<userId>` renews for that user.
 */
function installBearerShim(tp: TestProviders) {
	const shim = {
		authorizeRequests: [] as Parameters<IBearerAuth['authorizationUrl']>[0][],
		codes: new Map<string, { userId: string; kinds?: BearerClientKind[]; roles?: string[] }>(),
		n: 0
	};
	const tokens = new Map<string, VerifiedBearer>();
	function pair(userId: string, kinds: BearerClientKind[], roles: string[] = []): BrokeredTokens {
		const n = ++shim.n;
		const bearer: VerifiedBearer = {
			userId,
			kinds,
			tokenId: `entra:t${n}`,
			expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
			roles
		};
		tokens.set(`ms.at.${n}`, bearer);
		return {
			accessToken: `ms.at.${n}`,
			expiresIn: 3600,
			refreshToken: `ms.rt.${userId}`,
			bearer
		};
	}
	const bearer: IBearerAuth = {
		id: 'entra',
		claims: (t) => t.startsWith('ms.'),
		verify: async (t) => {
			const value = tokens.get(t);
			return value ? { ok: true, value } : { ok: false, reason: 'invalid' };
		},
		authorizationUrl(request) {
			shim.authorizeRequests.push(request);
			const url = new URL('https://login.test/authorize');
			url.searchParams.set('state', request.state);
			return url.toString();
		},
		redeemCode: async (code, exchange) => {
			const signIn = shim.codes.get(code);
			if (!signIn) return { ok: false, reason: 'refused' };
			return {
				ok: true,
				value: pair(signIn.userId, signIn.kinds ?? [exchange.kind], signIn.roles)
			};
		},
		refresh: async (refreshToken, kind) => ({
			ok: true,
			value: pair(refreshToken.slice('ms.rt.'.length), [kind])
		})
	};
	const oidc = installOidcShim(tp, { origins: [ORIGIN] });
	const link = (userId: string): DirectoryLink => ({
		userId,
		externalId: `oid-${userId}`,
		kind: 'member',
		managed: false,
		disabledByDirectory: false
	});
	Object.assign(oidc.directory, { getLink: async (userId: string) => link(userId) });
	Object.assign(tp.config.auth, { bearer });
	return { ...shim, bearer, tokens };
}

/** A request event with a cookie jar. */
function event(
	path: string,
	init: RequestInit & { locals?: object; jar?: Map<string, string> } = {}
) {
	const url = new URL(ORIGIN + path);
	const jar = init.jar ?? new Map<string, string>();
	return {
		url,
		params: {},
		request: new Request(url, init),
		locals: { log: silentLog, ...init.locals },
		cookies: {
			get: (name: string) => jar.get(name),
			set: (name: string, value: string) => jar.set(name, value),
			delete: (name: string) => jar.delete(name)
		},
		getClientAddress: () => '203.0.113.7'
	} as AnyEvent;
}

async function registeredClient(redirectUris = [CALLBACK]): Promise<string> {
	const res = await register(
		event('/oauth/register', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ client_name: 'Claude', redirect_uris: redirectUris })
		})
	);
	expect(res.status).toBe(201);
	return ((await res.json()) as { client_id: string }).client_id;
}

function authorizeQuery(clientId: string, extra: Record<string, string> = {}) {
	return new URLSearchParams({
		client_id: clientId,
		redirect_uri: CALLBACK,
		response_type: 'code',
		code_challenge: CHALLENGE,
		code_challenge_method: 'S256',
		state: 'st',
		scope: 'read solve',
		resource: `${ORIGIN}/mcp`,
		...extra
	}).toString();
}

const pluginQuery = () =>
	authorizeQuery('selva-grasshopper', {
		redirect_uri: LOOPBACK,
		scope: 'upload',
		resource: ORIGIN
	});

/** What SvelteKit's `redirect()` throws, as a URL; any other outcome fails the test. */
async function redirected(run: () => unknown): Promise<URL> {
	try {
		await run();
	} catch (err) {
		const r = err as { status?: number; location?: string };
		if (r.status === 303 && r.location) return new URL(r.location, ORIGIN);
		throw err;
	}
	throw new Error('expected a redirect');
}

async function setup(options: string[] = ['use_mcp']) {
	tp = await freshProviders();
	const shim = installBearerShim(tp);
	const w = await seedAcme(tp);
	await grantPlatformPermissions(tp, w.alice.id, options as never);
	const locals = await actAs(tp, w.alice.id);
	const jar = new Map([['admin_session', sessionTokenFor(w.alice.id)]]);
	return { tp, shim, w, locals, jar };
}

function approve(query: string, locals: object, jar: Map<string, string>) {
	return actions.approve(
		event(`/oauth/authorize?${query}&/approve`, {
			method: 'POST',
			body: new FormData(),
			locals,
			jar
		})
	);
}

/** Consent approved: the redirect to Microsoft. */
async function begin(s: Awaited<ReturnType<typeof setup>>) {
	const query = authorizeQuery(await registeredClient());
	return redirected(() => approve(query, s.locals, s.jar));
}

function finish(jar: Map<string, string>, query: string) {
	return redirected(() => callback(event(`/auth/oauth/callback?${query}`, { jar })));
}

/** Consent, the round trip at Microsoft, and the callback: the client's redirect. */
async function connect(s: Awaited<ReturnType<typeof setup>>, query: string, code = 'c1') {
	const idp = await redirected(() => approve(query, s.locals, s.jar));
	s.shim.codes.set(code, s.shim.codes.get(code) ?? { userId: s.w.alice.id });
	return finish(s.jar, `code=${code}&state=${idp.searchParams.get('state')}`);
}

function redeem(clientId: string, code: string, redirectUri = CALLBACK) {
	return token(
		event('/oauth/token', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				client_id: clientId,
				redirect_uri: redirectUri,
				code_verifier: VERIFIER
			}).toString()
		})
	);
}

function renew(clientId: string, refreshToken: string) {
	return token(
		event('/oauth/token', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'refresh_token',
				client_id: clientId,
				refresh_token: refreshToken
			}).toString()
		})
	);
}

describe('/oauth/authorize under a broker', () => {
	// A role granted in Entra since the last sign-in arrives only with the round trip's token.
	it('offers without the option, which the callback checks', async () => {
		const s = await setup([]);
		const data = await load(
			event(`/oauth/authorize?${authorizeQuery(await registeredClient())}`, { locals: s.locals })
		);
		expect(data).toMatchObject({ ok: true, brokered: true });
	});

	it('refuses a password-only account', async () => {
		const s = await setup();
		Object.assign(s.tp.config.auth.directory!, { getLink: async () => null });
		const data = await load(
			event(`/oauth/authorize?${authorizeQuery(await registeredClient())}`, { locals: s.locals })
		);
		expect((data as { problem: string }).problem).toContain('Microsoft sign-in');
	});

	it('offers one level and no expiry', async () => {
		const s = await setup();
		const data = await load(
			event(`/oauth/authorize?${authorizeQuery(await registeredClient())}`, { locals: s.locals })
		);
		expect(data).toMatchObject({
			ok: true,
			brokered: true,
			days: null,
			levels: [{ access: 'write_and_solve', orgs: [{ id: s.w.acme.id }] }]
		});
	});

	it('approve sends the user to Microsoft with a broker state and mints no key', async () => {
		const s = await setup();
		const apiTokens = s.tp.config.data.apiTokens;
		if (!apiTokens) throw new Error('Expected a local API token store');
		const mint = vi.spyOn(apiTokens, 'create');
		const idp = await begin(s);
		expect(idp.origin).toBe('https://login.test');
		expect(idp.searchParams.get('state')).toMatch(/^broker\./);
		expect(s.shim.authorizeRequests[0]).toMatchObject({
			kind: 'mcp',
			redirectUri: `${ORIGIN}/auth/oauth/callback`
		});
		expect(s.jar.get('oauth_state_broker')).toBeTruthy();
		expect(mint).not.toHaveBeenCalled();
	});

	it('approve refuses a registration too large for the state cookie', async () => {
		const s = await setup();
		const many = Array.from({ length: 10 }, (_, i) => `${CALLBACK}/${'x'.repeat(300)}${i}`);
		const clientId = await registeredClient(many);
		const result = await approve(
			authorizeQuery(clientId, { redirect_uri: many[0] }),
			s.locals,
			s.jar
		);
		expect(result).toMatchObject({ status: 400 });
		expect(s.jar.has('oauth_state_broker')).toBe(false);
	});
});

describe('/auth/oauth/callback for a broker round trip', () => {
	it('hands the client a code, records the connection and touches the sign-in', async () => {
		const s = await setup();
		const clientId = await registeredClient();
		const before = (await s.tp.config.auth.getUser(s.w.alice.id))?.lastLoginAt;

		const back = await connect(s, authorizeQuery(clientId));

		expect(back.origin + back.pathname).toBe(CALLBACK);
		expect(back.searchParams.get('code')).toBeTruthy();
		expect(back.searchParams.get('state')).toBe('st');
		expect(s.jar.has('oauth_state_broker')).toBe(false);
		expect(s.tp.events.filter((e) => e.type === 'oauth.client_authorized')).toEqual([
			{
				type: 'oauth.client_authorized',
				userId: s.w.alice.id,
				clientKind: 'mcp',
				builtIn: false,
				actorId: s.w.alice.id
			}
		]);
		expect((await s.tp.config.auth.getUser(s.w.alice.id))?.lastLoginAt).not.toBe(before);
	});

	it('refuses a missing cookie with 400 and another session with 403', async () => {
		const s = await setup();
		const idp = await begin(s);
		const state = idp.searchParams.get('state');

		const elsewhere = new Map(s.jar);
		elsewhere.set('admin_session', sessionTokenFor(s.w.bob.id));
		await expect(
			callback(event(`/auth/oauth/callback?code=c&state=${state}`, { jar: elsewhere }))
		).rejects.toMatchObject({ status: 403 });
		await expect(
			callback(event(`/auth/oauth/callback?code=c&state=${state}`, { jar: new Map() }))
		).rejects.toMatchObject({ status: 400 });
	});

	it('answers the client with access_denied when Microsoft refuses', async () => {
		const s = await setup();
		const idp = await begin(s);
		const back = await finish(
			s.jar,
			`error=access_denied&error_description=jane%40x&state=${idp.searchParams.get('state')}`
		);
		expect(back.origin + back.pathname).toBe(CALLBACK);
		expect(back.searchParams.get('error')).toBe('access_denied');
		expect(back.searchParams.has('error_description')).toBe(false);
	});

	it('denies a code Microsoft won’t redeem', async () => {
		const s = await setup();
		const idp = await begin(s);
		const back = await finish(s.jar, `code=unknown&state=${idp.searchParams.get('state')}`);
		expect(back.searchParams.get('error')).toBe('access_denied');
	});

	it('denies another Microsoft account, with the reason', async () => {
		const s = await setup();
		s.shim.codes.set('c1', { userId: s.w.bob.id });
		const back = await connect(s, authorizeQuery(await registeredClient()));
		expect(back.searchParams.get('error')).toBe('access_denied');
		expect(back.searchParams.get('error_description')).toContain('not the one signed in');
	});

	it('denies a token for another client kind', async () => {
		const s = await setup();
		s.shim.codes.set('c1', { userId: s.w.alice.id, kinds: ['grasshopper'] });
		const back = await connect(s, authorizeQuery(await registeredClient()));
		expect(back.searchParams.get('error')).toBe('access_denied');
	});

	it('denies when the option went away during the round trip, and records nothing', async () => {
		const s = await setup();
		const idp = await begin(s);
		await grantPlatformPermissions(s.tp, s.w.alice.id, []);
		s.shim.codes.set('c1', { userId: s.w.alice.id });
		const back = await finish(s.jar, `code=c1&state=${idp.searchParams.get('state')}`);
		expect(back.searchParams.get('error_description')).toContain('Ask an admin for “MCP allowed”');
		expect(s.tp.events.some((e) => e.type === 'oauth.client_authorized')).toBe(false);
	});

	it('admits someone whose app role arrives only with the round trip’s token', async () => {
		const s = await setup([]);
		// Stands in for the provider's role sync: the role grants the option.
		Object.assign(s.tp.config.auth, {
			provisioning: {
				recordRoles: async (userId: string, roles: readonly string[]) => {
					if (roles.includes('Selva.McpUser')) {
						await grantPlatformPermissions(s.tp, userId, ['use_mcp']);
					}
					return false;
				}
			}
		});
		s.shim.codes.set('c1', { userId: s.w.alice.id, roles: ['Selva.McpUser'] });
		const back = await connect(s, authorizeQuery(await registeredClient()));
		expect(back.searchParams.get('code')).toBeTruthy();
	});
});

describe('/oauth/token under a broker', () => {
	it('redeems for Microsoft’s token and renews through the envelope', async () => {
		const s = await setup();
		const clientId = await registeredClient();
		const code = (await connect(s, authorizeQuery(clientId))).searchParams.get('code')!;

		const first = await redeem(clientId, code);
		expect(first.status).toBe(200);
		const body = (await first.json()) as Record<string, string>;
		expect(body.access_token).toMatch(/^ms\.at\./);
		expect(body.refresh_token).not.toContain('ms.rt');
		expect(body.scope).toBe('read solve write');
		const noted = issuedTokenList().lookup(s.shim.tokens.get(body.access_token)!.tokenId);
		expect(noted).toMatchObject({ kind: 'mcp', clientId, userId: s.w.alice.id });

		const renewed = await renew(clientId, body.refresh_token);
		expect(renewed.status).toBe(200);
		const next = (await renewed.json()) as Record<string, string>;
		expect(next.access_token).not.toBe(body.access_token);
		expect(next.refresh_token).not.toBe(body.refresh_token);
	});

	it('gives the plugin its own scopes', async () => {
		const s = await setup(['use_grasshopper']);
		const code = (await connect(s, pluginQuery())).searchParams.get('code')!;
		const res = await redeem('selva-grasshopper', code, LOOPBACK);
		expect(((await res.json()) as { scope: string }).scope).toBe('read upload create_projects');
	});

	it('refuses a renewal once the option is gone', async () => {
		const s = await setup();
		const clientId = await registeredClient();
		const code = (await connect(s, authorizeQuery(clientId))).searchParams.get('code')!;
		const { refresh_token } = (await (await redeem(clientId, code)).json()) as Record<
			string,
			string
		>;
		await grantPlatformPermissions(s.tp, s.w.alice.id, []);
		const res = await renew(clientId, refresh_token);
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toBe('invalid_grant');
	});

	it('discovery offers refresh and says keys are off', async () => {
		await setup();
		const meta = (await (
			await serverMeta(event('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect(meta.grant_types_supported).toEqual(['authorization_code', 'refresh_token']);
		expect(meta.selva_api_keys_supported).toBe(false);
	});
});
