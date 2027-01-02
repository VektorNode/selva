/**
 * Runs a resolved solve and returns how it ended. No request and no response: a run that outlives
 * its request, or never had one, calls this too.
 */

import type { ComputeServerConfig } from '@selvajs/platform';
import type { UISchema } from '@selvajs/schemas';
import type { SolveMode } from '@selvajs/compute/grasshopper';
import { fetchSchemaFromCompute } from '@selvajs/server/definitions';
import { renderThrown } from '@selvajs/server/logging';
import {
	MAX_SOLVE_DEADLINE_MS,
	solveInputsFromSchema,
	type SolveEngineOutcome,
	type SolveInput
} from '@selvajs/solve/server';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { engine } from '#lib/server/compute/engine.server.js';
import { solveSessionId } from '#lib/server/compute/sessionId.server.js';
import { providers } from '#lib/server/providers.server.js';
import {
	bindLiveSolve,
	liveOwnerKey,
	solveEndedKind
} from '#lib/server/solveEvents/liveSolve.server.js';
import {
	admitSolveInputs,
	type MarkPhase,
	type SolveAccess,
	type SolveLocals,
	type SolveTarget
} from './solveTarget.server';

export interface ExecuteSolveArgs {
	target: SolveTarget;
	access: SolveAccess;
	values: Record<string, unknown>;
	signal: AbortSignal;
	solveMode: SolveMode;
	/** See `SolveParams.streamId`. */
	streamId: string | null;
	/** Pick the encoding of the result: the caller's `Accept` and `Accept-Encoding`. */
	accept: string;
	acceptEncoding: string;
	loadStartMs: number;
	defLoadMs: number;
	prepMarks: [string, number][];
	log: SolveLocals['log'];
	mark: MarkPhase;
}

/**
 * Throws the HTTP error when there is no compute server, or when a version's missing schema can't
 * be read or refuses the values. Every failure of the solve itself is an outcome.
 */
export async function executeSolve(args: ExecuteSolveArgs): Promise<SolveEngineOutcome> {
	const { target, access, values, mark } = args;

	const server = await target.computeServer;
	mark('resolveServer');

	const schema = target.schema ?? (await backfillSchema(args, server));
	const inputs = target.inputs ?? inputsOfBackfilled(schema, values);

	const live = bindLiveSolve({
		ownerKey: liveOwnerKey(access.kind === 'user' ? access.ctx.userId : null),
		streamId: args.streamId,
		// Outlives any server's deadline by a margin, so a callback racing the response is not
		// refused. Minted before the warm client that knows this server's deadline.
		tokenTtlMs: MAX_SOLVE_DEADLINE_MS + 60_000
	});

	// `SolveEngine.solve` owns warm-client lookup, input-tree build, single-flight
	// coalescing (a coalesced solve aborts only when its last caller leaves), and
	// per-caller encoding.
	let outcome: SolveEngineOutcome | undefined;
	try {
		outcome = await engine.solve({
			server,
			definitionSource: target.definitionSource,
			definitionKey: target.definitionKey,
			inputs,
			values,
			signal: args.signal,
			accept: args.accept,
			acceptEncoding: args.acceptEncoding,
			definitionGuid: target.guid ?? undefined,
			loadStartMs: args.loadStartMs,
			defLoadMs: args.defLoadMs,
			prepMarks: args.prepMarks,
			selvaEvents: live.selvaEvents,
			sessionId: solveSessionId(access, target.guid),
			solveMode: args.solveMode,
			modelUnits: schema?.modelUnits
		});
	} finally {
		live.end(outcome ? solveEndedKind(outcome) : 'error');
	}
	mark('solve');
	return outcome;
}

function inputsOfBackfilled(
	schema: UISchema | undefined,
	values: Record<string, unknown>
): SolveInput[] {
	if (!schema) {
		apiError(
			503,
			ApiErrorCode.COMPUTE_UNAVAILABLE,
			"This version's inputs could not be read. Retry shortly."
		);
	}
	return admitSolveInputs(solveInputsFromSchema(schema), values);
}

// BRIDGE: remove ~2026-09 — lazy backfill for versions uploaded before schema
// caching existed. Best-effort. Removing it: delete this function, tighten
// `DefinitionVersion.schema` to required in platform types + Zod, and drop the
// live-fetch fallback in loadForRender.server.ts.
async function backfillSchema(
	{ target, access, log, mark }: ExecuteSolveArgs,
	server: ComputeServerConfig
): Promise<UISchema | undefined> {
	if (!target.schemaMissingFrom) return undefined;
	const { versionId, ref } = target.schemaMissingFrom;
	let schema: UISchema | undefined;
	try {
		// Warms the byte-cache entry the upcoming solve's `load()` would hit anyway.
		const bytes = await ref.load();
		schema = await fetchSchemaFromCompute(bytes, server);
		await providers.data.definitions.setVersionSchema(access.ctx, versionId, schema);
	} catch (err) {
		log.warn('Schema backfill failed', {
			component: 'API/Compute',
			versionId,
			err: renderThrown(err)
		});
	}
	// Backfill calls the compute server — seconds when it fires. If this shows
	// up repeatedly for the same definition, setVersionSchema isn't sticking.
	mark('schemaBackfill');
	return schema;
}
