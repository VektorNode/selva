import { createRouteClassifier } from '@selvajs/server/http';
import { MCP_FILES_PREFIX, MCP_PATH } from '#lib/server/mcp/path.js';
import { readShareToken } from '#lib/server/shareLinks/resolve.server.js';
import { looksLikeShareToken } from '#lib/server/shareLinks/token.server.js';

export const OAUTH_TOKEN_PATH = '/oauth/token';

// ============================================================================
// Route classification
// ============================================================================
//
// Auth gating is **deny-by-default**: the classifier (mechanics in
// `@selvajs/server/http`) gates every request unless its path matches one of
// the allowlists below. Adding a route is safe by default — forgetting to
// list it makes it gated (401/redirect), not silently public. Named (not
// inlined into the classifier config) because the hook's best-effort session
// attach also needs it: public *pages* get locals populated for a signed-in
// user, public prefixes/APIs don't.
export const PUBLIC_PAGE_ROUTES: ReadonlySet<string> = new Set([
	'/', // guests see the landing page; authed users get redirected by +page.server.ts
	'/login',
	'/setup',
	'/accept-invite'
]);

const routeClassifier = createRouteClassifier({
	publicPages: PUBLIC_PAGE_ROUTES,
	// `/auth/` is the OAuth start + callback flow (no session yet by
	// definition). `/logout` is a form action that destroys the session then
	// redirects. `/docs/` is the API reference — reads no tenant data, and
	// gating it would hide it from callers deciding whether to integrate.
	publicPrefixes: ['/auth/', '/logout', '/docs/'],
	// Must answer without a session: load-balancer liveness probe, and the
	// readiness probe the post-update poller waits on across a restart. The v1
	// spec is public for the same reason `/docs/` is. `/mcp` gates itself: it needs a
	// key and passes it through to `/api/v1`, which authenticates every call.
	// OAuth discovery, registration and token exchange are called server-to-server
	// by MCP clients, with no session.
	publicApis: [
		'/api/health',
		'/api/health/ready',
		'/api/v1/openapi.json',
		MCP_PATH,
		'/.well-known/oauth-protected-resource',
		'/.well-known/oauth-protected-resource/mcp',
		'/.well-known/oauth-authorization-server',
		'/oauth/register',
		OAUTH_TOKEN_PATH
	],
	// Self-gating routes authorize each request themselves; the hook must not
	// deny them up front. `/api/files/[...path]` classifies each path against
	// the asset-class registry (public branding serves to anyone, org/project
	// assets 401 without a session). `/api/v1/solve-events` holds the SSE stream
	// (requires a session, checked in the route) and the Compute callback (no
	// session by nature — a per-solve bearer instead). The only other route that
	// authorizes a request itself is `/api/v1/compute` with a share token: see
	// `carriesShareToken`.
	//
	// No trailing slash on solve-events: the SSE route IS that path, with the
	// stream in a query param, so a trailing slash would deny the stream while
	// letting the callback (which has a solveId segment) through.
	//
	// `/mcp/files/` serves an MCP solve's output files by an unguessable token
	// that expires within the hour, so a link works where the model hands it on.
	//
	// `/api/v1/solves/` reads a detached solve. One a share-link viewer started has
	// no session behind it, so its unguessable id is the capability; one a user
	// started is readable by that user only, checked in the route.
	selfGatingPrefixes: ['/api/files/', '/api/v1/solve-events', '/api/v1/solves/', MCP_FILES_PREFIX],
	// Static-asset paths SvelteKit/adapter-node serves directly.
	staticPrefixes: ['/_app/', '/favicon/'],
	staticPaths: ['/favicon.svg', '/robots.txt']
});

// Exported for tests: these predicates are the deny-by-default policy, and a
// bug in either is security-relevant.
export const { isStaticAsset, isSelfGatingApiRoute, isPublicRoute } = routeClassifier;

// The only two routes that honour a share token. A share link is meant to work
// without an account, so a request that carries one and has no session still
// reaches the route, which accepts or refuses the token itself. The page serves
// only the live pointer by token: a draft or version pick still needs a session.
const SHARE_TOKEN_API = '/api/v1/compute';
const SHARE_TOKEN_PAGE = /^\/library\/[^/]+$/;

export function carriesShareToken(request: Request, url: URL): boolean {
	const onShareRoute =
		url.pathname === SHARE_TOKEN_API ||
		(SHARE_TOKEN_PAGE.test(url.pathname) &&
			url.searchParams.get('channel') !== 'draft' &&
			!url.searchParams.has('version'));
	return onShareRoute && readShareToken(request, url) !== null;
}

// Kept out of `redirectTo`: the login URL lands in access logs and browser history.
export function withoutShareToken(url: URL): string {
	const query = new URLSearchParams(
		[...url.searchParams].filter(([key, value]) => !(key === 'token' && looksLikeShareToken(value)))
	).toString();
	return url.pathname + (query ? `?${query}` : '');
}
