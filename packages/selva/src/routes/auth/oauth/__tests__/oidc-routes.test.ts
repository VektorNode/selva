import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	call,
	freshProviders,
	grantPlatformPermissions,
	installOidcShim,
	seedUser,
	sessionTokenFor,
	silentLog,
	type OidcShim,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { GET as start } from '../start/+server.js';
import { GET as callback } from '../callback/+server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

const ORIGIN = 'https://selva.test';
const INTERNAL = 'https://selva.intern.test';

async function setup(origins = [ORIGIN]): Promise<{ tp: TestProviders; shim: OidcShim }> {
	tp = await freshProviders();
	const admin = await seedUser(tp, 'admin@selva.test');
	// An admin exists, so nothing bootstraps one by accident.
	await grantPlatformPermissions(tp, admin.id, ['instance_admin']);
	return { tp, shim: installOidcShim(tp, { origins }) };
}

const locals = { log: silentLog };

function startRequest(jar: Map<string, string>, query: string, origin = ORIGIN) {
	return call(start, { locals, url: `${origin}/auth/oauth/start?${query}`, cookies: jar });
}

/** Runs the start route and returns the `state` it handed the IdP. */
async function begin(jar: Map<string, string>, query: string, origin = ORIGIN): Promise<string> {
	const res = await startRequest(jar, query, origin);
	expect(res.status).toBe(303);
	return new URL(res.location!).searchParams.get('state')!;
}

function finish(jar: Map<string, string>, query: string, origin = ORIGIN) {
	return call(callback, { locals, url: `${origin}/auth/oauth/callback?${query}`, cookies: jar });
}

