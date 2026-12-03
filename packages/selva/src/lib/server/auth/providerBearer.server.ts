import type { RequestEvent } from '@sveltejs/kit';
import { insufficientScope, keyRequired } from '@selvajs/mcp';
import type { AuthUser, BearerClientKind, RequestContext } from '@selvajs/platform';
import { ApiErrorCode } from '@selvajs/server/api';
import { resolveProviderBearer, type ProviderBearerResolution } from '@selvajs/server/http';
import { MCP_PATH } from '#lib/server/mcp/path.js';
import { challengeFor } from '#lib/server/mcp/server.js';
import { issuedTokenList } from '#lib/server/oauth/server.js';
import { publicUrl } from '#lib/server/origin.js';
import { providers } from '#lib/server/providers.server.js';

export type ProviderBearerStep =
	| { kind: 'none' }
	| { kind: 'ok'; user: AuthUser; ctx: RequestContext; tokenId: string }
	| { kind: 'refused'; response: Response };

function kindsFor(pathname: string): readonly BearerClientKind[] {
	if (pathname === MCP_PATH) return ['mcp'];
	if (pathname.startsWith('/api/v1/')) return ['mcp', 'grasshopper'];
	return [];
}

/**
 * A token the auth provider's IdP issued, ahead of the `selva_` key path. Only when the provider
 * has `bearer`; everyone else gets `none`. Like a key, a provider token decides the request on
 * its own and never falls back to the cookie.
 */
export async function providerBearerStep(event: RequestEvent): Promise<ProviderBearerStep> {
	const bearer = providers.auth.bearer;
	if (!bearer) return { kind: 'none' };
	const { pathname } = event.url;
	const result = await resolveProviderBearer(
		event.request,
		{
			bearer,
			issued: issuedTokenList(),
			auth: providers.auth,
			data: providers.data,
			log: event.locals.log
		},
		{ kinds: kindsFor(pathname) }
	);
	if (result.kind === 'none') return result;
	if (result.kind === 'ok') {
		return { kind: 'ok', user: result.user, ctx: result.ctx, tokenId: result.bearer.tokenId };
	}
	return { kind: 'refused', response: refusal(result, pathname, publicUrl(event.url).origin) };
}

function refusal(
	result: Extract<ProviderBearerResolution, { kind: 'rejected' }>,
	pathname: string,
	origin: string
): Response {
	// An MCP client finds the authorization server again from the challenge. Not for a missing
	// option: signing in again won't help there.
	if (pathname === MCP_PATH && result.code !== ApiErrorCode.BEARER_NOT_ALLOWED) {
		const challenge = challengeFor(origin);
		if (result.status === 401) return keyRequired(challenge, 'invalid_token');
		if (result.challenge === 'insufficient_scope') {
			return insufficientScope(['read', 'solve', 'write'], challenge);
		}
	}
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (result.status === 401) headers['WWW-Authenticate'] = 'Bearer error="invalid_token"';
	return new Response(JSON.stringify({ message: result.message, code: result.code }), {
		status: result.status,
		headers
	});
}
