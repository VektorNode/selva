/**
 * The HTTP side of a solve, shared by `POST /api/v1/compute` (share-token and remote-URL
 * capable) and `POST /api/v1/definitions/{guid}/solve` (tenant-scoped, cookie or PAT): rate
 * limits, the share link's cap, metrics, the debug breakdown and the response. What it solves on
 * is `solveTarget.server.ts`, running it `executeSolve.server.ts`, a failure's answer
 * `solveErrors.server.ts`. What stays in a route: parsing its own body shape and deciding who
 * the caller is.
 */

import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import {
	ApiError,
	chargeApiRateLimit,
	rateLimitedResponse,
	toErrorBody,
	withRateLimitHeaders
} from '@selvajs/server/api';
import type { SolveMode } from '@selvajs/compute/grasshopper';
import type { SolveFailureKind } from '@selvajs/platform';
import { renderThrown } from '@selvajs/server/logging';
import {
	COMPUTE_PROFILE_HEADER,
	computeProfileHeader,
	type SolveEngineOutcome,
	type SolveEnvelope
} from '@selvajs/solve/server';
import { engine, COMPUTE_DEBUG } from '#lib/server/compute/engine.server.js';
import { solveOutcomeResponse } from '#lib/server/compute/solveErrors.server.js';
import { apiRateLimiter, checkComputeRateLimit } from '#lib/server/computeRateLimit.server.js';
import { getSolveMetricSink, providers } from '#lib/server/providers.server.js';
import { executeSolve } from './executeSolve.server';
import {
	parseDefinitionUrl,
	resolveSolveTarget,
	type SolveAccess,
	type SolveChannel,
	type SolveTarget
} from './solveTarget.server';

export interface SolveParams {
	access: SolveAccess;
	definitionUrl: string;
	/**
	 * The request body's inputs, read for a remote URL only. A stored definition's come from its
	 * version's schema: a caller, a share-link visitor included, must not choose its ids, types or
	 * bounds.
	 */
	inputs?: unknown;
	values: Record<string, unknown>;
	channel: SolveChannel;
	/** Explicit version pick; editor-only, never share-token accessible. */
	versionId: string | null;
	request: Request;
	/** Stops the solve. Default `request.signal`; a detached solve outlives its request, so it passes its own. */
	signal?: AbortSignal;
	/** Typed loosely: two route trees with different generated `$types` both call this. */
	locals: App.Locals;
	/** `performance.now()` at the very start of the request, before body parse. */
	loadStart: number;
	/** Prep sub-phase timings recorded before this call (body parse, token). */
	prepMarks: [string, number][];
	/**
	 * The caller's live-event stream (`GET /api/v1/solve-events?streamId=`). When it is open
	 * and theirs, this solve is bound to it: the server emits start/end, and the compute
	 * request carries a callback so the definition can emit mid-solve. Ignored otherwise.
	 */
	streamId?: string | null;
	/** See `SolveBodySchema.mode`. */
	solveMode?: SolveMode;
	/**
	 * Report an access refusal as 404 instead of 403.
	 *
	 * The definition-addressed route needs this: a guid is guessable, so
	 * 403-vs-404 there tells a caller whether a definition they cannot reach
	 * exists. `/api/v1/compute` leaves it off — its callers navigated to the
	 * definition, and a 403 is the more useful answer.
	 */
	concealAccessFailure?: boolean;
	/**
	 * The route already charged the key's request bucket, ahead of any idempotent
	 * replay that would skip this function, so it must not be charged twice.
	 */
	tokenCharged?: boolean;
}

/**
 * Run a solve and return the HTTP response.
 *
 * Throws `HttpError` (via `apiError`) for every refusal, and lets engine/network
 * failures propagate for the caller's outer catch to map — the two routes share
 * that mapping through `mapSolveError` in `solveErrors.server.ts`.
 */
