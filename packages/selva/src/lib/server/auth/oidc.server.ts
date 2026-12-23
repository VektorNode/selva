import type { Cookies } from '@sveltejs/kit';
import type { AuthUser, ILogger, IOAuthAuth } from '@selvajs/platform';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import type { SignInDeps } from '@selvajs/server/provisioning';
import { bootstrapUserSession } from '#lib/server/auth-bootstrap.server.js';
import { getSessionToken } from '#lib/server/admin-auth.server.js';
import { userStatusDeps } from '#lib/server/admin/instanceAdmins.server.js';
import { reconcileDeps } from '#lib/server/provisioning.server.js';
import { getAuthProvider, getDataProvider, getTenancy } from '#lib/server/providers.server.js';

export const OIDC_CALLBACK_PATH = '/auth/oauth/callback';

/** The provider's OAuth capability when it runs the `/auth/oauth/*` flow, else null. */
export function oidcAuth(): IOAuthAuth | null {
	const oauth = getAuthProvider().oauth;
	return oauth?.flow === 'oidc' ? oauth : null;
}

/**
 * The signed-in user behind `admin_session`, with their platform permissions. `/auth/` is a
 * public prefix and the hook attaches no session there, so the routes that need one read it
 * here, through the same check the hook runs.
 */
export async function sessionHolder(
	cookies: Cookies
): Promise<{ user: AuthUser; permissions: string[] } | null> {
	const token = getSessionToken(cookies);
	if (!token) return null;
	const user = await getAuthProvider().verifyToken(token);
	if (!user || user.disabled) return null;
	const permissions = await getDataProvider().permissions.getFor(SYSTEM_CONTEXT, user.id);
	return { user, permissions };
}

export function signInDeps(log: ILogger): SignInDeps {
	return {
		...reconcileDeps(log),
		...userStatusDeps(log),
		userProfile: getDataProvider().userProfile,
		tenancy: getTenancy(),
		bootstrap: bootstrapUserSession
	};
}
