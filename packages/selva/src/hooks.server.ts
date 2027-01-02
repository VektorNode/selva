import { redirect, type RequestEvent } from '@sveltejs/kit';
import { dev } from '$app/env';
import type { AuthUser } from '@selvajs/platform';
import { SYSTEM_CONTEXT, emptyProfile } from '@selvajs/platform';
import {
	buildRequestContext,
	createHolderVerdictCache,
	createSessionRefresher,
	createSessionResolver,
	isCrossSiteFormSubmission,
	resolveApiToken
} from '@selvajs/server/http';
import { resolveRequestId } from '@selvajs/server/logging';
import { refuseAllApiTokens } from '@selvajs/server/tokens';
import {
	getRefreshToken,
	getSessionToken,
	hasIdpMarker,
	setSessionCookie,
	setRefreshCookie,
	clearRefreshCookie
} from '#lib/server/admin-auth.server.js';
import { apiTokenCodec, apiTokenResolutions } from '#lib/server/apiTokens/token.server.js';
import {
	bootstrapUserSession,
	hasSetupProof,
	identifyWithSetupProof
} from '#lib/server/auth-bootstrap.server.js';
import { providerBearerStep } from '#lib/server/auth/providerBearer.server.js';
import { startOnFirstRequest, startServer } from '#lib/server/hooks/lifecycle.server.js';
import {
	carriesShareToken,
	isPublicRoute,
	isSelfGatingApiRoute,
	isStaticAsset,
	OAUTH_TOKEN_PATH,
	PUBLIC_PAGE_ROUTES,
	withoutShareToken
} from '#lib/server/hooks/publicRoutes.server.js';
import {
	applyResponseHeaders,
	withRequestIdInErrorBody
} from '#lib/server/hooks/responses.server.js';
import { MCP_PATH } from '#lib/server/mcp/path.js';
import { publicUrl } from '#lib/server/origin.js';
import { providers, flag, getLogger, lazyLogger } from '#lib/server/providers.server.js';
import { requestMemo } from '#lib/server/requestMemo.server.js';
import { requestTiming } from '#lib/server/requestTiming.server.js';
import { signInMaxAgeMs } from '#lib/server/signInMaxAge.server.js';

export { startServer as init };
export { handleError } from '#lib/server/hooks/responses.server.js';

const holderVerdicts = createHolderVerdictCache();
lazyLogger.info('Sign-in max age', { component: 'auth', maxAgeMs: signInMaxAgeMs ?? 'off' });
const refreshSession = createSessionRefresher(() => providers.auth.sessionRefresh, {
	signInMaxAgeMs,
	auth: () => providers.auth
});

// One-shot per process: a user landing on /login under forward-auth with no
// resolved identity is the clearest "headers didn't arrive" signal, worth a
// single log line rather than one per anonymous request.
let proxyAuthLoginMissWarned = false;

// One-way transition (zero users → at least one). Once true, permanent —
// caching it skips a per-request listUsers DB read after the first user exists.
let firstRunResolved = false;

async function isFirstRun(): Promise<boolean> {
	if (firstRunResolved) return false;
	const usersPage = await providers.auth.listUsers({ limit: 1 });
	if (usersPage === null) {
		// OIDC-only provider, no listUsers support — the setup page falls back
		// to `permissions.hasInstanceAdmin` and first-run gating doesn't apply.
		firstRunResolved = true;
		return false;
	}
	if (usersPage.items.length === 0) return true;
	firstRunResolved = true;
	return false;
}

// `ensureUser` is idempotent and rows don't disappear mid-process, so once a
// user is ensured, subsequent requests skip the data-layer round-trip (local:
// a full `user-data.json` read+parse) for a `Set.has` check. Per-process only —
// a second instance just ensures the same user once itself; safe since the
// call is idempotent.
const ensuredUserIds = new Set<string>();

async function ensureUserOnce(userId: string): Promise<void> {
	if (ensuredUserIds.has(userId)) return;
	await providers.data.ensureUser(SYSTEM_CONTEXT, userId);
	ensuredUserIds.add(userId);
}

type SessionRows = Awaited<ReturnType<typeof readSessionRows>>;

interface Session {
	user: AuthUser;
	profile: App.Locals['profile'];
	ctx: App.Locals['ctx'];
}

/**
 * Profile, platform permissions and membership: independent and keyed only by the user id, so
 * they run together as SYSTEM_CONTEXT (`ctx` isn't built yet), and for a JWT session beside
 * `verifyToken`. Reads only: they run before the token is checked.
 */
