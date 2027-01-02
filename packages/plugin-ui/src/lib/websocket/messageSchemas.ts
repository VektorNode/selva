/**
 * Runtime validation for inbound WebSocket messages from the Grasshopper plugin.
 *
 * The schemas here are **wire-format guards**, not domain validators: each one mirrors
 * the shape the UI handlers actually read. The embedded `UISchema` is treated as
 * opaque (`z.unknown()`) — its contract belongs to `@selvajs/schemas`, and
 * forcing a parallel Zod mirror would only add maintenance drift.
 *
 * The motivating bugs:
 *   - `metadataUpdated` once sent a nested `DiscoveredParameters` object instead of
 *     the flat array the UI expected. `forEach` threw a `TypeError`, the dispatcher
 *     swallowed it, and the UI silently froze.
 *   - `parametersAdded` once wrapped its payload under `data:` when the UI read
 *     `availableParams` from the top level. Missing field → `undefined` →
 *     fallback round-trip via `requestInitialData`. No error surfaced.
 *
 * Both classes of bug are caught at the dispatcher boundary by the schemas here.
 * See `docs/adr/0002-grasshopper-bridge-seam.md` for the design rationale.
 */

import { z } from 'zod';

// ============================================================================
// Shared envelope
// ============================================================================

const baseEnvelope = z.object({
	type: z.string(),
	sessionId: z.string()
});

// ============================================================================
// Per-message schemas
// ============================================================================

// Newtonsoft's default serializer emits explicit `null` for unset optional
// strings (e.g. `message = null` on BroadcastSchemaSaved). All optional
// fields here use `.nullish()` (= optional + null-tolerant) for that reason —
// the handlers already treat null and undefined the same way.

const initialDataSchema = baseEnvelope.extend({
	type: z.literal('initialData'),
	schema: z.unknown().nullish(),
	schemaHash: z.string().nullish(),
	availableParams: z.unknown().nullish(),
	currentValues: z.record(z.string(), z.unknown()).nullish(),
	outputs: z.record(z.string(), z.unknown()).nullish(),
	isSolving: z.boolean().nullish()
});

const schemaUpdatedSchema = baseEnvelope.extend({
	type: z.literal('schemaUpdated'),
	schema: z.unknown(),
	schemaHash: z.string().nullish(),
	removedIds: z.array(z.string()).nullish()
});

const schemaSaveRejectedSchema = baseEnvelope.extend({
	type: z.literal('schemaSaveRejected'),
	schema: z.unknown(),
	schemaHash: z.string().nullish(),
	reason: z.string().nullish()
});

const schemaSavedSchema = baseEnvelope.extend({
	type: z.literal('schemaSaved'),
	success: z.boolean(),
	message: z.string().nullish()
});

/**
 * `metadataUpdated` carries a **flat array** of per-parameter patches keyed by id.
 * Sending the raw `DiscoveredParameters` shape (with nested `inputs` / `outputs`)
 * was the original wire bug — this schema catches that regression at the boundary.
 */
const metadataChangeEntrySchema = z.object({
	id: z.string(),
	nickname: z.string().nullish(),
	description: z.string().nullish(),
	minimum: z.number().nullish(),
	maximum: z.number().nullish(),
	stepSize: z.number().nullish(),
	options: z.record(z.string(), z.string().nullish()).nullish()
});

const metadataUpdatedSchema = baseEnvelope.extend({
	type: z.literal('metadataUpdated'),
	changedParams: z.array(metadataChangeEntrySchema).nullish()
});

/**
 * `parametersAdded` must carry `availableParams` at the **top level** — wrapping it
 * under `data` (the generic envelope shape) silently breaks the handler. We don't
 * validate the inner `DiscoveredParameters` deeply because the handler tolerates
 * missing inner arrays.
 */
const parametersAddedSchema = baseEnvelope.extend({
	type: z.literal('parametersAdded'),
	availableParams: z.unknown().nullish()
});

/** A runtime message raised during the solve. `level` stays open like `runtimeMessage`'s. */
const solveDiagnosticSchema = z.object({
	level: z.string(),
	message: z.string(),
	source: z.string().nullish(),
	isGate: z.boolean().nullish()
});

/** The plugin's verdict on the solve (`SolveOutcome` in wire-schema.json). */
const solveOutcomeSchema = z.object({
	diagnostics: z.array(solveDiagnosticSchema),
	blocked: z.boolean(),
	aborted: z.boolean()
});