export async function runSolve(params: SolveParams): Promise<Response> {
	const { access, definitionUrl, values, channel, request, locals, loadStart, prepMarks } = params;

	let prevMark = performance.now();
	const mark = (label: string) => {
		prepMarks.push([label, performance.now() - prevMark]);
		prevMark = performance.now();
	};

	const guid = parseDefinitionUrl(definitionUrl);

	// Both limits run before DB reads so throttled callers don't burn quota. A
	// token pays its own request bucket and its owner's compute bucket, so ten
	// keys of one user never buy ten times the compute.
	const tokenVerdict = params.tokenCharged
		? undefined
		: await chargeApiRateLimit(access.ctx, apiRateLimiter);
	if (tokenVerdict && !tokenVerdict.allowed) {
		recordMetric(params, null, 'rate_limited');
		return rateLimitedResponse(tokenVerdict);
	}
	const rateLimit = checkComputeRateLimit(access.rateLimitKey);
	if (!rateLimit.allowed) {
		recordMetric(params, null, 'rate_limited');
		return withRateLimitHeaders(computeRateLimitedResponse(rateLimit.retryAfter), tokenVerdict);
	}

	const target = await resolveSolveTarget({
		access,
		guid,
		definitionUrl,
		channel,
		versionId: params.versionId,
		inputs: params.inputs,
		values,
		concealAccessFailure: params.concealAccessFailure ?? false,
		locals,
		mark
	});

	// Everything above (auth, DB, blob/remote fetch) is the "load" phase; tree
	// build and solve are measured inside the pipeline.
	const defLoadMs = performance.now() - loadStart;

	// Atomic check-and-increment; runs before solve to avoid wasting compute.
	if (access.kind === 'share') {
		const next = await providers.data.shareLinks.tryIncrementSolveCount(access.ctx, access.link.id);
		if (next === null) {
			recordMetric(params, target, 'share_cap');
			apiError(429, ApiErrorCode.RATE_LIMITED, 'Share link solve cap reached.');
		}
		mark('shareCap');
	}

	const outcome = await executeSolve({
		target,
		access,
		values,
		signal: params.signal ?? request.signal,
		solveMode: params.solveMode ?? 'full',
		streamId: params.streamId ?? null,
		accept: request.headers.get('accept') ?? '',
		acceptEncoding: request.headers.get('accept-encoding') ?? '',
		loadStartMs: loadStart,
		defLoadMs,
		prepMarks,
		log: locals.log,
		mark
	});

	recordOutcome(params, target, outcome);

	if (outcome.kind === 'ok') {
		// Component names describe the definition's insides: a share-link viewer only runs it.
		const profile = outcome.envelope.metrics.rhino?.profile;
		if (profile && access.kind === 'user') {
			outcome.envelope.headers[COMPUTE_PROFILE_HEADER] = computeProfileHeader(profile);
		}

		if (COMPUTE_DEBUG) logDebugBreakdown(locals, request, outcome, defLoadMs, prepMarks);
	}

	// Builds the Response itself (incl. `Retry-After` on a rejected `shed`,
	// which `apiError` cannot set) and still throws `compute_error` through to
	// the caller's outer catch.
	return withRateLimitHeaders(solveOutcomeResponse(outcome), tokenVerdict);
}

function computeRateLimitedResponse(retryAfterSeconds: number | undefined): Response {
	const retryAfter = String(retryAfterSeconds ?? 1);
	const err = new ApiError(
		429,
		ApiErrorCode.RATE_LIMITED,
		`Too many compute requests. Retry in ${retryAfter}s.`,
		undefined,
		{ retryAfter }
	);
	return new Response(JSON.stringify(toErrorBody(err)), {
		status: 429,
		headers: { 'Content-Type': 'application/json', 'Retry-After': retryAfter }
	});
}

/**
 * One row per solve attempt, including attempts rejected before the solve runs: `target` is null
 * for one refused before its definition was read. Fire-and-forget: the sink never throws
 * (ISolveMetricSink contract).
 */
