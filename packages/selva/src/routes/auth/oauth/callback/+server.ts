import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { completeOidcSignIn } from '@selvajs/server/provisioning';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { destroySession, setIdpMarker, setSessionCookie } from '#lib/server/admin-auth.server.js';
import { hasSetupProof } from '#lib/server/auth-bootstrap.server.js';
import { publicUrl } from '#lib/server/origin.js';
import { getAuthProvider } from '#lib/server/providers.server.js';
import {
	OIDC_CALLBACK_PATH,
	oidcAuth,
	sessionHolder,
	signInDeps
} from '#lib/server/auth/oidc.server.js';
import { consumeOidcRoundTrip, isBrokerState } from '#lib/server/auth/oidcState.server.js';
import { finishBrokerRoundTrip } from '#lib/server/oauth/brokerCallback.server.js';

/** OAuth error codes are short snake_case words; anything else is not echoed into a log. */
const ERROR_CODE = /^[a-z_]{1,64}$/;

/**
 * GET /auth/oauth/callback?code=…&state=…  or  ?error=…&error_description=…
 *
 * Ends a round trip `/auth/oauth/start` began. A sign-in sets the session and the marker the
 * hook uses to restart an expired session silently. A directory round trip only leaves the
 * admin's directory token in provider memory; the session stays as it was.
 *
 * Every failed sign-in clears the marker and the session: the hook restarts the sign-in only
 * while the marker is there, so a leftover marker would loop. `error_description` is never
 * logged, it can carry the sign-in name.
 *
 * A `state` starting with `broker.` belongs to a consent page's round trip instead.
 */
export const GET: RequestHandler = async (event) => {
	const { url, cookies, locals } = event;
	if (isBrokerState(url.searchParams.get('state'))) return finishBrokerRoundTrip(event);
	const trip = consumeOidcRoundTrip(cookies, url.searchParams.get('state'));
	if (!trip) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'Sign-in session expired. Please try again.');
	}
	const oauth = oidcAuth();
	if (!oauth) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');
	const directoryTrip = trip.purpose === 'directory';

	function failed(reason: 'refused' | 'failed'): never {
		if (directoryTrip) redirect(303, withQuery(trip!.redirectTo, 'directory', reason));
		// Also drops the marker.
		destroySession(cookies);
		redirect(303, `/login?error=signin_${reason}`);
	}

	const idpError = url.searchParams.get('error');
	if (idpError !== null) {
		locals.log.warn('Identity provider refused the sign-in', {
			component: 'auth/oidc',
			purpose: trip.purpose,
			error: ERROR_CODE.test(idpError) ? idpError : 'unrecognised'
		});
		failed('refused');
	}

	// Checked before the code is redeemed: only the admin who started the round trip finishes it.
	const holder = directoryTrip ? await sessionHolder(cookies) : null;
	if (directoryTrip && !holder) {
		apiError(403, ApiErrorCode.FORBIDDEN, 'Sign in as an admin first.');
	}

	const code = url.searchParams.get('code');
	const result = code
		? await oauth.exchangeOAuthCode(code, {
				codeVerifier: trip.codeVerifier,
				nonce: trip.nonce,
				redirectUri: publicUrl(url).origin + OIDC_CALLBACK_PATH,
				extraScopes: directoryTrip ? getAuthProvider().directory?.consentScopes : undefined,
				expectedUserId: holder?.user.id
			})
		: null;
	if (!result) failed('failed');

	if (directoryTrip) {
		// The adapter refuses another account before it touches it; this catches one that doesn't.
		if (result.user.id !== holder!.user.id) {
			apiError(403, ApiErrorCode.FORBIDDEN, 'Use the account you are signed in with.');
		}
		redirect(303, trip.redirectTo);
	}

	const outcome = await completeOidcSignIn(signInDeps(locals.log), result, {
		setupProven: hasSetupProof(cookies)
	});
	if (outcome.kind === 'disabled') {
		destroySession(cookies);
		redirect(303, '/login?error=account_disabled');
	}

	setSessionCookie(cookies, result.sessionToken);
	setIdpMarker(cookies);
	redirect(303, trip.redirectTo);
};

function withQuery(path: string, key: string, value: string): string {
	const url = new URL(path, 'http://x');
	url.searchParams.set(key, value);
	return url.pathname + url.search;
}
