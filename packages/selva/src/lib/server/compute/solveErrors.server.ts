/**
 * What a failed solve looks like to the caller, for both solve routes: `{ message, code }` for an
 * outcome the engine reports, and the HTTP error for one that is thrown.
 */

import { isHttpError } from '@sveltejs/kit';
import { ComputeError, ErrorCodes, type ErrorCode } from '@selvajs/compute/core';
import { isApiError } from '@selvajs/server/api';
import { ComputeServerUnconfiguredError } from '@selvajs/server/compute';
import { renderThrown } from '@selvajs/server/logging';
import type { SolveEngineOutcome, SolveFailureCodes } from '@selvajs/solve/server';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { engine, COMPUTE_DEBUG_VERBOSE } from '#lib/server/compute/engine.server.js';
import { computeErrorLogFields } from '#lib/server/compute/errorLogFields.js';

const OUTCOME_CODES: Record<keyof SolveFailureCodes, ApiErrorCode> = {
	timeout: ApiErrorCode.COMPUTE_UNAVAILABLE,
	shed: ApiErrorCode.COMPUTE_UNAVAILABLE,
	request_too_large: ApiErrorCode.VALIDATION_FAILED,
	too_large: ApiErrorCode.UNPROCESSABLE
};

/**
 * The classes of Compute failure the caller can act on. Unreachable, credentials and saturation are
 * operator problems (503), a deadline is 504; anything else is a genuine solve failure (500).
 */
const COMPUTE_FAILURES: Partial<Record<ErrorCode, { status: 503 | 504; message: string }>> = {
	[ErrorCodes.NETWORK_ERROR]: { status: 503, message: 'Compute server is unreachable' },
	[ErrorCodes.CORS_ERROR]: { status: 503, message: 'Compute server is unreachable' },
	[ErrorCodes.AUTH_ERROR]: {
		status: 503,
		message:
			"Compute server rejected this deployment's credentials — check the compute API key configuration."
	},
	[ErrorCodes.RATE_LIMIT]: {
		status: 503,
		message: 'Compute server is rate-limiting requests. Retry shortly.'
	},
	[ErrorCodes.TIMEOUT_ERROR]: {
		status: 504,
		message: 'Compute server timed out running the solve.'
	}
};

/** The response for what the engine returned. Throws a `compute_error`, for {@link mapSolveError}. */
export function solveOutcomeResponse(outcome: SolveEngineOutcome): Response {
	return engine.toWebResponse(outcome, OUTCOME_CODES);
}

/** Turns whatever a solve route caught into the HTTP error to answer with. */
export function mapSolveError(err: unknown, locals: App.Locals): never {
	if (isHttpError(err)) throw err;
	// A guard's own refusal, not a failed solve — converted rather than
	// re-thrown. These routes return their Response directly instead of going
	// through `mount`, so an `ApiError` escaping here would reach SvelteKit,
	// which gives anything that isn't an `HttpError` a 500, turning a working
	// permission check into an operator error page.
	if (isApiError(err)) {
		apiError(err.status, err.code, err.message, err.fields, err.details);
	}

	if (err instanceof ComputeServerUnconfiguredError) {
		apiError(503, ApiErrorCode.COMPUTE_UNAVAILABLE, err.message);
	}

	const message = err instanceof Error ? err.message : 'Unknown error';
	locals.log.error('Solve request failed', {
		component: 'API/Compute',
		err: renderThrown(err),
		...computeErrorLogFields(err, COMPUTE_DEBUG_VERBOSE)
	});

	const failure = err instanceof ComputeError ? COMPUTE_FAILURES[err.code] : undefined;
	if (failure) apiError(failure.status, ApiErrorCode.COMPUTE_UNAVAILABLE, failure.message);

	// A transport-layer fetch failure means the compute server is unreachable,
	// not an internal error. (Raw TypeError only from fetches outside the compute
	// transport — the transport wraps its own into ComputeError NETWORK_ERROR.)
	if (err instanceof TypeError && message === 'fetch failed') {
		apiError(503, ApiErrorCode.COMPUTE_UNAVAILABLE, 'Compute server is unreachable');
	}

	apiError(500, ApiErrorCode.INTERNAL, message);
}
