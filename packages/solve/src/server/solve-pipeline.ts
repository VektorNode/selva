/**
 * Runs one solve against a warm scheduler and classifies how it ended: a solved response, or an
 * expected failure as a value instead of a throw. Single-flight shares this part, so its args come
 * from the caller that started the flight. Anything per caller must be in the coalesce key, or,
 * like `sessionId`, be harmless for the joiners to inherit.
 */

import {
	ErrorCodes,
	ComputeError,
	type ServerTiming,
	type SolveDefinition
} from '@selvajs/compute/core';
import type {
	DataTree,
	GrasshopperComputeResponse,
	RhinoModelUnit,
	SelvaEventTarget,
	SolveMode
} from '@selvajs/compute/grasshopper';
import type { CachedClient } from './client-cache.js';
import { isByteCacheRef } from './definition-byte-cache.js';
import {
	createResponseEncoder,
	type ResponseEncoder,
	type SolveEnvelope
} from './response-encoding.js';
import type { CacheVerdict, DefBytesVerdict } from './server-timing.js';

export interface SolvePipelineArgs {
	/**
	 * Raw `.gh` bytes, or a byte-cache `DefinitionRef` whose bytes the scheduler
	 * materializes only when an upload is unavoidable — a pointer-known solve
	 * moves zero bytes.
	 */
	definitionSource: SolveDefinition;
	inputTree: DataTree[];
	client: CachedClient;
	responseMaxBytes: number;
	/** Per-solve live-event callback the compute server hands to the definition; absent when the caller opened no stream. */
	selvaEvents?: SelvaEventTarget;
	/** The starting caller's. Joiners route on it too, which only costs them a warm child. */
	sessionId?: string;
	/** In the coalesce key: a preview carries no deferred files, so a full solve must never join one. */
	solveMode?: SolveMode;
	/** In the coalesce key too: the same inputs in another unit are another solve. */
	modelUnits?: RhinoModelUnit;
	/** Request headers for this solve only, e.g. `X-Selva-Definition`. */
	headers?: Record<string, string>;
	/**
	 * Forwarded to the scheduler so a client disconnect cancels the upstream
	 * compute call. Its `aborted` flag also tells that apart from an abort nobody asked for.
	 */
	signal: AbortSignal;
}

/**
 * `ok` carries the envelope; every other variant names an expected failure:
 * `SolveEngine.toWebResponse` maps each to a status. `durationMs` on error variants is the solve
 * wall time up to the failure, for the metric record.
 */
export type SolveEngineOutcome =
	| {
			kind: 'ok';
			envelope: SolveEnvelope;
			solveMs: number;
			errorCount: number;
			warningCount: number;
	  }
	| SolveFailure;

export type SolveFailure =
	| { kind: 'timeout'; durationMs: number; message: string }
	| { kind: 'client_abort'; durationMs: number }
	| { kind: 'too_large' }
	/** The compute server refused the request body (its `RHINO_COMPUTE_MAX_REQUEST_SIZE`). */
	| { kind: 'request_too_large'; durationMs: number; message: string }
	/**
	 * Retryable: no result, through no fault of the request, and `retryAfterSeconds` is a backoff
	 * hint. Scheduler backpressure rejected the solve before it ran (`queue_full`,
	 * `queue_timeout`), or its client was shut down under it (`interrupted`).
	 */
	| {
			kind: 'shed';
			durationMs: number;
			reason: 'queue_full' | 'queue_timeout' | 'interrupted';
			retryAfterSeconds: number;
			message: string;
	  }
	| { kind: 'compute_error'; durationMs: number; error: unknown };

/** One finished solve, shared by every caller coalesced onto it. */
export interface SolvedFlight {
	kind: 'solved';
	response: GrasshopperComputeResponse;
	encoder: ResponseEncoder;
	solveMs: number;
	rhino: ServerTiming | null;
	settle: CacheVerdict;
	/** The verdict of the ref that ran: a coalesced caller's own ref never loads anything. */
	defBytes?: DefBytesVerdict;
}

