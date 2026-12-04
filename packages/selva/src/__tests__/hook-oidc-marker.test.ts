import { afterEach, describe, expect, it } from 'vitest';
import {
	freshProviders,
	grantPlatformPermissions,
	installOidcShim,
	seedUser,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { getBootHealth } from '#lib/server/bootHealth.server.js';
import { handle } from '../hooks.server';
import { actions as logoutActions } from '../routes/logout/+page.server';
import { load as loginLoad } from '../routes/login/+page.server';
import { ORIGIN, hookEvent, reached } from './hook-requests';

/**
 * An expired OIDC session arrives as no session cookie at all. The marker a completed sign-in
 * leaves tells the hook to restart the sign-in with the IdP instead of showing /login, which
 * only makes sense for a page GET.
 */

let tp: TestProviders | null = null;

afterEach(async () => {
	await getBootHealth();
	await tp?.cleanup();
	tp = null;
});

async function setup(opts: { oidc: boolean }) {
	tp = await freshProviders();
	const admin = await seedUser(tp, 'admin@selva.test');
	await grantPlatformPermissions(tp, admin.id, ['instance_admin']);
	if (opts.oidc) installOidcShim(tp, { origins: [ORIGIN] });
	return tp;
}

async function outcome(event: ReturnType<typeof hookEvent>) {
	try {
		const res = await handle({ event, resolve: reached() });
		return { status: res.status, location: res.headers.get('location') ?? undefined };
	} catch (thrown) {
		const r = thrown as { status: number; location: string };
		return { status: r.status, location: r.location };
	}
}

const MARKER = { selva_idp: 'oidc' };

describe('hook: expired OIDC session', () => {
	it('restarts the sign-in for a page GET that carries the marker', async () => {
		await setup({ oidc: true });
		const res = await outcome(hookEvent('/projects?tab=mine', { cookies: MARKER }));
		expect(res).toEqual({
			status: 303,
			location: '/auth/oauth/start?provider=azure&redirectTo=%2Fprojects%3Ftab%3Dmine'
		});
	});

	it('sends a page GET without the marker to /login', async () => {
		await setup({ oidc: true });
		const res = await outcome(hookEvent('/projects'));
		expect(res.location).toBe('/login?redirectTo=%2Fprojects');
	});

	it('sends a POST to /login even with the marker', async () => {
		await setup({ oidc: true });
		const res = await outcome(
			hookEvent('/projects', {
				method: 'POST',
				cookies: MARKER,
				headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
				body: 'a=1'
			})
		);
		expect(res.location).toBe('/login?redirectTo=%2Fprojects');
	});

	it('answers a JSON route with 401 even with the marker', async () => {
		await setup({ oidc: true });
		const res = await outcome(hookEvent('/api/v1/projects', { cookies: MARKER }));
		expect(res.status).toBe(401);
	});

	it('ignores the marker when the provider does not run the OIDC flow', async () => {
		await setup({ oidc: false });
		const res = await outcome(hookEvent('/projects', { cookies: MARKER }));
		expect(res.location).toBe('/login?redirectTo=%2Fprojects');
	});
});

function jarCookies(jar: Map<string, string>) {
	return {
		get: (name: string) => jar.get(name),
		set: (name: string, value: string) => void jar.set(name, value),
		delete: (name: string) => void jar.delete(name),
		getAll: () => [...jar].map(([name, value]) => ({ name, value }))
	};
}

describe('who clears the marker', () => {
	it('sign-out', async () => {
		await setup({ oidc: true });
		const jar = new Map(Object.entries(MARKER));
		await logoutActions.default({ cookies: jarCookies(jar) } as never).catch(() => {});
		expect(jar.has('selva_idp')).toBe(false);
	});

	it('the /login loader', async () => {
		await setup({ oidc: true });
		const jar = new Map(Object.entries(MARKER));
		const data = (await loginLoad({
			locals: {},
			cookies: jarCookies(jar),
			url: new URL(`${ORIGIN}/login`),
			request: new Request(`${ORIGIN}/login`)
		} as never)) as { oauthFlow: string };
		expect(jar.has('selva_idp')).toBe(false);
		expect(data.oauthFlow).toBe('oidc');
	});
});
