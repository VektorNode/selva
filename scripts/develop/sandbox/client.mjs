// An HTTP client that drives Selva as a browser would, signed in as anyone on the roster. Each
// provider has its own way in: a password, the header proxy's persona cookie, or a round trip
// through the fake Entra tenant.

import { createHmac } from 'node:crypto';
import { loadCompany, person, selvaEmail } from './company.mjs';

/** Same derivation as `setupToken` in @selvajs/platform/config. */
export function setupToken(hmacKey) {
	return createHmac('sha256', hmacKey.trim()).update('selva:setup:v1').digest('base64url');
}

export function client(appUrl) {
	const origin = new URL(appUrl).origin;
	const cookies = new Map();

	async function request(pathname, init = {}) {
		const headers = new Headers(init.headers);
		// SvelteKit refuses a form POST whose Origin isn't its own.
		headers.set('origin', origin);
		if (cookies.size > 0) {
			headers.set('cookie', [...cookies].map(([k, v]) => `${k}=${v}`).join('; '));
		}
		const res = await fetch(new URL(pathname, origin), { ...init, headers, redirect: 'manual' });
		for (const line of res.headers.getSetCookie()) {
			const [pair, ...attrs] = line.split(';');
			const at = pair.indexOf('=');
			const name = pair.slice(0, at).trim();
			const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a));
			if (expired) cookies.delete(name);
			else cookies.set(name, pair.slice(at + 1));
		}
		return res;
	}

	async function json(pathname, init = {}) {
		const res = await request(pathname, {
			...init,
			headers: { accept: 'application/json', 'content-type': 'application/json', ...init.headers },
			...(init.body !== undefined && typeof init.body !== 'string'
				? { body: JSON.stringify(init.body) }
				: {})
		});
		const text = await res.text();
		if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${pathname}: ${res.status} ${text}`);
		return text ? JSON.parse(text) : null;
	}

	/** A form action as `use:enhance` posts it: the outcome comes back as JSON, not a page. */
	async function action(pathname, fields) {
		const res = await request(pathname, {
			method: 'POST',
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' },
			body: new URLSearchParams(fields)
		});
		return res.json();
	}

	return { origin, cookies, request, json, action };
}

/**
 * One signed-in client per person, made on first use. `auth` decides how someone signs in;
 * `appUrl` is where a browser opens the app.
 */
export function sessions({ appUrl, auth }) {
	const company = loadCompany();
	const open = new Map();

	async function passwordLogin(api, p) {
		const login = await api.action('/login', {
			email: selvaEmail(company, auth, p),
			password: company.password
		});
		if (login.type !== 'redirect') {
			throw new Error(`${p.name} could not sign in: ${JSON.stringify(login)}`);
		}
	}

	/**
	 * The proxy maps the cookie to identity headers. Until an admin exists every other route
	 * answers "setup required", so /setup goes first: it is where the bootstrap admin is made.
	 */
	async function headerPersona(api, p) {
		api.cookies.set('sandbox_persona', p.key);
		await (await api.request('/setup')).arrayBuffer();
		const res = await api.request('/api/v1/me', { headers: { accept: 'application/json' } });
		if (!res.ok) throw new Error(`${p.name} is not let in by header auth: ${res.status}`);
	}

	/** start → fake authorize (skipping its page with login_hint) → callback. */
	async function entraRoundTrip(api, p, purpose) {
		const start = await api.request(
			`/auth/oauth/start?provider=azure&redirectTo=/library${purpose ? `&purpose=${purpose}` : ''}`
		);
		const authorize = start.headers.get('location');
		if (start.status !== 303 || !authorize) {
			throw new Error(
				`Entra sign-in for ${p.name} did not start: ${start.status} ${await start.text()}`
			);
		}
		const url = new URL(authorize);
		url.searchParams.set('login_hint', p.key);
		const fake = await fetch(url, { redirect: 'manual' });
		const callback = fake.headers.get('location');
		if (!callback) throw new Error(`The fake tenant did not sign ${p.name} in: ${fake.status}`);
		const back = await api.request(new URL(callback).pathname + new URL(callback).search);
		if (back.status !== 303 && back.status !== 302) {
			throw new Error(`Entra callback for ${p.name}: ${back.status} ${await back.text()}`);
		}
		if ((back.headers.get('location') ?? '').includes('/login')) {
			throw new Error(`Selva refused ${p.name}'s Entra sign-in (${back.headers.get('location')}).`);
		}
	}

	async function signIn(api, p) {
		if (auth === 'header') return headerPersona(api, p);
		if (auth === 'entra') return entraRoundTrip(api, p);
		return passwordLogin(api, p);
	}

	return {
		company,
		/** A client signed in as `key`. */
		async as(key) {
			if (open.has(key)) return open.get(key);
			const api = client(appUrl);
			await signIn(api, person(company, key));
			open.set(key, api);
			return api;
		},
		/** Seeds a client made elsewhere (the admin who claimed the instance). */
		adopt(key, api) {
			open.set(key, api);
		},
		/** A fresh client nobody is signed in to. */
		anonymous: () => client(appUrl),
		/** The admin's directory consent round trip: Graph is read with the token it leaves. */
		directoryConsent: (api, key) => entraRoundTrip(api, person(company, key), 'directory'),
		entraSignIn: (api, key) => entraRoundTrip(api, person(company, key)),
		headerSignIn: (api, key) => headerPersona(api, person(company, key))
	};
}