const outputsSchema = baseEnvelope.extend({
	type: z.literal('outputs'),
	outputs: z.record(z.string(), z.unknown()).nullish(),
	fileOutputs: z.record(z.string(), z.unknown()).nullish(),
	binaryBatchCount: z.number().nullish(),
	modelUnits: z.string().nullish(),
	// Non-mesh display items (curves/points) ride the envelope as JSON; shape is validated by the
	// compute parser, so here we only assert it's an array when present.
	displayItems: z.array(z.unknown()).nullish(),
	// The verdict rides the outputs envelope rather than a channel of its own, so a solve's
	// messages and the outputs they describe can never interleave wrongly.
	outcome: solveOutcomeSchema.nullish()
});

// outputUpdate is currently subscribed by usePreviewState but not broadcast by the
// plugin. Schema kept for symmetry so a future broadcaster doesn't need a parallel
// validator change.
const outputUpdateSchema = baseEnvelope.extend({
	type: z.literal('outputUpdate'),
	outputs: z.record(z.string(), z.unknown()).nullish(),
	fileOutputs: z.record(z.string(), z.unknown()).nullish()
});

const currentValuesSchema = baseEnvelope.extend({
	type: z.literal('currentValues'),
	values: z.record(z.string(), z.unknown())
});

/** Each `SyncChange` is serialized from a C# class — PascalCase property names. */
const syncChangeSchema = z.object({
	ParamId: z.string(),
	ParamNickname: z.string(),
	Field: z.enum(['nickname', 'description']),
	SchemaValue: z.unknown(),
	GHValue: z.unknown(),
	Direction: z.enum(['fromGH', 'toGH'])
});

const syncPreviewSchema = baseEnvelope.extend({
	type: z.literal('syncPreview'),
	fromGH: z.array(syncChangeSchema),
	toGH: z.array(syncChangeSchema)
});

const syncAppliedSchema = baseEnvelope.extend({
	type: z.literal('syncApplied'),
	success: z.boolean(),
	message: z.string().nullish()
});

const solvingStateSchema = baseEnvelope.extend({
	type: z.literal('solvingState'),
	isSolving: z.boolean()
});

const runtimeMessageSchema = baseEnvelope.extend({
	type: z.literal('runtimeMessage'),
	level: z.string(),
	message: z.string(),
	timestamp: z.string().nullish()
});

// One live event from a running solve. `event.type` is open on purpose: a new event kind is
// additive on every transport, and the session ignores kinds it doesn't know.
const solveEventSchema = baseEnvelope.extend({
	type: z.literal('solveEvent'),
	event: z.object({
		solveId: z.string(),
		seq: z.number(),
		at: z.string(),
		type: z.string(),
		payload: z.record(z.string(), z.unknown()).nullish()
	})
});

// ============================================================================
// Selva account and upload (SelvaAccount, SelvaTargets, … in wire-schema.json)
// ============================================================================

const selvaVersionTargetSchema = z.object({
	definitionGuid: z.string(),
	displayName: z.string(),
	projectName: z.string().nullish(),
	latestVersionNumber: z.number(),
	liveVersionNumber: z.number().nullish(),
	linkedVersionNumber: z.number().nullish(),
	newerVersions: z.array(
		z.object({
			versionNumber: z.number(),
			uploadedAt: z.string(),
			byYou: z.boolean(),
			changeNote: z.string().nullish()
		})
	)
});

const selvaAccountSchema = baseEnvelope.extend({
	type: z.literal('selvaAccount'),
	account: z.object({
		status: z.enum(['signedOut', 'signingIn', 'signedIn']),
		origin: z.string().nullish(),
		host: z.string().nullish(),
		knownOrigins: z.array(z.string()),
		user: z.object({ email: z.string(), displayName: z.string().nullish() }).nullish(),
		org: z.object({ id: z.string(), name: z.string() }).nullish(),
		expiresAt: z.string().nullish(),
		extraScopes: z.array(z.string()),
		storage: z.enum(['keychain', 'memory']),
		message: z.string().nullish(),
		apiKeys: z.boolean().nullish()
	})
});

const selvaTargetsSchema = baseEnvelope.extend({
	type: z.literal('selvaTargets'),
	targets: z.object({
		origin: z.string(),
		projects: z.array(z.object({ id: z.string(), name: z.string() })),
		suggestion: selvaVersionTargetSchema.nullish(),
		matches: z.array(selvaVersionTargetSchema),
		defaults: z.object({
			displayName: z.string(),
			description: z.string().nullish(),
			category: z.string().nullish(),
			tags: z.array(z.string())
		}),
		file: z.object({ name: z.string(), sizeBytes: z.number() }),
		blockedReason: z.string().nullish()
	})
});