describe('/auth/oauth/start', () => {
	it('answers 404 when the provider does not run the OIDC flow', async () => {
		tp = await freshProviders();
		const res = await startRequest(new Map(), 'provider=azure');
		expect(res.status).toBe(404);
	});

	it('refuses a provider the auth provider does not list', async () => {
		await setup();
		expect((await startRequest(new Map(), 'provider=google')).status).toBe(400);
	});

	it('sends each listed origin its own callback URL', async () => {
		const { shim } = await setup([ORIGIN, INTERNAL]);

		await begin(new Map(), 'provider=azure', ORIGIN);
		await begin(new Map(), 'provider=azure', INTERNAL);

		expect(shim.authorizeRequests.map((r) => r.redirectUri)).toEqual([
			`${ORIGIN}/auth/oauth/callback`,
			`${INTERNAL}/auth/oauth/callback`
		]);
	});

	it('refuses an origin that is not listed, before anything goes to the IdP', async () => {
		const { shim } = await setup([ORIGIN]);
		const jar = new Map<string, string>();

		const res = await startRequest(jar, 'provider=azure', 'https://spoofed.test');

		expect(res.status).toBe(400);
		expect(res.location).toBeUndefined();
		expect(shim.authorizeRequests).toEqual([]);
		expect(jar.size).toBe(0);
	});

	it('asks for PKCE with S256 material and a nonce, and keeps them out of the URL', async () => {
		const { shim } = await setup();
		await begin(new Map(), 'provider=azure');
		const [request] = shim.authorizeRequests;
		expect(request.state).toMatch(/^signin\./);
		expect(request.codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(request.nonce).toBeTruthy();
		expect(request.extraScopes).toBeUndefined();
	});

	it('purpose=directory without a session → 403', async () => {
		await setup();
		expect((await startRequest(new Map(), 'provider=azure&purpose=directory')).status).toBe(403);
	});

	it('purpose=directory for a user without manage_instance_users → 403', async () => {
		const { tp } = await setup();
		const plain = await seedUser(tp, 'plain@selva.test');
		const jar = new Map([['admin_session', sessionTokenFor(plain.id)]]);
		expect((await startRequest(jar, 'provider=azure&purpose=directory')).status).toBe(403);
	});

	it('purpose=directory adds the directory scopes for an admin', async () => {
		const { tp, shim } = await setup();
		const admin = await tp.authUsers.findByEmail('admin@selva.test');
		const jar = new Map([['admin_session', sessionTokenFor(admin!.id)]]);
		const state = await begin(jar, 'provider=azure&purpose=directory');
		expect(state).toMatch(/^directory\./);
		expect(shim.authorizeRequests[0].extraScopes).toEqual(['directory.read']);
	});
});

describe('/auth/oauth/callback', () => {
	it('signs in, sets the session and the marker, and returns to redirectTo', async () => {
		const { shim } = await setup();
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		const state = await begin(jar, 'provider=azure&redirectTo=%2Fprojects');

		const res = await finish(jar, `code=good&state=${state}`);

		expect(res.status).toBe(303);
		expect(res.location).toBe('/projects');
		expect(jar.get('admin_session')).toBeTruthy();
		expect(jar.get('selva_idp')).toBe('oidc');
		const [{ exchange }] = shim.exchanges;
		expect(exchange?.redirectUri).toBe(`${ORIGIN}/auth/oauth/callback`);
		expect(exchange?.codeVerifier).toBeTruthy();
		expect(exchange?.nonce).toBe(shim.authorizeRequests[0].nonce);
	});

	it('refuses a state that does not match the cookie, and clears the cookie', async () => {
		const { shim } = await setup();
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		await begin(jar, 'provider=azure');

		const res = await finish(jar, 'code=good&state=signin.forged');

		expect(res.status).toBe(400);
		expect(shim.exchanges).toEqual([]);
		expect([...jar.keys()].some((k) => k.startsWith('oauth_state_'))).toBe(false);
	});

	it('refuses a tampered cookie', async () => {
		const { shim } = await setup();
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		const state = await begin(jar, 'provider=azure&redirectTo=%2Fprojects');
		const [payload, mac] = jar.get('oauth_state_signin')!.split('.');
		const sealed = JSON.parse(Buffer.from(payload, 'base64url').toString());
		sealed.r = '/admin';
		jar.set(
			'oauth_state_signin',
			`${Buffer.from(JSON.stringify(sealed)).toString('base64url')}.${mac}`
		);

		expect((await finish(jar, `code=good&state=${state}`)).status).toBe(400);
	});

	it('an open redirect in redirectTo falls back to /library', async () => {
		const { shim } = await setup();
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		const state = await begin(jar, 'provider=azure&redirectTo=%2F%2Fevil.test');

		const res = await finish(jar, `code=good&state=${state}`);

		expect(res.location).toBe('/library');
	});

	it('an IdP error clears the session and the marker and lands on /login', async () => {
		const { tp } = await setup();
		const someone = await seedUser(tp, 'someone@selva.test');
		const jar = new Map<string, string>([
			['admin_session', sessionTokenFor(someone.id)],
			['selva_idp', 'oidc']
		]);
		const state = await begin(jar, 'provider=azure');

		const res = await finish(
			jar,
			`error=access_denied&error_description=someone%40selva.test&state=${state}`
		);

		expect(res.location).toBe('/login?error=signin_refused');
		expect(jar.has('admin_session')).toBe(false);
		expect(jar.has('selva_idp')).toBe(false);
	});

	it('a failed exchange clears the session and the marker', async () => {
		await setup();
		const jar = new Map<string, string>([
			['admin_session', 'stale'],
			['selva_idp', 'oidc']
		]);
		const state = await begin(jar, 'provider=azure');

		const res = await finish(jar, `code=unknown&state=${state}`);

		expect(res.location).toBe('/login?error=signin_failed');
		expect(jar.has('admin_session')).toBe(false);
		expect(jar.has('selva_idp')).toBe(false);
	});

	it('a disabled account is refused and ends on /login', async () => {
		const { tp, shim } = await setup();
		const gone = await seedUser(tp, 'gone@selva.test');
		await tp.config.auth.disableUser(gone.id);
		shim.codes.set('good', 'gone@selva.test');
		const jar = new Map<string, string>([['selva_idp', 'oidc']]);
		const state = await begin(jar, 'provider=azure');

		const res = await finish(jar, `code=good&state=${state}`);

		expect(res.location).toBe('/login?error=account_disabled');
		expect(jar.has('admin_session')).toBe(false);
		expect(jar.has('selva_idp')).toBe(false);
	});

	describe('purpose=directory', () => {
		async function directoryTrip(tp: TestProviders, shim: OidcShim, code: string) {
			const admin = await tp.authUsers.findByEmail('admin@selva.test');
			const session = sessionTokenFor(admin!.id);
			const jar = new Map([['admin_session', session]]);
			const state = await begin(jar, 'provider=azure&purpose=directory&redirectTo=%2Fadmin');
			return { jar, state, session, code, shim };
		}

		it('returns to redirectTo and leaves the session alone', async () => {
			const { tp, shim } = await setup();
			shim.codes.set('admin-code', 'admin@selva.test');
			const { jar, state, session } = await directoryTrip(tp, shim, 'admin-code');

			const res = await finish(jar, `code=admin-code&state=${state}`);

			expect(res.status).toBe(303);
			expect(res.location).toBe('/admin');
			expect(jar.get('admin_session')).toBe(session);
			expect(shim.exchanges[0].exchange?.extraScopes).toEqual(['directory.read']);
			// The adapter refuses any other account before it creates or links one.
			const admin = await tp.authUsers.findByEmail('admin@selva.test');
			expect(shim.exchanges[0].exchange?.expectedUserId).toBe(admin!.id);
		});

		it('another account than the signed-in one → 403, no session change', async () => {
			const { tp, shim } = await setup();
			shim.codes.set('other-code', 'other@selva.test');
			const { jar, state, session } = await directoryTrip(tp, shim, 'other-code');

			const res = await finish(jar, `code=other-code&state=${state}`);

			expect(res.status).toBe(403);
			expect(jar.get('admin_session')).toBe(session);
		});

		it('without a session → 403 before the code is redeemed', async () => {
			const { tp, shim } = await setup();
			shim.codes.set('admin-code', 'admin@selva.test');
			const { jar, state } = await directoryTrip(tp, shim, 'admin-code');
			jar.delete('admin_session');

			expect((await finish(jar, `code=admin-code&state=${state}`)).status).toBe(403);
			expect(shim.exchanges).toEqual([]);
		});

		it('an IdP refusal returns to the page and keeps the session', async () => {
			const { tp, shim } = await setup();
			const { jar, state, session } = await directoryTrip(tp, shim, 'x');

			const res = await finish(jar, `error=consent_required&state=${state}`);

			expect(res.location).toBe('/admin?directory=refused');
			expect(jar.get('admin_session')).toBe(session);
		});
	});

	it('a sign-in and a directory round trip started in two tabs both complete', async () => {
		const { tp, shim } = await setup();
		shim.codes.set('admin-code', 'admin@selva.test');
		shim.codes.set('new-code', 'new@selva.test');
		const admin = await tp.authUsers.findByEmail('admin@selva.test');
		const jar = new Map([['admin_session', sessionTokenFor(admin!.id)]]);

		const directoryState = await begin(jar, 'provider=azure&purpose=directory&redirectTo=%2Fadmin');
		const signinState = await begin(jar, 'provider=azure&redirectTo=%2Fprojects');

		expect((await finish(jar, `code=admin-code&state=${directoryState}`)).location).toBe('/admin');
		expect((await finish(jar, `code=new-code&state=${signinState}`)).location).toBe('/projects');
	});
});

describe('round-trip cookie', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it('is refused once its signed expiry has passed, whatever the cookie jar kept', async () => {
		const { shim } = await setup();
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		const state = await begin(jar, 'provider=azure');

		const later = Date.now() + 11 * 60 * 1000;
		vi.spyOn(Date, 'now').mockReturnValue(later);

		expect((await finish(jar, `code=good&state=${state}`)).status).toBe(400);
		expect(shim.exchanges).toEqual([]);
	});

	it('is named __Host-… when cookies are secure, and still completes', async () => {
		const { shim } = await setup();
		vi.stubEnv('NODE_ENV', 'production');
		shim.codes.set('good', 'new@selva.test');
		const jar = new Map<string, string>();
		const state = await begin(jar, 'provider=azure');

		expect(jar.has('__Host-oauth_state_signin')).toBe(true);
		expect(jar.has('oauth_state_signin')).toBe(false);

		const res = await finish(jar, `code=good&state=${state}`);
		expect(res.status).toBe(303);
		expect(jar.get('__Host-selva_idp')).toBe('oidc');
	});
});
