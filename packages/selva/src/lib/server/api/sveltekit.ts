/**
 * The SvelteKit binding for the transport-free handlers in `@selvajs/server/api`.
 *
 * The only file in the app that knows both worlds: it turns a `RequestEvent`
 * into an `ApiRequest` and folds this app's domain errors into the shared
 * envelope. A handler mounted through here names no framework, so the same
 * handler runs under Next or Hono behind a sibling adapter roughly this size.
 */

import { isHttpError, json, type RequestEvent } from '@sveltejs/kit';
import { publicUrl, trustedPublicOrigin } from '#lib/server/origin.js';
import {
	ApiError,
	ApiErrorCode,
	chargeApiRateLimit,
	codeForStatus,
	depsFromConfig,
	mapCoreError,
	rateLimitedResponse,
	runHandler,
	withRateLimitHeaders,
	type ApiHandler,
	type ApiRequest,
	type RunHandlerOptions,
	type SelvaDeps
} from '@selvajs/server/api';
import { refuseAllApiTokens } from '@selvajs/server/tokens';
import {
	getBranding,
	getDefinitionService,
	getNotificationProvider,
	getOrgAssetService
} from '../providers.server';
import { shareLinkCodec } from '../shareLinks/token.server';
import { inviteCodec } from '../invites/token.server';
import { apiTokenCodec, apiTokenResolutions } from '../apiTokens/token.server';
import { MAX_DEFINITION_FILE_SIZE, MAX_IMAGE_FILE_SIZE } from '../computeLimits';
import { evictComputeClient } from '../compute/engine.server';
import { serverResolver } from '../compute/serverResolver.server';
import { apiRateLimiter } from '../computeRateLimit.server';
import { signInMaxAgeMs } from '../signInMaxAge.server';

/**
 * This app's own errors, folded into the shared envelope.
 *
 * SvelteKit's `HttpError` is the only one left here — everything else the v1
 * handlers throw ships from `@selvajs/server`, so `mapCoreError` owns those
 * rules and a second host gets the same statuses without copying them.
 */
export function mapAppError(err: unknown): ApiError | undefined {
	// Access guards in `access.server.ts` throw SvelteKit's error() and must
	// keep doing so — page loads share them and need SvelteKit to render the
	// failure. Without this branch every guard 403 falls through to the 500
	// fallback, a downgrade no type check catches.
	if (isHttpError(err)) {
		// Guards throw `error(status, 'string')`; `apiError` throws the object
		// form with `fields` (Zod's per-field detail) — both are live, so this
		// reads the body rather than just the status.
		const body = err.body as
			| {
					message?: string;
					code?: ApiErrorCode;
					fields?: Record<string, string>;
					details?: Record<string, string>;
			  }
			| string;
		if (typeof body === 'string') {
			return new ApiError(err.status, codeForStatus(err.status), body);
		}
		return new ApiError(
			err.status,
			body?.code ?? codeForStatus(err.status),
			body?.message ?? 'Request failed',
			body?.fields,
			body?.details
		);
	}
	return mapCoreError(err);
}

// Providers resolve lazily and memoize, so building deps per request costs a
// few property reads — no provider is constructed here.
function buildDeps(event: RequestEvent): SelvaDeps {
	return depsFromConfig(
		event.locals.providers,
		{
			definitions: getDefinitionService(),
			orgAssets: getOrgAssetService()
		},
		{
			// Resolved per request, not captured: both codecs re-key on the secret,
			// so a rotated SELVA_HMAC_KEY takes effect without a restart.
			tokens: {
				shareLinks: shareLinkCodec(),
				invites: inviteCodec(),
				apiTokens: apiTokenCodec(),
				signInMaxAgeMs,
				resolutionCache: apiTokenResolutions,
				// Under a provider that issues API tokens, Selva keys are off.
				mayHoldApiTokens: event.locals.providers.auth.bearer ? refuseAllApiTokens : undefined
			},
			// Passed explicitly — depsFromConfig's defaults would silently ignore
			// this deployment's MAX_*_FILE_SIZE_BYTES.
			uploadLimits: {
				maxDefinitionFileSize: MAX_DEFINITION_FILE_SIZE,
				maxImageFileSize: MAX_IMAGE_FILE_SIZE
			},
			// Cache is keyed on server id; without this a compute-config write
			// leaves a warm client holding a rotated URL or key.
			evictComputeClient,
			onComputeConfigSaved: () => serverResolver.forget(),
			notifications: getNotificationProvider(),
			instanceName: getBranding().name,
			apiTokenSettingsPath: '/team/tokens',
			// Module singleton: the limiter must outlive this per-request deps object.
			apiRateLimiter
		}
	);
}

export function toApiRequest(event: RequestEvent): ApiRequest {
	return {
		ctx: event.locals.ctx,
		user: event.locals.user,
		profile: event.locals.profile,
		log: event.locals.log,
		params: event.params,
		url: publicUrl(event.url),
		request: event.request,
		deps: buildDeps(event)
	};
}

/**
 * Mount a transport-free handler as a SvelteKit `RequestHandler`.
 *
 * Routes addressed by a project or definition pass `scopeTarget`, so a key
 * scoped to that project or definition can reach them; solve routes pass
 * `action: 'solve'`; creates pass `idempotent: true`.
 */
export function mount(
	fallback: string,
	handler: ApiHandler,
	opts: Pick<RunHandlerOptions, 'action' | 'scopeTarget' | 'anyScope' | 'idempotent'> = {}
) {
	return (event: RequestEvent): Promise<Response> =>
		runHandler(handler, toApiRequest(event), { fallback, mapError: mapAppError, ...opts });
}

/** Mount a handler whose response or notification includes a credential-bearing link. */
export function mountWithTrustedOrigin(fallback: string, handler: ApiHandler) {
	return mount(fallback, async (req) => {
		if (!trustedPublicOrigin(req.url)) {
			throw new ApiError(
				503,
				ApiErrorCode.INTERNAL,
				'Set ORIGIN to the public URL of this Selva instance.'
			);
		}
		return handler(req);
	});
}

/**
 * The per-token rate limit for a route that builds its own `Response` instead
 * of going through `mount`: charged before the handler runs, and `RateLimit-*`
 * on every token response, thrown errors included.
 */
export function withApiRateLimit<E extends RequestEvent>(
	handler: (event: E) => Promise<Response>
): (event: E) => Promise<Response> {
	return async (event) => {
		const verdict = await chargeApiRateLimit(event.locals.ctx, apiRateLimiter);
		if (verdict && !verdict.allowed) return rateLimitedResponse(verdict);
		try {
			return withRateLimitHeaders(await handler(event), verdict);
		} catch (err) {
			if (!verdict || !isHttpError(err)) throw err;
			return withRateLimitHeaders(json(err.body, { status: err.status }), verdict);
		}
	};
}
