import { redirect, type RequestEvent } from '@sveltejs/kit';
import { admitUser, clientKind, OAuthError, type AuthorizeRequest } from '@selvajs/server/oauth';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { OIDC_CALLBACK_PATH, sessionHolder } from '#lib/server/auth/oidc.server.js';
import { consumeBrokerRoundTrip } from '#lib/server/auth/oidcState.server.js';
import { notAllowedText } from '#lib/server/oauth/brokerConsent.server.js';
import { brokerDeps, oauthServer } from '#lib/server/oauth/server.js';
import { publicUrl } from '#lib/server/origin.js';
import { getEventSink } from '#lib/server/providers.server.js';

/** OAuth error codes are short snake_case words; anything else is not echoed into a log. */
const ERROR_CODE = /^[a-z_]{1,64}$/;

/**
 * The callback of a broker round trip a consent page started. Ends at the client with a code
 * that carries the IdP's refresh token, or with `access_denied`, so the client stops waiting.
 * Never logs `error_description`: it can carry the sign-in name.
 */
export async function finishBrokerRoundTrip(event: RequestEvent): Promise<never> {
	const { url, cookies, locals } = event;
	const trip = consumeBrokerRoundTrip(cookies, url.searchParams.get('state'));
	if (!trip) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'Sign-in session expired. Please try again.');
	}
	const holder = await sessionHolder(cookies);
	if (!holder || holder.user.id !== trip.userId) {
		apiError(403, ApiErrorCode.FORBIDDEN, 'Sign in again, then connect the app again.');
	}

	const origin = publicUrl(url).origin;
	const oauth = oauthServer(origin);
	const deps = brokerDeps();
	if (!oauth?.brokered || !deps) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');

	let request: AuthorizeRequest;
	try {
		request = await oauth.parseAuthorizeRequest(new URLSearchParams(trip.query));
	} catch (err) {
		// Never redirected: the target is what can't be trusted.
		if (err instanceof OAuthError) apiError(400, ApiErrorCode.VALIDATION_FAILED, err.message);
		throw err;
	}
	const kind = clientKind(request.client.clientId);
	const log = locals.log.child({
		component: 'oauth-broker',
		userId: trip.userId,
		clientKind: kind
	});

	function denied(reason: string, description?: string): never {
		log.warn('Broker consent refused', { reason });
		redirect(303, oauth!.deny(request, description), { external: true });
	}

	const idpError = url.searchParams.get('error');
	if (idpError !== null) denied(ERROR_CODE.test(idpError) ? idpError : 'unrecognised');

	const code = url.searchParams.get('code');
	if (!code) denied('no_code');
	const redeemed = await deps.bearer.redeemCode(code, {
		kind,
		codeVerifier: trip.codeVerifier,
		redirectUri: origin + OIDC_CALLBACK_PATH
	});
	if (!redeemed.ok) denied(redeemed.reason);
	const { bearer, refreshToken } = redeemed.value;

	if (bearer.userId !== trip.userId) {
		denied('user_mismatch', 'The Microsoft account you used is not the one signed in to Selva.');
	}
	if (!bearer.kinds.includes(kind)) denied('kind_mismatch');
	// Records the token's app roles first, so a role granted in Entra since the last sign-in counts.
	const admitted = await admitUser(deps, bearer, kind, { readGroups: false });
	if (!admitted.ok) {
		denied(
			admitted.reason,
			admitted.reason === 'not_allowed'
				? notAllowedText(kind)
				: 'Your account may not connect this app.'
		);
	}

	// An interactive round trip at the IdP, so it counts as a sign-in.
	await deps.auth.touchLastLogin?.(trip.userId);
	await getEventSink().emit({
		type: 'oauth.client_authorized',
		userId: trip.userId,
		clientKind: kind,
		builtIn: request.client.builtIn,
		actorId: trip.userId
	});
	// The IdP's first access token is dropped; the token endpoint fetches a fresh one.
	redirect(303, oauth.approve(request, { kind: 'broker', userId: trip.userId, refreshToken }), {
		external: true
	});
}
