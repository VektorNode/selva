import { createMcpServer, refuseEarly, type ScopeAction, type UntypedApi } from '@selvajs/mcp';
import { ApiScopeActionSchema, apiScopeActionCovers, parseApiScope } from '@selvajs/platform';
import { env } from '#lib/server/env.js';
import { resourceMetadataUrl } from '@selvajs/server/oauth';
import { oauthServer } from '#lib/server/oauth/server.js';
import { buildOpenApiDocument } from '#lib/server/api/v1/openapi.js';
import { getAuthProvider, getLogger } from '#lib/server/providers.server.js';
import { INSTRUCTIONS, selvaTools } from './tools';
import { selvaViews } from './views';
import { mcpStash } from './stash-instance';

/** Every action the key's scopes cover, as `scopeAllows` decides at /api/v1. */
export async function grantedActions(api: UntypedApi): Promise<ScopeAction[]> {
	const me = (await api.call('getMe')) as { apiToken?: { scopes: string[] } };
	const actions = new Set<ScopeAction>();
	for (const s of me.apiToken?.scopes ?? []) {
		const scope = parseApiScope(s);
		if (!scope) continue;
		for (const action of ApiScopeActionSchema.options) {
			if (apiScopeActionCovers(scope.action, action)) actions.add(action);
		}
	}
	return [...actions];
}

// Under a provider that issues API tokens, only its tokens: a `selva_` key gets the 401
// challenge, and the client signs in through the broker.
function acceptsBearer(bearer: string): boolean {
	const providerBearer = getAuthProvider().bearer;
	return providerBearer ? providerBearer.claims(bearer) : bearer.startsWith('selva_');
}

function mcpAllowedOrigins(): string[] {
	return (env.MCP_ALLOWED_ORIGINS ?? '')
		.split(',')
		.map((o) => o.trim())
		.filter(Boolean);
}

// Configured origins only: `url.origin` follows the Host header unless ORIGIN is
// set, and under DNS rebinding that is the attacker's name. Without ORIGIN, only
// MCP_ALLOWED_ORIGINS may call from a browser.
function trustedOrigins(): Set<string> {
	return new Set([...(env.ORIGIN ? [new URL(env.ORIGIN).origin] : []), ...mcpAllowedOrigins()]);
}

// Only when OAuth can run: a challenge pointing at a 503 sends clients nowhere.
export function challengeFor(origin: string) {
	const oauth = oauthServer(origin);
	return oauth
		? { resourceMetadataUrl: resourceMetadataUrl(origin), scopes: [...oauth.registeredScopes] }
		: undefined;
}

// Building a server indexes the OpenAPI document and resolves every tool, so
// `handleMcp` refuses an anonymous request before it gets here. Cache by both
// origins so a server never reuses another request's API origin or public links.
const MAX_CACHED_ORIGINS = 4;
const servers = new Map<string, ReturnType<typeof createMcpServer>>();
let openapi: ReturnType<typeof buildOpenApiDocument> | undefined;

interface McpOrigins {
	apiOrigin: string;
	publicOrigin: string;
}

function serverFor({ apiOrigin, publicOrigin }: McpOrigins): ReturnType<typeof createMcpServer> {
	const cacheKey = JSON.stringify([apiOrigin, publicOrigin]);
	const hit = servers.get(cacheKey);
	if (hit) {
		servers.delete(cacheKey);
		servers.set(cacheKey, hit);
		return hit;
	}
	openapi ??= buildOpenApiDocument();
	const server = createMcpServer({
		name: 'selva',
		version: '1.0.0',
		instructions: INSTRUCTIONS,
		baseUrl: apiOrigin,
		openapi,
		tools: selvaTools(publicOrigin, { stash: mcpStash(), previewBrowser: env.MCP_PREVIEW_BROWSER }),
		resources: selvaViews(),
		grantedActions,
		allowedOrigins: [publicOrigin, ...mcpAllowedOrigins()],
		challenge: challengeFor(publicOrigin),
		acceptsBearer,
		// One `[mcp]` record per tool call: argument names and sizes, never values.
		onToolCall: (call) =>
			getLogger().info(`[mcp] ${call.tool} ${call.outcome} ${call.durationMs}ms`, { mcp: call })
	});
	if (servers.size >= MAX_CACHED_ORIGINS) servers.delete(servers.keys().next().value!);
	servers.set(cacheKey, server);
	return server;
}

/**
 * One streamable-HTTP MCP request, stateless. `handle` passes the caller's key
 * through to `/api/v1`, so every tool call is authenticated, scoped and
 * rate-limited exactly as that key's own requests are.
 *
 * `fetch` is SvelteKit's `event.fetch`: same-origin calls run in-process
 * instead of going back out through the proxy.
 */
export function handleMcp(request: Request, origins: McpOrigins, fetch: typeof globalThis.fetch) {
	const refused = refuseEarly(request, {
		trustedOrigins: trustedOrigins(),
		challenge: challengeFor(origins.publicOrigin),
		acceptsBearer
	});
	return refused ?? serverFor(origins).handle(request, { fetch });
}
