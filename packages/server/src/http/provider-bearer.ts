import {
	CLIENT_OPTION_PERMISSION,
	SYSTEM_CONTEXT,
	hasPermission,
	narrowApiTokenContext,
	type AuthUser,
	type BearerClientKind,
	type IAuthProvider,
	type IBearerAuth,
	type IDataProvider,
	type ILogger,
	type RequestContext,
	type VerifiedBearer
} from '@selvajs/platform';
import { ApiErrorCode } from '../api/errors.js';
import { CLIENT_KIND_SCOPES, apiScopesFor } from '../oauth/index.js';
import type { IssuedToken, IssuedTokenList } from '../oauth/broker.js';
import { bearerOf } from './api-token.js';
import { buildRequestContext } from './request-context.js';

export type ProviderBearerResolution =
	/** No provider token on the request. Carry on with the key, cookie or proxy path. */
	| { kind: 'none' }
	| {
			kind: 'ok';
			user: AuthUser;
			ctx: RequestContext;
			bearer: VerifiedBearer;
			issued: IssuedToken;
	  }
	/** Answer with this and stop. Never fall back to another sign-in path. */
	| {
			kind: 'rejected';
			status: 401 | 403;
			code: ApiErrorCode;
			message: string;
			/** For the `WWW-Authenticate` challenge. */
			challenge?: 'invalid_token' | 'insufficient_scope';
	  };

export interface ResolveProviderBearerDeps {
	bearer: IBearerAuth;
	/** The process's issued-token list, the one the broker writes. */
	issued: IssuedTokenList;
	auth: Pick<IAuthProvider, 'getUser'>;
	data: Pick<IDataProvider, 'orgs' | 'permissions'>;
	log?: ILogger;
}

const INVALID = {
	kind: 'rejected',
	status: 401,
	code: ApiErrorCode.UNAUTHORIZED,
	message: 'This access token is invalid or expired.',
	challenge: 'invalid_token'
} as const satisfies ProviderBearerResolution;

const NOT_ALLOWED: Record<BearerClientKind, string> = {
	mcp: 'MCP isn’t allowed for your account. Ask an admin.',
	grasshopper: 'Grasshopper uploads aren’t allowed for your account. Ask an admin.'
};

/**
 * Authenticate a request by a token the auth provider's IdP issued (`auth.bearer`). Same rule as
 * `resolveApiToken`: once such a token is sent, the outcome is final and never falls back to the
 * cookie. The user and their option are read on every request, then their live context is
 * narrowed to the client kind's scopes.
 */
export async function resolveProviderBearer(
	request: Request,
	deps: ResolveProviderBearerDeps,
	/** The kinds this path accepts. Empty: the path takes no provider token. */
	opts: { kinds: readonly BearerClientKind[] }
): Promise<ProviderBearerResolution> {
	const raw = bearerOf(request);
	if (!raw || !deps.bearer.claims(raw)) return { kind: 'none' };

	if (opts.kinds.length === 0) {
		return {
			kind: 'rejected',
			status: 403,
			code: ApiErrorCode.FORBIDDEN,
			message: 'Microsoft Entra tokens only work under /api/v1/ and on /mcp.'
		};
	}

	const log = (reason: string, extra: Record<string, unknown> = {}) =>
		deps.log?.info('Provider token refused', { component: 'providerBearer', reason, ...extra });

	const verified = await deps.bearer.verify(raw);
	if (!verified.ok) {
		log(verified.reason);
		return INVALID;
	}
	const bearer = verified.value;

	// The kind is what the broker noted when it handed the token out; `scp` is the second lock.
	const issued = deps.issued.lookup(bearer.tokenId);
	if (!issued || issued.userId !== bearer.userId || !bearer.kinds.includes(issued.kind)) {
		log('unknown_token', { tokenId: bearer.tokenId });
		return INVALID;
	}
	const { kind } = issued;
	if (!opts.kinds.includes(kind)) {
		return {
			kind: 'rejected',
			status: 403,
			code: ApiErrorCode.FORBIDDEN,
			message: 'This token is for another kind of client.',
			challenge: 'insufficient_scope'
		};
	}

	const user = await deps.auth.getUser(bearer.userId);
	if (!user || user.disabled) {
		log(user ? 'user_disabled' : 'user_missing', { userId: bearer.userId });
		return INVALID;
	}

	const [platformPermissions, membership] = await Promise.all([
		deps.data.permissions.getFor(SYSTEM_CONTEXT, user.id),
		deps.data.orgs.findUserMembership(SYSTEM_CONTEXT, user.id)
	]);
	const live = await buildRequestContext(
		{ user, platformPermissions, membership: membership?.member ?? null },
		{ orgs: deps.data.orgs }
	);
	if (!hasPermission(live, CLIENT_OPTION_PERMISSION[kind])) {
		return {
			kind: 'rejected',
			status: 403,
			code: ApiErrorCode.BEARER_NOT_ALLOWED,
			message: NOT_ALLOWED[kind]
		};
	}
	if (!live.actingOrgId) {
		return {
			kind: 'rejected',
			status: 403,
			code: ApiErrorCode.FORBIDDEN,
			message: 'Your account isn’t in an organization yet.'
		};
	}

	// Platform permissions are dropped here, so a token never reaches /admin.
	const ctx = narrowApiTokenContext(live, {
		id: issued.connectionId,
		orgId: live.actingOrgId,
		scopes: apiScopesFor(CLIENT_KIND_SCOPES[kind]),
		expiresAt: bearer.expiresAt,
		source: 'provider'
	});
	return { kind: 'ok', user, ctx, bearer, issued };
}
