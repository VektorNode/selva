import type { RequestHandler } from './$types';
import { apiError, ApiErrorCode, errorResponse, handleApiError } from '#lib/server/api-errors.js';
import { wantsAsync } from '@selvajs/solve/server';
import { startAsyncSolve } from '#lib/server/compute/asyncSolves.server.js';
import { parseBody, requireCaller, requireParams } from '#lib/server/api/http.js';
import { responseVariant } from '@selvajs/solve/server';
import { computeRequestCap } from '#lib/server/compute/engine.server.js';
import { requireMaxBodySize } from '#lib/server/admin-auth.server.js';
import { runSolve } from '#lib/server/compute/solve.server.js';
import { mapSolveError } from '#lib/server/compute/solveErrors.server.js';
import { solveIdempotencyStore } from '#lib/server/computeIdempotency.server.js';
import { withApiRateLimit } from '#lib/server/api/sveltekit.js';
import {
	SolveBodySchema,
	idempotencyCallerId,
	readIdempotencyKey,
	requestFingerprint,
	runIdempotent
} from '@selvajs/server/api';

/**
 * The definition-addressed solve — v1's flagship action, and what the CLI's
 * `solve` command maps to.
 *
 * It shares the whole solve core with `POST /api/v1/compute` but reaches it
 * only via the `user` access variant, so a share token can never authorize it:
 * the guid comes from the path, and `locals.ctx` is required. `/api/v1/compute`
 * keeps the URL-addressed and share-token flows.
 */

// Charged here, not in `runSolve`: an idempotent replay never reaches it, so a
// key could replay one large solve without limit.
export const POST: RequestHandler = withApiRateLimit(async ({ request, params, locals, url }) => {
	requireMaxBodySize(request, computeRequestCap());

	const loadStart = performance.now();
	const prepMarks: [string, number][] = [];
	let prevMark = performance.now();
	const mark = (label: string) => {
		prepMarks.push([label, performance.now() - prevMark]);
		prevMark = performance.now();
	};

	const { guid } = requireParams(params, 'guid');
	const { ctx, user } = requireCaller(locals);

	// This route streams and marks its own metrics, so it is deliberately not
	// wrapped in `apiRoute`/`mount` — nothing above it turns a thrown error into
	// the response envelope. `parseBody` raises `ApiError` now that the request
	// helpers are transport-free, so it is funnelled through `handleApiError`
	// here; without it a bad body escapes as an unhandled 500, not the 400 it is.
	const body = await parseBody(request, SolveBodySchema, { missingAs: {} }).catch((err) =>
		handleApiError(err, 'Invalid solve request', locals.log)
	);
	mark('body');

	const definitionUrl = `local:${guid}`;
	if (body.definitionUrl !== undefined && body.definitionUrl !== definitionUrl) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`definitionUrl must be '${definitionUrl}' or omitted on this endpoint.`
		);
	}

	const solve = (signal?: AbortSignal) =>
		runSolve({
			// The `user` variant is the only one constructible here — this route has
			// no share-token branch and must never grow one.
			access: { kind: 'user', ctx, rateLimitKey: `user:${user.id}` },
			definitionUrl,
			values: body.values,
			channel: body.channel,
			versionId: body.versionId ?? null,
			solveMode: body.mode,
			request,
			signal,
			locals,
			loadStart,
			prepMarks,
			// A guid is guessable, so an unreachable definition must read as
			// missing rather than forbidden.
			concealAccessFailure: true,
			tokenCharged: true
		});

	// Detached, the 202 is the response and the solve's own lands later, so there is nothing for an
	// idempotency key to replay: a retried POST starts a second solve.
	if (wantsAsync(request)) {
		return startAsyncSolve(locals, (signal) =>
			solve(signal).catch((err) => {
				try {
					mapSolveError(err, locals);
				} catch (mapped) {
					return errorResponse(mapped, locals.log);
				}
			})
		);
	}

	try {
		const clientKey = readIdempotencyKey(request);
		if (!clientKey) return await solve();

		// The stored body is already encoded, so a gzip or binary reply must never
		// replay to a client that can't read it.
		const encoding = responseVariant({
			accept: request.headers.get('accept') ?? '',
			acceptEncoding: request.headers.get('accept-encoding') ?? ''
		});
		// The body is already consumed, so the fingerprint hashes the parsed value.
		return await runIdempotent(
			{
				store: solveIdempotencyStore,
				callerId: `${idempotencyCallerId(ctx)} ${encoding}`,
				clientKey,
				fingerprint: await requestFingerprint('POST', url, JSON.stringify(body))
			},
			solve
		);
	} catch (err) {
		mapSolveError(err, locals);
	}
});