function readSessionRows(userId: string) {
	return Promise.all([
		providers.data.userProfile.getProfile(SYSTEM_CONTEXT, userId),
		providers.data.permissions.getFor(SYSTEM_CONTEXT, userId),
		providers.data.orgs.findUserMembership(SYSTEM_CONTEXT, userId)
	]);
}

/**
 * The acting org is the user's first membership, or an instance admin's fallback. `ensureUser`
 * is the local equivalent of Supabase's `handle_new_auth_user` trigger, memoized per process.
 * The rows may have been read before it seeded a brand-new user's row: each fails soft to
 * empty, the correct state for a user with nothing yet.
 */
async function buildSession(
	user: AuthUser,
	[profile, platformPermissions, membership]: SessionRows,
	// Forwarded so adapters scoping by the upstream token (Supabase RLS) get it.
	sessionToken: string | undefined
): Promise<Session> {
	await ensureUserOnce(user.id);
	return {
		user,
		profile: profile ?? emptyProfile(user.id),
		ctx: await buildRequestContext(
			{ user, sessionToken, platformPermissions, membership: membership?.member ?? null },
			{ orgs: providers.data.orgs }
		)
	};
}

// No window: every request resolves its own session, since what it holds (stars, recent
// runs, memberships) changes under many writes that don't invalidate. Requests carrying one
// token at once still share one resolution, and a JWT's rows are read beside its check.
const sessions = createSessionResolver({
	verify: (token) => providers.auth.verifyToken(token),
	read: readSessionRows,
	build: buildSession
});

/** For a user identified without a session token (forward-auth headers). */
async function sessionFor(user: AuthUser, sessionToken: string | undefined): Promise<Session> {
	return buildSession(user, await readSessionRows(user.id), sessionToken);
}

function attachSession(event: RequestEvent, session: Session): void {
	event.locals.user = session.user;
	event.locals.profile = session.profile;
	event.locals.ctx = session.ctx;
}

/**
 * An OIDC session that expired is restarted with the IdP instead of showing /login: the IdP
 * answers without a prompt while its own session lasts. Page GETs only, and only while the
 * marker of a completed sign-in is there; every failed sign-in clears it.
 */
function silentSignInProvider(event: RequestEvent): string | null {
	const oauth = providers.auth.oauth;
	if (oauth?.flow !== 'oidc' || event.request.method !== 'GET') return null;
	if (!hasIdpMarker(event.cookies)) return null;
	const provider = oauth.listProviders()[0];
	return provider ? encodeURIComponent(provider) : null;
}

// Every request runs inside its read memo, so a layout and its page share repeated reads, and
// inside its timing store; static assets skip the timing.
export const handle: import('@sveltejs/kit/hooks').Handle = (input) => {
	const { event } = input;
	const run = () =>
		requestMemo.run(event.request.method, async () =>
			withRequestIdInErrorBody(await gate(input), event.url.pathname)
		);
	if (isStaticAsset(event.url.pathname)) return run();
	return requestTiming.timeRequest(
		{
			method: event.request.method,
			route: event.route.id ?? event.url.pathname,
			isDataRequest: event.isDataRequest
		},
		async () => run()
	);
};

