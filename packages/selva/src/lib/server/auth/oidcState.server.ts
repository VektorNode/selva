/**
 * The OIDC round trip's secrets between `/auth/oauth/start` and `/auth/oauth/callback`:
 * `state`, `nonce`, the PKCE verifier, where to go afterwards and what the round trip is for.
 *
 * Kept in a cookie, not server memory, like `oauthState.server.ts`, and signed, because the
 * callback trusts `r` and `p` from it. One cookie per purpose, so a sign-in in one tab and a
 * directory consent in another don't overwrite each other. `state` starts with the purpose,
 * which tells the callback which cookie to read.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { env } from '#lib/server/env.js';
import { cookiesAreSecure, hostCookieName } from '#lib/server/admin-auth.server.js';

export const OIDC_PURPOSES = ['signin', 'directory'] as const;
export type OidcPurpose = (typeof OIDC_PURPOSES)[number];

export interface OidcRoundTrip {
	state: string;
	nonce: string;
	codeVerifier: string;
	codeChallenge: string;
	/** Same-origin path, already through `safeRedirectTarget`. */
	redirectTo: string;
	purpose: OidcPurpose;
}

interface Sealed {
	s: string;
	n: string;
	v: string;
	r: string;
	p: OidcPurpose;
	/** Expiry, epoch ms. Signed with the rest, so the cookie's max age isn't the only limit. */
	e: number;
}

const COOKIE_PREFIX = 'oauth_state_';
// A consent screen or MFA prompt takes a while; a stolen cookie is worthless after this.
const MAX_AGE_S = 10 * 60;

const expiry = () => Date.now() + MAX_AGE_S * 1000;
const live = (e: unknown) => typeof e === 'number' && Date.now() < e;

const random = () => randomBytes(32).toString('base64url');

/** Derived, so a value signed here never verifies as any other HMAC-signed Selva value. */
function stateKey(): Buffer {
	const secret = env.SELVA_HMAC_KEY;
	if (!secret) throw new Error('SELVA_HMAC_KEY is required for OIDC sign-in');
	return createHmac('sha256', secret).update('selva/oidc-state/v1').digest();
}

function sign(payload: string): string {
	return createHmac('sha256', stateKey()).update(payload).digest('base64url');
}

function sameText(a: string, b: string): boolean {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

/** Fresh secrets for one round trip. Nothing is stored until `storeOidcRoundTrip`. */
export function newOidcRoundTrip(purpose: OidcPurpose, redirectTo: string): OidcRoundTrip {
	const codeVerifier = random();
	return {
		state: `${purpose}.${random()}`,
		nonce: random(),
		codeVerifier,
		codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url'),
		redirectTo,
		purpose
	};
}

export function storeOidcRoundTrip(cookies: Cookies, trip: OidcRoundTrip): void {
	const sealed: Sealed = {
		s: trip.state,
		n: trip.nonce,
		v: trip.codeVerifier,
		r: trip.redirectTo,
		p: trip.purpose,
		e: expiry()
	};
	const payload = Buffer.from(JSON.stringify(sealed)).toString('base64url');
	cookies.set(hostCookieName(COOKIE_PREFIX + trip.purpose), `${payload}.${sign(payload)}`, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: cookiesAreSecure(),
		maxAge: MAX_AGE_S
	});
}

/**
 * The round trip `state` belongs to, or null. Clears the cookie either way: one attempt per
 * round trip, so a failed one leaves nothing to retry with.
 */
export function consumeOidcRoundTrip(
	cookies: Cookies,
	state: string | null
): Omit<OidcRoundTrip, 'codeChallenge'> | null {
	const purpose = OIDC_PURPOSES.find((p) => state?.startsWith(`${p}.`));
	if (!state || !purpose) return null;

	const name = hostCookieName(COOKIE_PREFIX + purpose);
	const raw = cookies.get(name);
	cookies.delete(name, { path: '/', secure: cookiesAreSecure() });
	if (!raw) return null;

	const [payload, mac, extra] = raw.split('.');
	if (!payload || !mac || extra !== undefined || !sameText(mac, sign(payload))) return null;

	let sealed: Sealed;
	try {
		sealed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as Sealed;
	} catch {
		return null;
	}
	if (
		sealed.p !== purpose ||
		!live(sealed.e) ||
		typeof sealed.s !== 'string' ||
		!sameText(sealed.s, state)
	) {
		return null;
	}
	return {
		state: sealed.s,
		nonce: sealed.n,
		codeVerifier: sealed.v,
		redirectTo: sealed.r,
		purpose
	};
}

// ============================================================================
// Broker round trip
// ============================================================================

/**
 * The round trip a consent page starts when the auth provider brokers API tokens: Selva signs
 * the user in at the IdP for the client's scope. `query` is the client's authorize query, which
 * the callback re-parses instead of trusting stored fields.
 */
export interface BrokerRoundTrip {
	state: string;
	codeVerifier: string;
	codeChallenge: string;
	userId: string;
	query: string;
}

interface SealedBroker {
	p: 'broker';
	s: string;
	v: string;
	u: string;
	q: string;
	e: number;
}

const BROKER_COOKIE = `${COOKIE_PREFIX}broker`;
// Browsers drop a cookie past about 4 KB without a word; this leaves room for the attributes.
const MAX_COOKIE_BYTES = 3_800;

export function newBrokerRoundTrip(userId: string, query: string): BrokerRoundTrip {
	const codeVerifier = random();
	return {
		state: `broker.${random()}`,
		codeVerifier,
		codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url'),
		userId,
		query
	};
}

export function isBrokerState(state: string | null): boolean {
	return state?.startsWith('broker.') ?? false;
}

/** False when the cookie would be too large to set: a client registration with many long URIs. */
export function storeBrokerRoundTrip(cookies: Cookies, trip: BrokerRoundTrip): boolean {
	const sealed: SealedBroker = {
		p: 'broker',
		s: trip.state,
		v: trip.codeVerifier,
		u: trip.userId,
		q: trip.query,
		e: expiry()
	};
	const payload = Buffer.from(JSON.stringify(sealed)).toString('base64url');
	const value = `${payload}.${sign(payload)}`;
	if (value.length > MAX_COOKIE_BYTES) return false;
	cookies.set(hostCookieName(BROKER_COOKIE), value, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: cookiesAreSecure(),
		maxAge: MAX_AGE_S
	});
	return true;
}

/** The broker round trip `state` belongs to, or null. Clears the cookie either way. */
export function consumeBrokerRoundTrip(
	cookies: Cookies,
	state: string | null
): Omit<BrokerRoundTrip, 'codeChallenge'> | null {
	if (!state || !isBrokerState(state)) return null;
	const name = hostCookieName(BROKER_COOKIE);
	const raw = cookies.get(name);
	cookies.delete(name, { path: '/', secure: cookiesAreSecure() });
	if (!raw) return null;

	const [payload, mac, extra] = raw.split('.');
	if (!payload || !mac || extra !== undefined || !sameText(mac, sign(payload))) return null;

	let sealed: SealedBroker;
	try {
		sealed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as SealedBroker;
	} catch {
		return null;
	}
	if (
		sealed.p !== 'broker' ||
		!live(sealed.e) ||
		typeof sealed.s !== 'string' ||
		typeof sealed.v !== 'string' ||
		typeof sealed.u !== 'string' ||
		typeof sealed.q !== 'string' ||
		!sameText(sealed.s, state)
	) {
		return null;
	}
	return { state: sealed.s, codeVerifier: sealed.v, userId: sealed.u, query: sealed.q };
}
