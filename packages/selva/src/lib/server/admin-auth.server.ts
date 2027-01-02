import type { Cookies } from '@sveltejs/kit';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { env } from '#lib/server/env.js';
import {
	addressKeysCollapsed,
	createLoginRateLimiter,
	declaredBodySizeExceeds,
	safeRedirectTarget
} from '@selvajs/server/http';

const SESSION_COOKIE_NAME = 'admin_session';
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 hours
const REFRESH_COOKIE_NAME = 'admin_refresh';
// Longer-lived than the access token so the middleware can mint new access
// tokens silently. 30 days matches Supabase's default.
const REFRESH_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// ============================================================================
// Login rate limiter
// ============================================================================
// This app's instance of the shared two-bucket login limiter, plus the
// deployment check it cannot make for itself. The policy — why two buckets,
// why failures rather than attempts, why the account cap is looser — lives in
// `@selvajs/server/http`.

const loginRateLimiter = createLoginRateLimiter();

export const reserveLoginAttempt = loginRateLimiter.reserve;

export function checkRateLimit(
	ip: string,
	email?: string
): { allowed: boolean; retryAfter?: number } {
	return loginRateLimiter.check(ip, email);
}

export function recordFailedAttempt(ip: string, email?: string): void {
	loginRateLimiter.recordFailure(ip, email);
}

export function clearRateLimit(ip: string, email?: string): void {
	loginRateLimiter.clear(ip, email);
}

// The address-collapse failure mode is invisible in normal operation — the app
// looks fine right up until the first five failed logins lock everyone out. So
// say it out loud, once, the first time a real request arrives showing it.
let addressWarningIssued = false;

export function warnIfAddressKeysCollapse(
	ip: string,
	log: { warn(message: string, fields?: Record<string, unknown>): void }
): void {
	if (addressWarningIssued) return;
	// ORIGIN is the proxy tell (see `checkClientAddress`). Without it, loopback is
	// a genuine local caller, e.g. `vite dev`.
	if (!env.ORIGIN) return;
	if (!addressKeysCollapsed(ip, Boolean(env.ADDRESS_HEADER))) return;
	addressWarningIssued = true;
	log.warn(
		'Login rate limiting is keyed to the loopback address for every request. ' +
			'The app is behind a proxy but ADDRESS_HEADER is unset, so getClientAddress() ' +
			'returns the socket peer and all clients share one bucket — five failed logins ' +
			'lock out the whole instance. Set ADDRESS_HEADER=X-Forwarded-For and XFF_DEPTH ' +
			'to your proxy count (see .env.example).',
		{ component: 'auth/rate-limit' }
	);
}

// ============================================================================
// Session management (cookie I/O — SvelteKit transport layer)
// ============================================================================

/**
 * Whether cookies carry the `Secure` flag. A browser drops a Secure cookie
 * over plain http, so sign-in would appear to work and then not stick:
 * an `http://` ORIGIN turns the flag off unless ALLOW_INSECURE_COOKIES says
 * otherwise. Pass it to deletes too: SvelteKit sends a delete as Secure by
 * default, and a browser on http ignores that, so sign-out wouldn't stick.
 */
export function cookiesAreSecure(): boolean {
	if (process.env.NODE_ENV !== 'production') return false;
	const override = env.ALLOW_INSECURE_COOKIES?.trim().toLowerCase();
	if (override) return !['true', '1', 'yes', 'on'].includes(override);
	return !(env.ORIGIN ?? '').startsWith('http://');
}

/**
 * `__Host-<name>` whenever cookies are secure. The prefix makes the browser refuse the cookie
 * from a sibling subdomain (`Domain=`), so another host under the same domain can't plant one.
 * Browsers also refuse it over plain http, hence the unprefixed name there.
 */