const gate: import('@sveltejs/kit/hooks').Handle = async ({ event, resolve }) => {
	event.locals.providers = providers;

	// Bound once per request; every downstream `locals.log` record inherits
	// these fields. `event.url.pathname`, never `.search` — query strings carry
	// share tokens, and a log record outlives the token's usefulness to an attacker.
	const requestId = resolveRequestId(event.request.headers);
	event.locals.requestId = requestId;
	event.locals.log = getLogger().child({
		requestId,
		method: event.request.method,
		route: event.url.pathname
	});

	startOnFirstRequest();

	const { pathname } = event.url;

	// SvelteKit's own check is off (vite.config.ts) because it can't exempt the
	// token endpoint or bearer requests; this is the same check with those exemptions.
	if (
		!dev &&
		isCrossSiteFormSubmission(event.request, {
			exemptPaths: [OAUTH_TOKEN_PATH],
			origin: publicUrl(event.url).origin,
			isCredentialBearer: providers.auth.bearer
				? (b) => providers.auth.bearer!.claims(b)
				: undefined
		})
	) {
		return applyResponseHeaders(
			new Response(`Cross-site ${event.request.method} form submissions are forbidden`, {
				status: 403
			}),
			pathname,
			requestId
		);
	}

	// Static assets bypass every gate below — no auth, no first-run check.
	if (isStaticAsset(pathname)) {
		return applyResponseHeaders(await resolve(event), pathname, requestId);
	}

	// Probes answer before any gate runs — a fresh deployment with no users yet
	// is still live and ready, and the first-run 503 below would tell a load
	// balancer (or the post-update poller) the opposite.
	if (pathname === '/api/health' || pathname === '/api/health/ready') {
		return applyResponseHeaders(await resolve(event), pathname, requestId);
	}

	// Before the key path: `claims` never takes a `selva_` value, and a provider
	// token reaches the key path as `none`.
	const provided = await providerBearerStep(event);
	if (provided.kind === 'refused') {
		return applyResponseHeaders(provided.response, pathname, requestId);
	}
	if (provided.kind === 'ok') {
		// `/mcp` passes the token on to /api/v1, where this step runs again.
		if (pathname !== MCP_PATH) {
			const { user, ctx, tokenId } = provided;
			event.locals.log = event.locals.log.child({ tokenId });
			event.locals.user = user;
			event.locals.ctx = ctx;
			event.locals.profile =
				(await providers.data.userProfile.getProfile(SYSTEM_CONTEXT, user.id)) ??
				emptyProfile(user.id);
		}
		return applyResponseHeaders(await resolve(event), pathname, requestId);
	}

	// A `selva_` key decides the request on its own: it never falls back to the
	// cookie, so a broken key can't quietly run as whoever is signed in.
	// `/mcp` carries a key but isn't under `/api/v1`, so the resolver would refuse it.
	const tokenResult =
		pathname === MCP_PATH
			? ({ kind: 'none' } as const)
			: await resolveApiToken(event.request, {
					codec: apiTokenCodec(),
					auth: providers.auth,
					data: providers.data,
					flag,
					holderVerdicts,
					mayHoldApiTokens: providers.auth.bearer ? refuseAllApiTokens : undefined,
					signInMaxAgeMs,
					resolutionCache: apiTokenResolutions,
					log: event.locals.log
				});
	if (tokenResult.kind === 'rejected') {
		const { status, code, message } = tokenResult;
		const headers: Record<string, string> = { 'Content-Type': 'application/json' };
		if (status === 401) headers['WWW-Authenticate'] = 'Bearer error="invalid_token"';
		return applyResponseHeaders(
			new Response(JSON.stringify({ message, code }), { status, headers }),
			pathname,
			requestId
		);
	}
	if (tokenResult.kind === 'ok') {
		const { user, ctx, token } = tokenResult;
		event.locals.log = event.locals.log.child({ tokenId: token.id });
		event.locals.user = user;
		event.locals.ctx = ctx;
		event.locals.profile =
			(await providers.data.userProfile.getProfile(SYSTEM_CONTEXT, user.id)) ??
			emptyProfile(user.id);

		return applyResponseHeaders(await resolve(event), pathname, requestId);
	}

	const publicRoute = isPublicRoute(pathname);
	// All HTTP endpoints live under `/api/*` — distinguishes 401 JSON from a
	// 303 redirect.
	const isJsonApiRoute = pathname.startsWith('/api/');

	// On first run (no users yet), redirect non-public traffic to /setup so a
	// fresh deployment lands on the bootstrap flow instead of a dead login
	// page. Public routes pass through unchanged.
	if (!publicRoute) {
		if (await isFirstRun()) {
			if (isJsonApiRoute) {
				return applyResponseHeaders(
					new Response(JSON.stringify({ message: 'Setup required', code: 'SETUP_REQUIRED' }), {
						status: 503,
						headers: { 'Content-Type': 'application/json' }
					}),
					pathname,
					requestId
				);
			}
			redirect(303, '/setup');
		}
	}

	// Deny-by-default: any non-public, non-static path requires a valid session,
	// unless it carries a share token the route checks itself.
	const needsAuth = !publicRoute;
	if (needsAuth) {
		let token = getSessionToken(event.cookies) ?? '';
		let session = await sessions.resolve(token);

		// When the access token expired but a refresh token is present (Supabase
		// OAuth flow), swap silently for a fresh pair and rotate the cookies.
		// Local/HMAC sessions never set a refresh cookie, so this is a no-op there.
		if (!session) {
			const refreshToken = getRefreshToken(event.cookies);
			if (refreshToken && providers.auth.sessionRefresh) {
				const refreshed = await refreshSession(refreshToken);
				if (refreshed) {
					setSessionCookie(event.cookies, refreshed.sessionToken);
					setRefreshCookie(event.cookies, refreshed.refreshToken);
					token = refreshed.sessionToken;
					session = await sessions.resolve(token);
				} else {
					// Refresh failed — clear the stale cookie so the next request
					// goes through the login flow cleanly.
					clearRefreshCookie(event.cookies);
				}
			}
		}

		// Forward-proxy fallback: providers that derive identity from trusted
		// upstream-proxy signals (Caddy forward_auth, oauth2-proxy, etc.) get a
		// chance to identify the request. See IProxyAuth for the trust contract.
		let user = session?.user ?? null;
		const proxyAuth = providers.auth.proxyAuth;
		if (!user && proxyAuth) {
			const setupProven = hasSetupProof(event.cookies);
			user = await identifyWithSetupProof(setupProven, () =>
				proxyAuth.identifyFromHeaders(event.request.headers)
			);
			// First-admin bootstrap for forward-auth deployments: OAuth and
			// email-link callbacks call `bootstrapUserSession` themselves, but the
			// proxy-auth path has no callback. Internally gated by `hasInstanceAdmin`
			// and a no-op once an admin exists, so safe on every authed request.
			if (user) await bootstrapUserSession(user, setupProven);
		}

		if (!user && carriesShareToken(event.request, event.url)) {
			return applyResponseHeaders(await resolve(event), pathname, requestId);
		}

		if (!user) {
			if (isJsonApiRoute) {
				return applyResponseHeaders(
					new Response(
						JSON.stringify({
							message: 'Your session has expired. Sign in again to continue.',
							code: 'UNAUTHORIZED'
						}),
						{
							status: 401,
							headers: { 'Content-Type': 'application/json' }
						}
					),
					pathname,
					requestId
				);
			}
			// With the query: an OAuth authorize request is nothing without it.
			const back = encodeURIComponent(withoutShareToken(event.url));
			const oidcProvider = silentSignInProvider(event);
			if (oidcProvider) {
				redirect(303, `/auth/oauth/start?provider=${oidcProvider}&redirectTo=${back}`);
			}
			redirect(303, `/login?redirectTo=${back}`);
		}

		attachSession(event, session ?? (await sessionFor(user, token)));
	} else {
		// Public page route (e.g. `/`): best-effort session attach. If a valid
		// session cookie is present, populate locals so the UI reflects authed
		// state (nav, user chip). Failure is silent — public pages keep
		// rendering for guests. Also applies to the self-gating files proxy,
		// which needs `locals.ctx` when a session is present so org/project
		// assets resolve, while still rendering guests' public branding.
		const isPublicPage = PUBLIC_PAGE_ROUTES.has(pathname);
		const wantsSessionAttach = isPublicPage || isSelfGatingApiRoute(pathname);
		const token = wantsSessionAttach ? (getSessionToken(event.cookies) ?? '') : '';
		const session = token ? await sessions.resolve(token) : null;
		let user = session?.user ?? null;
		if (!user && wantsSessionAttach && providers.auth.proxyAuth) {
			user = await providers.auth.proxyAuth.identifyFromHeaders(event.request.headers);

			if (!user && pathname === '/login' && !proxyAuthLoginMissWarned) {
				proxyAuthLoginMissWarned = true;
				const proxyAuth = providers.auth.proxyAuth;
				const noHeaders = proxyAuth.hasNoIdentityHeaders(event.request.headers);
				const configured = proxyAuth.configuredHeaderNames.join(', ');
				if (noHeaders) {
					event.locals.log.warn(
						'/login was hit and NONE of the configured identity headers arrived. The ' +
							'forward-auth proxy is not reaching this process, or is not forwarding the ' +
							'configured headers. See the @selvajs/header-auth-provider README ' +
							'"Verification" section.',
						{ component: 'HeaderAuth', configuredHeaders: configured }
					);
				} else {
					event.locals.log.warn(
						'/login was hit but the UPN header was missing or the user is not allowlisted. ' +
							'Some headers arrived but identification still failed — check that the UPN ' +
							'header is populated and that the user has been added to header-allowlist.json.',
						{ component: 'HeaderAuth', configuredHeaders: configured }
					);
				}
			}
		}
		if (user) attachSession(event, session ?? (await sessionFor(user, token)));
	}

	return applyResponseHeaders(await resolve(event), pathname, requestId);
};
