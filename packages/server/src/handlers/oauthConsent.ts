/**
 * The server half of an OAuth consent screen: which access levels the user may
 * grant, and minting the key.
 *
 * A key is bound to one org at mint, and consent mints only in the session's
 * acting org: the token page lists and revokes keys there alone, so a key
 * minted elsewhere would be live with no way to see or revoke it.
 */

import { SYSTEM_CONTEXT, type OrgMember, type RequestContext } from '@selvajs/platform';
import { apiError, ApiErrorCode, requireCaller, type ApiRequest } from '../api/index.js';
import { buildRequestContext } from '../http/request-context.js';
import { listUserMemberships } from '../organizations/user-memberships.js';
import {
	apiScopesFor,
	CLIENT_KIND_SCOPES,
	clientKind,
	consentChoices,
	type ClientKind,
	type ConsentChoice,
	type OAuthClient,
	type OAuthScope
} from '../oauth/index.js';
import {
	mayHoldApiTokens,
	mintApiToken,
	type MintApiTokenInput,
	type MintedApiToken
} from './apiTokens.js';

export interface ConsentOrg {
	id: string;
	name: string;
}

async function contextIn(req: ApiRequest, member: OrgMember): Promise<RequestContext> {
	const { ctx, user } = requireCaller(req);
	if (ctx.apiScope) {
		apiError(403, ApiErrorCode.FORBIDDEN, 'Sign in to the web app to connect an app.');
	}
	const pinned = await buildRequestContext(
		{ user, platformPermissions: ctx.platformPermissions, membership: member, pinOrg: true },
		{ orgs: req.deps.orgs }
	);
	// The session's own adapter payload (Supabase's user JWT) still applies.
	return { ...pinned, adapterContext: ctx.adapterContext };
}

/** The acting org and the user's context pinned to it, or null outside any. */
async function actingOrg(
	req: ApiRequest
): Promise<{ org: ConsentOrg; ctx: RequestContext } | null> {
	const { ctx } = requireCaller(req);
	const acting = (await listUserMemberships(req.deps.orgs, ctx.userId)).find(
		({ org }) => org.id === ctx.actingOrgId
	);
	if (!acting) return null;
	return {
		org: { id: acting.org.id, name: acting.org.name },
		ctx: await contextIn(req, acting.member)
	};
}

/**
 * The orgs the signed-in user may grant a key with `scopes` in: their acting
 * org, when they may hold such a key there. At most one.
 */
export async function consentOrgs(
	req: ApiRequest,
	scopes: readonly string[]
): Promise<ConsentOrg[]> {
	const acting = await actingOrg(req);
	return acting && (await mayHoldApiTokens(req.deps, acting.ctx, scopes)) ? [acting.org] : [];
}

export interface ConsentLevel {
	choice: ConsentChoice;
	/** Where this level may be granted. Never empty. */
	orgs: ConsentOrg[];
}

export interface ConsentOffer {
	/**
	 * Narrowest first. Only levels the user may hold in at least one of their
	 * orgs; each carries its own orgs, since a narrower level can reach more.
	 */
	levels: ConsentLevel[];
}

/**
 * What a consent page offers for a request's scopes, and what its approval
 * accepts. Null when the user may grant none of it anywhere.
 */
export async function consentOffer(
	req: ApiRequest,
	scopes: readonly OAuthScope[]
): Promise<ConsentOffer | null> {
	const choices = consentChoices(scopes);
	const acting = choices.length ? await actingOrg(req) : null;
	if (!acting) return null;
	const allowed = await Promise.all(
		choices.map((choice) => mayHoldApiTokens(req.deps, acting.ctx, apiScopesFor(choice.scopes)))
	);
	const levels = choices
		.filter((_, i) => allowed[i])
		.map((choice) => ({ choice, orgs: [acting.org] }));
	return levels.length ? { levels } : null;
}

export type BrokerConsentOffer =
	| { ok: true; kind: ClientKind; org: ConsentOrg; scopes: readonly OAuthScope[] }
	| { ok: false; reason: 'no_org' | 'not_linked' };

/**
 * What a consent page offers under a broker: one level, all the client kind may do. The
 * client's requested scopes are not narrowed: the token the IdP issues can't carry a narrower
 * grant. Never mints.
 *
 * The option (`use_mcp`, `use_grasshopper`) is not checked here: an app role that grants it
 * reaches Selva only with the next IdP token, which the round trip this page starts brings.
 * The callback checks it once the token's roles are recorded.
 */
export async function brokerConsentOffer(
	req: ApiRequest,
	client: OAuthClient
): Promise<BrokerConsentOffer> {
	const acting = await actingOrg(req);
	if (!acting) return { ok: false, reason: 'no_org' };
	// A password-only account has no IdP identity to issue a token to; it would fail only
	// after the round trip, with nothing to explain why.
	if (!(await req.deps.auth.directory?.getLink(acting.ctx.userId))) {
		return { ok: false, reason: 'not_linked' };
	}
	const kind = clientKind(client.clientId);
	return { ok: true, kind, org: acting.org, scopes: CLIENT_KIND_SCOPES[kind] };
}

/**
 * Mint the key a consent grants, in `orgId`. Anything but the acting org is
 * refused here, whatever the form said.
 */
export async function mintConsentToken(
	req: ApiRequest,
	orgId: string,
	input: MintApiTokenInput
): Promise<MintedApiToken> {
	const { ctx } = requireCaller(req);
	if (orgId !== ctx.actingOrgId) {
		apiError(
			403,
			ApiErrorCode.FORBIDDEN,
			'Apps can only be connected to your current organization.'
		);
	}
	// Matched against the user's own memberships, so the posted id never reaches a store query.
	const memberships = await listUserMemberships(req.deps.orgs, ctx.userId);
	const picked = memberships.find(({ org }) => org.id === orgId);
	if (!picked) {
		apiError(403, ApiErrorCode.FORBIDDEN, 'You aren’t a member of that organization.');
	}
	return mintApiToken({ ...req, ctx: await contextIn(req, picked.member) }, input);
}

/**
 * Revoke a consent key whose code was never redeemed, so an abandoned sign-in
 * doesn't leave a live key nobody holds. A used key is kept: its code may have
 * been redeemed on another replica.
 */
export async function revokeUnredeemedConsentToken(
	req: ApiRequest,
	tokenId: string
): Promise<void> {
	const store = req.deps.data.apiTokens;
	if (!store) return;
	const { ctx } = requireCaller(req);
	// Read as system: this runs after the code's lifetime, when the consenting
	// session's JWT may have expired and an RLS read would fail. We minted the id.
	const token = await store.get(SYSTEM_CONTEXT, tokenId);
	if (!token || token.revokedAt || token.lastUsedAt) return;
	await store.revoke(ctx, tokenId, 'owner');
	req.deps.tokens.resolutionCache?.forget(tokenId);
}
