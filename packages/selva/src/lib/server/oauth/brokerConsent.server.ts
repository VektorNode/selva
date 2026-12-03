import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { brokerConsentOffer, type BrokerConsentOffer } from '@selvajs/server/handlers';
import { clientKind, type AuthorizeRequest, type ClientKind } from '@selvajs/server/oauth';
import { toApiRequest } from '#lib/server/api/sveltekit.js';
import { OIDC_CALLBACK_PATH } from '#lib/server/auth/oidc.server.js';
import { newBrokerRoundTrip, storeBrokerRoundTrip } from '#lib/server/auth/oidcState.server.js';
import { publicUrl } from '#lib/server/origin.js';
import { getAuthProvider } from '#lib/server/providers.server.js';

const OPTION_NAME: Record<ClientKind, string> = {
	mcp: 'MCP allowed',
	grasshopper: 'Grasshopper allowed'
};

function problemText(
	reason: Extract<BrokerConsentOffer, { ok: false }>['reason'],
	kind: ClientKind
): string {
	switch (reason) {
		case 'no_org':
			return 'Your account can’t give an app this access in your current organization.';
		case 'not_linked':
			return 'This account signs in with a password. Connecting an app needs a Microsoft sign-in.';
		case 'not_allowed':
			return `Your account isn’t allowed to connect ${kind === 'mcp' ? 'MCP clients' : 'Grasshopper'}. Ask an admin for “${OPTION_NAME[kind]}”.`;
	}
}

/**
 * The consent page under a broker: one level, everything the client kind may do, in the
 * acting organization. The access lasts while the user holds the option, so no days.
 */
export async function brokerConsentPage(event: RequestEvent, request: AuthorizeRequest) {
	const offer = await brokerConsentOffer(toApiRequest(event), request.client);
	if (!offer.ok) {
		return {
			ok: false as const,
			problem: problemText(offer.reason, clientKind(request.client.clientId))
		};
	}
	return {
		ok: true as const,
		level: {
			access: offer.kind === 'mcp' ? ('write_and_solve' as const) : ('upload' as const),
			createsProjects: offer.scopes.includes('create_projects'),
			changes: offer.scopes.includes('write'),
			orgs: [offer.org],
			orgId: offer.org.id
		}
	};
}

/** Approve under a broker: no key is minted; the user signs in at the IdP for the client's scope. */
export async function startBrokerRoundTrip(
	event: RequestEvent,
	request: AuthorizeRequest,
	authorizeQuery: string
) {
	const offer = await brokerConsentOffer(toApiRequest(event), request.client);
	if (!offer.ok) {
		return fail(403, { error: problemText(offer.reason, clientKind(request.client.clientId)) });
	}
	const bearer = getAuthProvider().bearer;
	if (!bearer || !event.locals.ctx) return fail(403, { error: 'Sign in first.' });

	const trip = newBrokerRoundTrip(event.locals.ctx.userId, authorizeQuery);
	if (!storeBrokerRoundTrip(event.cookies, trip)) {
		return fail(400, { error: 'This app’s registration is too large to connect.' });
	}
	redirect(
		303,
		bearer.authorizationUrl({
			kind: offer.kind,
			state: trip.state,
			codeChallenge: trip.codeChallenge,
			redirectUri: publicUrl(event.url).origin + OIDC_CALLBACK_PATH
		}),
		{ external: true }
	);
}