function shed(
	durationMs: number,
	reason: 'queue_full' | 'queue_timeout' | 'interrupted',
	message: string
): SolveFailure {
	return { kind: 'shed', durationMs, reason, retryAfterSeconds: 1, message };
}

/** The solve lost its client, and no caller asked for that: a config write or a shutdown. */
export function interrupted(durationMs: number): SolveFailure {
	return shed(durationMs, 'interrupted', 'The solve was interrupted. Retry shortly.');
}

function classifyFailure(err: unknown, durationMs: number, args: SolvePipelineArgs): SolveFailure {
	if (!(err instanceof ComputeError)) return { kind: 'compute_error', durationMs, error: err };
	if (err.statusCode === 413) {
		const cap = args.client.limits.maxRequestBytes;
		return {
			kind: 'request_too_large',
			durationMs,
			message:
				`The inputs are larger than the compute server accepts` +
				(cap ? ` (${Math.round(cap / (1024 * 1024))} MB)` : '') +
				'. Its admin can raise RHINO_COMPUTE_MAX_REQUEST_SIZE.'
		};
	}
	// Rhino.Compute answers 504 when it stops a solve at its own `--timeout`. `@selvajs/compute`
	// files every 504 as a network error, which would show a running server as unreachable.
	if (err.statusCode === 504) {
		return {
			kind: 'timeout',
			durationMs,
			message:
				"The solve ran past the compute server's time limit. Its admin can raise RHINO_COMPUTE_TIMEOUT."
		};
	}
	switch (err.code) {
		case ErrorCodes.TIMEOUT_ERROR:
			return {
				kind: 'timeout',
				durationMs,
				message: `Solve exceeded the ${Math.round(args.client.limits.solveDeadlineMs / 1000)}s deadline set by the compute server.`
			};
		case ErrorCodes.ABORTED:
			return args.signal.aborted ? { kind: 'client_abort', durationMs } : interrupted(durationMs);
		case ErrorCodes.RESPONSE_TOO_LARGE:
			return { kind: 'too_large' };
		// Queue-full or queue-timeout rejects the solve before compute runs — a load
		// signal, not a failure, so it's `shed` rather than `compute_error`.
		case ErrorCodes.QUEUE_FULL:
			return shed(durationMs, 'queue_full', 'Compute server is at capacity. Retry shortly.');
		case ErrorCodes.QUEUE_TIMEOUT:
			return shed(
				durationMs,
				'queue_timeout',
				'Compute request waited too long in the queue. Retry shortly.'
			);
		default:
			return { kind: 'compute_error', durationMs, error: err };
	}
}

function defBytesVerdict(source: SolveDefinition): DefBytesVerdict | undefined {
	if (!isByteCacheRef(source)) return undefined;
	const { loaded, fromCache } = source.outcome;
	return !loaded ? 'skipped' : fromCache ? 'hit' : 'miss';
}

export async function runSolvePipeline(
	args: SolvePipelineArgs
): Promise<SolvedFlight | SolveFailure> {
	let rhino: ServerTiming | null = null;
	const solveStart = performance.now();
	try {
		const detail = await args.client.scheduler.solveDetailed(
			args.definitionSource,
			args.inputTree,
			{
				signal: args.signal,
				selvaevents: args.selvaEvents,
				sessionId: args.sessionId,
				solveMode: args.solveMode,
				modelunits: args.modelUnits,
				headers: args.headers,
				onServerTiming: (t) => {
					rhino = t;
				}
			}
		);
		const defBytes = defBytesVerdict(args.definitionSource);
		return {
			kind: 'solved',
			response: detail.response,
			encoder: createResponseEncoder(detail.response, args.responseMaxBytes),
			solveMs: performance.now() - solveStart,
			rhino,
			settle: { fromCache: detail.fromCache, definitionReuploaded: detail.definitionReuploaded },
			...(defBytes ? { defBytes } : {})
		};
	} catch (err) {
		return classifyFailure(err, performance.now() - solveStart, args);
	}
}
