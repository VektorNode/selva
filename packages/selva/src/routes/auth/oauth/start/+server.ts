import { redirect } from '@sveltejs/kit';
import { ProviderError, type IOAuthAuth } from '@selvajs/platform';
import type { RequestHandler } from './$types';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { safeRedirectTarget } from '#lib/server/admin-auth.server.js';
import { publicUrl } from '#lib/server/origin.js';
import { getAuthProvider } from '#lib/server/providers.server.js';
import { OIDC_CALLBACK_PATH, oidcAuth, sessionHolder } from '#lib/server/auth/oidc.server.js';
import { newOidcRoundTrip, storeOidcRoundTrip } from '#lib/server/auth/oidcState.server.js';

type OAuthProviderId = Parameters<IOAuthAuth['getOAuthAuthorizationUrl']>[0];

/**
 * GET /auth/oauth/start?provider=azure&redirectTo=/library[&purpose=directory]
 *
 * Starts an OIDC round trip for a provider that enforces state, nonce and PKCE itself.
 * `purpose=directory` asks a signed-in admin for the directory scopes on top.
 *
 * The callback URL follows the address the browser used, so someone on the internal URL comes
 * back there. The provider refuses an address it wasn't configured with: a spoofed `Host` must
 * not choose where the code goes.
 */
export const GET: RequestHandler = async ({ url, cookies }) => {
	const oauth = oidcAuth();
	if (!oauth) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');

	const provider = url.searchParams.get('provider');
	if (!provider || !oauth.listProviders().includes(provider)) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'Unknown sign-in provider.');
	}

	const purpose = url.searchParams.get('purpose') === 'directory' ? 'directory' : 'signin';
	let extraScopes: readonly string[] | undefined;
	if (purpose === 'directory') {
		const directory = getAuthProvider().directory;
		if (!directory) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');
		const holder = await sessionHolder(cookies);
		const allowed =
			holder?.permissions.includes('instance_admin') ||
			holder?.permissions.includes('manage_instance_users');
		if (!allowed) apiError(403, ApiErrorCode.FORBIDDEN, 'Sign in as an admin first.');
		extraScopes = directory.consentScopes;
	}

	const trip = newOidcRoundTrip(
		purpose,
		safeRedirectTarget(url.searchParams.get('redirectTo'), '/library')
	);
	let authorizationUrl: string;
	try {
		authorizationUrl = await oauth.getOAuthAuthorizationUrl(
			provider as OAuthProviderId,
			trip.redirectTo,
			{
				state: trip.state,
				nonce: trip.nonce,
				codeChallenge: trip.codeChallenge,
				redirectUri: publicUrl(url).origin + OIDC_CALLBACK_PATH,
				extraScopes
			}
		);
	} catch (err) {
		if (err instanceof ProviderError && err.statusCode === 400) {
			apiError(400, ApiErrorCode.VALIDATION_FAILED, err.message);
		}
		throw err;
	}
	storeOidcRoundTrip(cookies, trip);
	redirect(303, authorizationUrl, { external: true });
};