function recordMetric(
	{ access, definitionUrl, channel, locals }: SolveParams,
	target: SolveTarget | null,
	failureKind: SolveFailureKind,
	extra: { durationMs?: number; errorCount?: number; warningCount?: number } = {}
): void {
	getSolveMetricSink()
		.record(access.ctx, {
			definitionUrl,
			definitionId: target?.guid ?? null,
			versionId: target?.versionId ?? null,
			channel,
			orgId: target?.orgId ?? null,
			durationMs: extra.durationMs ?? 0,
			ok: failureKind === 'ok',
			failureKind,
			errorCount: extra.errorCount ?? 0,
			warningCount: extra.warningCount ?? 0
		})
		// Sinks are contracted not to throw, but nothing enforces it — a bad sink
		// must surface as a log line, not an unhandled rejection.
		.catch((err) =>
			locals.log.error('Solve-metric record failed', {
				component: 'API/Compute',
				err: renderThrown(err)
			})
		);
}

function recordOutcome(
	params: SolveParams,
	target: SolveTarget,
	outcome: SolveEngineOutcome
): void {
	if (outcome.kind !== 'ok') {
		const durationMs = 'durationMs' in outcome ? outcome.durationMs : undefined;
		recordMetric(params, target, outcome.kind, { durationMs });
		return;
	}
	recordMetric(params, target, 'ok', {
		durationMs: outcome.solveMs,
		errorCount: outcome.errorCount,
		warningCount: outcome.warningCount
	});
	// Best-effort: the solve already succeeded, so a failed counter write
	// must not turn into a request error. Local definitions only — remote
	// URLs have no record to bump.
	const { guid } = target;
	if (!guid) return;
	providers.data.definitions.incrementSolveCount(params.access.ctx, guid).catch((err) =>
		params.locals.log.warn('solveCount increment failed', {
			component: 'API/Compute',
			definitionId: guid,
			err: renderThrown(err)
		})
	);
}

/**
 * DEBUG (SELVA_FLAG_COMPUTE_DEBUG): the server-side overhead the solve metric's
 * `durationMs` doesn't capture. `load` = auth + DB + definition fetch; `tree` =
 * input tree build; `serialize` = JSON.stringify of the result.
 */
function logDebugBreakdown(
	locals: App.Locals,
	request: Request,
	outcome: { envelope: SolveEnvelope },
	defLoadMs: number,
	prepMarks: [string, number][]
): void {
	const { metrics } = outcome.envelope;
	locals.log.debug('Solve server-side phase breakdown', {
		component: 'Compute/server',
		loadMs: Math.round(defLoadMs),
		treeBuildMs: Math.round(metrics.treeBuildMs),
		solveMs: Math.round(metrics.solveMs),
		serializeMs: Math.round(metrics.serializeMs),
		gzipMs: Math.round(metrics.gzipMs),
		serverTotalMs: Math.round(metrics.serverTotalMs),
		serializedBytes: metrics.serializedBytes,
		// Component names and times only: the profile carries no values.
		slowestObjects: metrics.rhino?.profile?.map(({ name, nick, ms }) => `${name} "${nick}" ${ms}ms`)
	});
	if (metrics.compressedBytes !== null) {
		locals.log.debug(`Response encoded (${outcome.envelope.variant})`, {
			component: 'Compute/server',
			serializedBytes: metrics.serializedBytes,
			compressedBytes: metrics.compressedBytes,
			ratio: Number((metrics.serializedBytes / metrics.compressedBytes).toFixed(1))
		});
	} else {
		// If this fires for browser requests, a proxy in front is stripping
		// Accept-Encoding, making compression impossible end-to-end.
		const acceptEncoding = request.headers.get('accept-encoding') ?? '';
		locals.log.debug('Compression skipped', {
			component: 'Compute/server',
			acceptEncoding,
			hasAcceptEncoding: acceptEncoding !== ''
		});
	}
	// Names the step a `load` (or pre-solve) spike hides in.
	locals.log.debug('Prep breakdown', {
		component: 'Compute/server',
		...Object.fromEntries(prepMarks.map(([label, ms]) => [`p_${label}Ms`, Math.round(ms)]))
	});
	// The only place evictions surface — per-request Server-Timing only carries
	// hit/miss verdicts.
	const db = engine.stats().definitionBytes;
	locals.log.debug('Definition byte-cache counters', {
		component: 'Compute/def-bytes',
		hits: db.hits,
		misses: db.misses,
		evictions: db.evictions,
		entries: db.entries,
		retainedBytes: db.bytes
	});
}