export function hostCookieName(name: string, secure = cookiesAreSecure()): string {
	return secure ? `__Host-${name}` : name;
}
// The token itself is always minted by the auth provider (local = HMAC,
// Supabase = JWT) as part of `verifyLogin`; these helpers only handle cookies.
export function setSessionCookie(cookies: Cookies, sessionToken: string): void {
	const isSecure = cookiesAreSecure();

	cookies.set(hostCookieName(SESSION_COOKIE_NAME, isSecure), sessionToken, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isSecure,
		maxAge: SESSION_MAX_AGE_MS / 1000
	});
}

/** Call before `destroySession` — logout needs the token to revoke it provider-side. */
export function getSessionToken(cookies: Cookies): string | undefined {
	return cookies.get(hostCookieName(SESSION_COOKIE_NAME));
}

export function destroySession(cookies: Cookies): void {
	const secure = cookiesAreSecure();
	cookies.delete(hostCookieName(SESSION_COOKIE_NAME, secure), { path: '/', secure });
	cookies.delete(hostCookieName(REFRESH_COOKIE_NAME, secure), { path: '/', secure });
	clearIdpMarker(cookies);
}

// ============================================================================
// OIDC marker
// ============================================================================
// The session cookie's max age is the session's, so an expired session arrives as no cookie
// at all. This marker outlives it and tells the hook to restart the OIDC sign-in silently
// instead of showing /login. Every path that ends in /login clears it, or the restart loops.

const IDP_MARKER_COOKIE = 'selva_idp';
const IDP_MARKER_MAX_AGE_S = 30 * 24 * 60 * 60;

export function setIdpMarker(cookies: Cookies): void {
	cookies.set(hostCookieName(IDP_MARKER_COOKIE), 'oidc', {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: cookiesAreSecure(),
		maxAge: IDP_MARKER_MAX_AGE_S
	});
}

// The unprefixed name is still read and cleared: markers set before the prefix live 30 days.
export function hasIdpMarker(cookies: Pick<Cookies, 'get'>): boolean {
	return (
		cookies.get(hostCookieName(IDP_MARKER_COOKIE)) === 'oidc' ||
		cookies.get(IDP_MARKER_COOKIE) === 'oidc'
	);
}

export function clearIdpMarker(cookies: Cookies): void {
	for (const name of new Set([hostCookieName(IDP_MARKER_COOKIE), IDP_MARKER_COOKIE])) {
		if (cookies.get(name) !== undefined) {
			cookies.delete(name, { path: '/', secure: cookiesAreSecure() });
		}
	}
}

/**
 * Refresh-token cookie for the OAuth/Supabase flow — `hooks.server.ts`'s
 * session-refresh middleware swaps an expired access token for a fresh one
 * using this. Local/HMAC sessions don't need it.
 */
export function setRefreshCookie(cookies: Cookies, refreshToken: string): void {
	const isSecure = cookiesAreSecure();
	cookies.set(hostCookieName(REFRESH_COOKIE_NAME, isSecure), refreshToken, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: isSecure,
		maxAge: REFRESH_MAX_AGE_MS / 1000
	});
}

export function getRefreshToken(cookies: Cookies): string | undefined {
	return cookies.get(hostCookieName(REFRESH_COOKIE_NAME));
}

export function clearRefreshCookie(cookies: Cookies): void {
	const secure = cookiesAreSecure();
	cookies.delete(hostCookieName(REFRESH_COOKIE_NAME, secure), { path: '/', secure });
}

// ============================================================================
// HTTP hardening (bindings over @selvajs/server/http)
// ============================================================================
/**
 * Rejects a request whose declared `Content-Length` exceeds `maxBytes` — a
 * per-route lower bound under the global adapter-node `BODY_SIZE_LIMIT`
 * (which must stay high enough for 50MB .gh uploads). Throws 413 before the
 * body is read; see `declaredBodySizeExceeds` for the chunked-encoding caveat.
 */
export function requireMaxBodySize(request: Request, maxBytes: number): void {
	if (declaredBodySizeExceeds(request.headers, maxBytes)) {
		apiError(
			413,
			ApiErrorCode.VALIDATION_FAILED,
			'Request body exceeds the limit for this endpoint.'
		);
	}
}

export { safeRedirectTarget };