const selvaUploadProgressSchema = baseEnvelope.extend({
	type: z.literal('selvaUploadProgress'),
	progress: z.object({ stage: z.enum(['preparing', 'creatingProject', 'uploading', 'publishing']) })
});

const selvaUploadResultSchema = baseEnvelope.extend({
	type: z.literal('selvaUploadResult'),
	result: z.object({
		ok: z.boolean(),
		definitionGuid: z.string().nullish(),
		displayName: z.string().nullish(),
		versionNumber: z.number().nullish(),
		live: z.boolean(),
		url: z.string().nullish(),
		error: z.string().nullish(),
		cancelled: z.boolean().nullish()
	})
});

// ============================================================================
// Canvas placement (the author places params from Grasshopper's canvas)
// ============================================================================

const layoutPlacementSchema = z.object({
	paramId: z.string(),
	itemType: z.enum(['input', 'output']),
	// Null in a flat layout.
	tabId: z.string().nullish(),
	tabLabel: z.string().nullish(),
	groupId: z.string(),
	groupLabel: z.string()
});

const layoutPlacedSchema = baseEnvelope.extend({
	type: z.literal('layoutPlaced'),
	schema: z.unknown(),
	schemaHash: z.string(),
	placements: z.array(layoutPlacementSchema),
	removedIds: z.array(z.string()),
	summary: z.string()
});

const canvasSelectionSchema = baseEnvelope.extend({
	type: z.literal('canvasSelection'),
	ids: z.array(z.string())
});

const revealItemSchema = baseEnvelope.extend({
	type: z.literal('revealItem'),
	paramId: z.string()
});

// `disconnecting` uses the generic `BroadcastMessage` envelope — payload nested
// under `data` — and is handled inline in `handleMessage` before validation kicks
// in. No schema needed.

// ============================================================================
// Rhino panel file dialogs (replies only ever reach the panel's own socket)
// ============================================================================

const hostSaveFileResultSchema = baseEnvelope.extend({
	type: z.literal('hostSaveFileResult'),
	requestId: z.string(),
	outcome: z.enum(['saved', 'cancelled', 'failed']),
	error: z.string().nullish()
});

const hostPickFileResultSchema = baseEnvelope.extend({
	type: z.literal('hostPickFileResult'),
	requestId: z.string(),
	outcome: z.enum(['cancelled', 'failed']),
	error: z.string().nullish()
});

// The header of a binary host-frame.ts frame; the dispatcher adds the file as `body`.
const hostPickedFileSchema = baseEnvelope.extend({
	type: z.literal('hostPickedFile'),
	requestId: z.string(),
	name: z.string()
});

// ============================================================================
// Export as app (replies only ever reach the socket that asked)
// ============================================================================

// The header of a binary host-frame.ts frame; the dispatcher adds the Selva app file as `body`.
const exportedAppSchema = baseEnvelope.extend({
	type: z.literal('exportedApp'),
	requestId: z.string()
});

// The icon of this definition's last export, base64 PNG; null when it had none.
const appIconSchema = baseEnvelope.extend({
	type: z.literal('appIcon'),
	requestId: z.string(),
	icon: z.string().nullable()
});

const exportAppFailedSchema = baseEnvelope.extend({
	type: z.literal('exportAppFailed'),
	requestId: z.string(),
	error: z.string().nullish()
});

// ============================================================================
// Geometry inputs (answers go to every socket; the page matches its requestId)
// ============================================================================

const pickGeometryResultSchema = baseEnvelope.extend({
	type: z.literal('pickGeometryResult'),
	requestId: z.string(),
	paramId: z.string(),
	outcome: z.enum(['picked', 'cancelled', 'failed']),
	summary: z.string().nullish(),
	error: z.string().nullish()
});

// Sent after every clear, refused or not; null when nothing is picked into the param.
const geometrySummarySchema = baseEnvelope.extend({
	type: z.literal('geometrySummary'),
	paramId: z.string(),
	summary: z.string().nullable()
});

// ============================================================================
// Message types whose guard describes the whole message
// ============================================================================

export type WsSchemaSavedMessage = z.infer<typeof schemaSavedSchema>;
export type WsCurrentValuesMessage = z.infer<typeof currentValuesSchema>;
export type WsSyncPreviewMessage = z.infer<typeof syncPreviewSchema>;
export type WsSyncAppliedMessage = z.infer<typeof syncAppliedSchema>;
export type WsCanvasSelectionMessage = z.infer<typeof canvasSelectionSchema>;
export type WsRevealItemMessage = z.infer<typeof revealItemSchema>;

/** One metadata difference between Grasshopper and the schema. */
export type SyncChange = z.infer<typeof syncChangeSchema>;

/** What a sync would change, each way. */
export type SyncDiff = Pick<WsSyncPreviewMessage, 'fromGH' | 'toGH'>;

/** Where the plugin put one param: appended to `groupId`, which the editor creates if missing. */
export type LayoutPlacement = z.infer<typeof layoutPlacementSchema>;

// ============================================================================
// Dispatcher entry point
// ============================================================================

/**
 * Map of message type → schema. Anything not listed here is forwarded without
 * validation (e.g. server-introduced types that predate this validator). That's
 * deliberate: the validator is opt-in and shouldn't gate previously-working
 * message types.
 */
const schemasByType = {
	initialData: initialDataSchema,
	schemaUpdated: schemaUpdatedSchema,
	schemaSaveRejected: schemaSaveRejectedSchema,
	schemaSaved: schemaSavedSchema,
	metadataUpdated: metadataUpdatedSchema,
	parametersAdded: parametersAddedSchema,
	outputs: outputsSchema,
	outputUpdate: outputUpdateSchema,
	currentValues: currentValuesSchema,
	syncPreview: syncPreviewSchema,
	syncApplied: syncAppliedSchema,
	solvingState: solvingStateSchema,
	runtimeMessage: runtimeMessageSchema,
	solveEvent: solveEventSchema,
	selvaAccount: selvaAccountSchema,
	selvaTargets: selvaTargetsSchema,
	selvaUploadProgress: selvaUploadProgressSchema,
	selvaUploadResult: selvaUploadResultSchema,
	hostSaveFileResult: hostSaveFileResultSchema,
	hostPickFileResult: hostPickFileResultSchema,
	hostPickedFile: hostPickedFileSchema,
	exportedApp: exportedAppSchema,
	exportAppFailed: exportAppFailedSchema,
	appIcon: appIconSchema,
	pickGeometryResult: pickGeometryResultSchema,
	geometrySummary: geometrySummarySchema,
	layoutPlaced: layoutPlacedSchema,
	canvasSelection: canvasSelectionSchema,
	revealItem: revealItemSchema
} as const satisfies Record<string, z.ZodTypeAny>;

export type ValidatedMessageType = keyof typeof schemasByType;

/** Every message type with a validator — the wire-fixtures test derives its completeness check from this. */
export const validatedMessageTypes = Object.keys(schemasByType) as ValidatedMessageType[];

export type ValidationResult =
	{ ok: true; message: unknown } | { ok: false; type: string; error: z.ZodError };

/**
 * Validate an inbound message. Returns the (unchanged) message on success — the
 * dispatcher continues to pass the original object to handlers so that existing
 * TS narrowings remain accurate. On failure, returns the Zod error so the caller
 * can report the shape of the mismatch and drop the message. The issues carry
 * the offending value in `input`: log paths and codes, never `input` itself.
 *
 * Unknown message types pass through unvalidated to preserve forward
 * compatibility with server-side additions.
 */
export function validateInboundMessage(message: unknown): ValidationResult {
	if (!message || typeof message !== 'object' || !('type' in message)) {
		// Caller is expected to short-circuit before reaching here; treat as
		// validation failure so the dispatcher surfaces it.
		return {
			ok: false,
			type: '<missing>',
			error: new z.ZodError([
				{
					code: 'custom',
					message: 'Message is not an object or is missing the `type` field',
					path: [],
					input: message
				}
			])
		};
	}

	const type = (message as { type: unknown }).type;
	if (typeof type !== 'string') {
		return {
			ok: false,
			type: '<non-string>',
			error: new z.ZodError([
				{
					code: 'invalid_type',
					expected: 'string',
					message: '`type` must be a string',
					path: ['type'],
					input: type
				}
			])
		};
	}

	const schema = schemasByType[type as ValidatedMessageType];
	if (!schema) {
		return { ok: true, message };
	}

	const result = schema.safeParse(message);
	if (result.success) return { ok: true, message: result.data };
	return { ok: false, type, error: result.error };
}
