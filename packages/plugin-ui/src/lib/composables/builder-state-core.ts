// Pure, framework-free transition logic for the builder state. No Svelte runes, no toast, no
// socket — every message handler is a function over a plain BuilderState plus a small `deps`
// bag (the SchemaSource, an undo-history hook, a notifier, and a clone fn). The reactive shell
// in useBuilderState.svelte.ts is a thin delegation layer over these; everything testable
// lives here and runs in the node-env vitest through a FakeSource.

import type { UISchema, DiscoveredInput, DiscoveredOutput, GroupConfig } from '@selvajs/schemas';
import {
	applyPlacements,
	getAllLayoutItems,
	locateParam,
	removeParamFromLayout
} from '#lib/features/builder/operations.js';
import { pruneUnusedMedia } from '#lib/features/builder/option-media.js';
import { updateParameterMetadata } from '#lib/features/preview/handlers.js';
import { processInitialDataSchema } from '#lib/utils/schema-defaults.js';
import type { SchemaSource } from '#lib/schema-source/schema-source.js';
import type {
	SyncDiff,
	SyncChange,
	WsInitialDataMessage,
	WsOutputsMessage,
	WsSchemaUpdatedMessage,
	WsSchemaSaveRejectedMessage,
	WsMetadataUpdatedMessage,
	WsParametersAddedMessage,
	WsSyncPreviewMessage,
	WsSyncAppliedMessage,
	WsLayoutPlacedMessage,
	WsCanvasSelectionMessage,
	WsRevealItemMessage
} from '#lib/websocket/websocket.svelte.js';

export interface BuilderState {
	availableInputs: DiscoveredInput[];
	availableOutputs: DiscoveredOutput[];
	/** Last schema received from the server. Read-only mirror; never edited directly by the UI. */
	canonical: UISchema | null;
	/** Hash of `canonical` as reported by the server. Echoed back on save for conflict detection. */
	canonicalHash: string | null;
	/** The schema the user is editing. Always a deep clone of `canonical` on load. */
	draft: UISchema | null;
	/** Flipped on the first mutation of `draft` in a session. Cleared on save / discard. */
	isDirty: boolean;
	/**
	 * Canonical changed under a dirty draft in a way the draft did not follow, so the draft is no
	 * longer "canonical + my edits" and a canvas placement can't be replayed onto it.
	 */
	divergedSinceFork: boolean;
	/** Bumped by every `markDirty`, so a save can tell whether the draft changed while in flight. */
	editRevision: number;
	/** documentId of the currently-loaded Grasshopper definition (carried on the schema). */
	documentId: string | null;
	loading: boolean;
	error: string;
	syncNeeded: boolean;
	activeTabId: string | null;
	syncDialogOpen: boolean;
	syncDiff: SyncDiff | null;
	syncLoading: boolean;
	outputValues: Record<string, unknown>;
	/** Units of the open Rhino document as of the last solve, by Rhino's name; null before one arrives. */
	documentUnits: string | null;
	/** Publishable param ids selected on the Grasshopper canvas, in canvas order. */
	canvasSelection: string[];
	/** Layout items to scroll to and flash. `seq` changes on every request, even for the same ids. */
	spotlight: { itemIds: string[]; seq: number } | null;
}

/** Toast surface the core talks to; the shell wires it to @selvajs/ui's `toast`. */
export interface BuilderNotifier {
	info(message: string): void;
	success(message: string): void;
	warning(message: string): void;
	error(message: string): void;
}

/** Undo-history hook: snapshots before an edit, cleared on canonical replacement. */
export interface BuilderHistory {
	/** Back-to-back pushes with the same `coalesceKey` keep only the first snapshot. */
	push(schema: UISchema, coalesceKey?: string): void;
	clearHistory(): void;
}

/**
 * Everything the handlers reach for beyond the state itself. `clone` is injected because
 * production needs `$state.snapshot` (a rune) before structuredClone, while tests pass a
 * plain structuredClone — the core stays runes-free either way.
 */
export interface BuilderDeps {
	sessionId: string;
	source: SchemaSource;
	history: BuilderHistory;
	notify: BuilderNotifier;
	clone: (schema: UISchema) => UISchema;
}

export function createInitialBuilderState(): BuilderState {
	return {
		availableInputs: [],
		availableOutputs: [],
		canonical: null,
		canonicalHash: null,
		draft: null,
		isDirty: false,
		divergedSinceFork: false,
		editRevision: 0,
		documentId: null,
		loading: true,
		error: '',
		syncNeeded: false,
		activeTabId: null,
		syncDialogOpen: false,
		syncDiff: null,
		syncLoading: false,
		outputValues: {},
		documentUnits: null,
		canvasSelection: [],
		spotlight: null
	};
}

/** Patch dropdown layout item configs in the schema when options change at runtime. */
function patchDropdownOptions(
	schema: UISchema | null,
	paramId: string,
	options: { [k: string]: string | undefined }
): void {
	if (!schema) return;
	for (const item of getAllLayoutItems(schema)) {
		if (item.type !== 'input' || item.widgetType !== 'dropdown' || item.paramId !== paramId)
			continue;
		item.config = { ...item.config, options };
	}
}

/**
 * Replace `canonical` with a freshly-received schema. If `draft` is clean, re-clone it from
 * the new canonical so live changes show through. If `draft` is dirty, leave it alone — the
 * user's edits win until they save (and may be rejected) or discard. A toast warns about
 * the divergence.
 */
export function replaceCanonical(
	state: BuilderState,
	deps: BuilderDeps,
	schema: UISchema,
	hash: string | null,
	reason?: string
): void {
	state.canonical = schema;
	state.canonicalHash = hash;
	state.documentId = (schema?.documentId as string | undefined) ?? state.documentId;

	if (state.isDirty) {
		state.divergedSinceFork = true;
		deps.notify.warning(reason ?? 'Grasshopper changed while you were editing.');
		return;
	}

	state.draft = deps.clone(schema);
	state.divergedSinceFork = false;
	deps.history.clearHistory();
}

export function markDirty(state: BuilderState): void {
	state.isDirty = true;
	state.editRevision++;
}

/**
 * Apply an inline edit (a label, a toggle) to the draft with an undo step, and mark it dirty.
 * Pass the field as `coalesceKey` so typing into it makes one undo step, not one per keystroke.
 */
export function editDraft(
	state: BuilderState,
	deps: BuilderDeps,
	apply: () => void,
	coalesceKey?: string
): void {
	if (!state.draft) return;
	deps.history.push(deps.clone(state.draft), coalesceKey);
	apply();
	markDirty(state);
}

/** Reset the draft to a fresh clone of canonical. Clears dirty. */
export function discardDraft(state: BuilderState, deps: BuilderDeps): void {
	if (!state.canonical) return;
	state.draft = deps.clone(state.canonical);
	state.isDirty = false;
	state.divergedSinceFork = false;
	deps.history.clearHistory();
}

export function handleOutputs(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsOutputsMessage
): void {
	if (message.sessionId !== deps.sessionId) return;
	if (message.outputs) Object.assign(state.outputValues, message.outputs);
	if (message.modelUnits) state.documentUnits = message.modelUnits;
}

export function handleInitialData(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsInitialDataMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	if (message.outputs) Object.assign(state.outputValues, message.outputs);

	const result = processInitialDataSchema(message);

	state.availableInputs = result.availableInputs;
	state.availableOutputs = result.availableOutputs;

	// Canonical comes from the server, period. Drafts live only in memory for the lifetime
	// of this tab — see useSchemaHistory for why LS persistence was removed.
	const schema = result.schema;
	if (schema) {
		state.canonical = schema;
		state.canonicalHash = (message.schemaHash as string | undefined) ?? null;
		state.documentId = (schema.documentId as string | undefined) ?? null;

		if (!state.draft || !state.isDirty) {
			state.draft = deps.clone(schema);
			state.divergedSinceFork = false;
			deps.history.clearHistory();
		}
	}

	if (state.availableInputs.length === 0 && state.availableOutputs.length === 0) {
		state.error =
			'No parameters or outputs found. Please ensure the UI Builder component is active in Grasshopper and click Refresh.';
	}

	if (state.draft?.layout?.type === 'tabbed' && state.draft.layout.tabs.length > 0) {
		state.activeTabId = state.draft.layout.tabs[0].id;
	}

	state.loading = false;
}

export function handleMetadataUpdated(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsMetadataUpdatedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	const changedParams = message.changedParams ?? [];
	if (changedParams.length === 0) return;

	// Patch canonical (the server-side mirror) so the next clean re-clone or save-base-hash
	// reflects the metadata. Also patch the draft live — even when dirty — so a Grasshopper-
	// side rename doesn't strand the user with a stale label or block them behind a conflict.
	const canonicalResult = state.canonical
		? updateParameterMetadata(state.canonical, changedParams)
		: { updated: 0, names: [] };

	if (state.draft) updateParameterMetadata(state.draft, changedParams);

	// Track names that weren't already captured by the schema helper so we don't double-toast.
	const additionalNames: string[] = [];

	changedParams.forEach((updated) => {
		const inSchema =
			(state.canonical?.inputs.some((inp) => inp.id === updated.id) ?? false) ||
			(state.canonical?.outputs.some((out) => out.id === updated.id) ?? false);

		const availIndex = state.availableInputs.findIndex((p) => p.id === updated.id);
		if (availIndex !== -1) {
			if (updated.nickname !== undefined)
				state.availableInputs[availIndex].nickname = updated.nickname;
			if (updated.description !== undefined)
				state.availableInputs[availIndex].description = updated.description;
			if (updated.minimum !== undefined)
				state.availableInputs[availIndex].minimum = updated.minimum;
			if (updated.maximum !== undefined)
				state.availableInputs[availIndex].maximum = updated.maximum;
			if (updated.stepSize !== undefined)
				state.availableInputs[availIndex].stepSize = updated.stepSize;
			if (updated.options !== undefined) {
				state.availableInputs[availIndex].options = updated.options;
				patchDropdownOptions(state.canonical, updated.id, updated.options);
				patchDropdownOptions(state.draft, updated.id, updated.options);
			}
			if (!inSchema && updated.nickname !== undefined) additionalNames.push(updated.nickname);
		}

		const availOutputIndex = state.availableOutputs.findIndex((o) => o.id === updated.id);
		if (availOutputIndex !== -1) {
			if (updated.nickname !== undefined)
				state.availableOutputs[availOutputIndex].nickname = updated.nickname;
			if (updated.description !== undefined)
				state.availableOutputs[availOutputIndex].description = updated.description;
			if (!inSchema && updated.nickname !== undefined) additionalNames.push(updated.nickname);
		}
	});

	// Patching canonical changes its content — its hash is now stale until the server
	// re-broadcasts. Clear the hash so a save attempt before the next schemaUpdated is rejected
	// (SchemaSaveGuard treats a missing base hash as unjudgeable) rather than racing.
	if (canonicalResult.updated > 0) {
		state.canonicalHash = null;
	}

	// Use canonical's name list only — draft is a sibling clone patched for live render, so
	// its `names` would duplicate canonical's.
	const updatedNames = [...canonicalResult.names, ...additionalNames];
	if (updatedNames.length > 0) {
		deps.notify.info(
			`Parameter${updatedNames.length > 1 ? 's' : ''} renamed in Grasshopper: ${updatedNames.join(', ')}`
		);
	}
}

export function handleSchemaUpdated(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsSchemaUpdatedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	// Detect new IDs *before* replacing canonical so we know whether to refetch
	// availableInputs/Outputs. The plugin auto-merges newly-discovered params into
	// schema.inputs/outputs and broadcasts schemaUpdated (no separate parametersAdded), so
	// the sidebar would otherwise miss them.
	const hasNewParams = hasUndiscoveredParams(state, message.schema);

	// schemaUpdated is the canonical broadcast — replace wholesale.
	if (message.schema) {
		replaceCanonical(state, deps, message.schema, message.schemaHash ?? null);
	}

	const removedIds = message.removedIds || [];
	if (removedIds.length > 0) {
		state.availableInputs = state.availableInputs.filter((p) => !removedIds.includes(p.id));
		state.availableOutputs = state.availableOutputs.filter((o) => !removedIds.includes(o.id));

		deps.notify.info(
			`${removedIds.length} item${removedIds.length > 1 ? 's' : ''} removed from Grasshopper`
		);
	}

	// If active tab no longer exists on the new draft, switch to first available.
	if (state.draft?.layout?.type === 'tabbed') {
		if (state.activeTabId && !state.draft.layout.tabs.find((t) => t.id === state.activeTabId)) {
			state.activeTabId = state.draft.layout.tabs.length > 0 ? state.draft.layout.tabs[0].id : null;
		}
	}

	// Newly-added params from the canvas: the schema arrived with IDs we have no
	// availableInputs/Outputs entry for. Refetch so the sidebar shows them.
	if (hasNewParams) {
		deps.source.requestInitialData(deps.sessionId);
	}
}

function hasUndiscoveredParams(state: BuilderState, schema: UISchema | null | undefined): boolean {
	const knownInputIds = new Set(state.availableInputs.map((p) => p.id));
	const knownOutputIds = new Set(state.availableOutputs.map((o) => o.id));
	return (
		(schema?.inputs ?? []).some((i) => !knownInputIds.has(i.id)) ||
		(schema?.outputs ?? []).some((o) => !knownOutputIds.has(o.id))
	);
}

function spotlightParams(state: BuilderState, paramIds: string[]): void {
	if (!state.draft) return;
	const draft = state.draft;
	const itemIds = paramIds.flatMap((id) => {
		const found = locateParam(draft, id);
		return found ? [found.item.id] : [];
	});
	if (itemIds.length === 0) return;
	state.spotlight = { itemIds, seq: (state.spotlight?.seq ?? 0) + 1 };
}

function showTabOf(state: BuilderState, paramId: string): void {
	if (state.draft?.layout?.type !== 'tabbed') return;
	const tabId = locateParam(state.draft, paramId)?.tabId;
	if (tabId) state.activeTabId = tabId;
}

/**
 * The plugin placed params from the canvas and already holds the result as its canonical. A dirty
 * draft that is still "canonical + my edits" replays the same placement and rebases onto the new
 * hash, so the author keeps their edits and their next save is accepted.
 */
export function handleLayoutPlaced(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsLayoutPlacedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	const hasNewParams = hasUndiscoveredParams(state, message.schema);

	if (state.isDirty && !state.divergedSinceFork && state.draft) {
		const draft = state.draft;
		deps.history.push(deps.clone(draft));
		for (const id of message.removedIds) removeParamFromLayout(draft, id);
		applyPlacements(draft, message.placements, {
			availableInputs: state.availableInputs,
			availableOutputs: state.availableOutputs,
			fallback: message.schema
		});
		markDirty(state);
		state.canonical = message.schema;
		state.canonicalHash = message.schemaHash;
		state.documentId = (message.schema?.documentId as string | undefined) ?? state.documentId;
	} else {
		replaceCanonical(state, deps, message.schema, message.schemaHash);
	}

	deps.notify.success(message.summary);

	const placedIds = message.placements.map((p) => p.paramId);
	if (placedIds.length > 0) {
		showTabOf(state, placedIds[0]);
		spotlightParams(state, placedIds);
	}

	if (hasNewParams) deps.source.requestInitialData(deps.sessionId);
}

export function handleCanvasSelection(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsCanvasSelectionMessage
): void {
	if (message.sessionId !== deps.sessionId) return;
	state.canvasSelection = message.ids;
}

export function handleRevealItem(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsRevealItemMessage
): void {
	if (message.sessionId !== deps.sessionId) return;
	if (!state.draft || !locateParam(state.draft, message.paramId)) {
		deps.notify.info('That parameter is not in the form yet.');
		return;
	}
	showTabOf(state, message.paramId);
	spotlightParams(state, [message.paramId]);
}

/**
 * Places the given params at the end of a group as one undo step, moving any placed elsewhere.
 * Params the editor knows nothing about yet are skipped. Returns how many landed in the group.
 */
export function placeParamsInGroup(
	state: BuilderState,
	deps: BuilderDeps,
	groupId: string,
	paramIds: string[]
): number {
	const draft = state.draft;
	if (!draft) return 0;
	const found = getAllGroupsWithTab(draft).find(({ group }) => group.id === groupId);
	if (!found) return 0;

	const isInput = (id: string) =>
		state.availableInputs.some((p) => p.id === id) || draft.inputs.some((p) => p.id === id);
	const isOutput = (id: string) =>
		state.availableOutputs.some((o) => o.id === id) || draft.outputs.some((o) => o.id === id);
	const toPlace = paramIds.filter(
		(id) =>
			!found.group.items.some((i) => i.type !== 'linebreak' && i.paramId === id) &&
			(isInput(id) || isOutput(id))
	);
	if (toPlace.length === 0) return 0;

	let placed: string[] = [];
	editDraft(state, deps, () => {
		placed = applyPlacements(
			draft,
			toPlace.map((paramId) => ({
				paramId,
				itemType: isInput(paramId) ? 'input' : 'output',
				tabId: found.tabId,
				groupId,
				groupLabel: found.group.label
			})),
			{ availableInputs: state.availableInputs, availableOutputs: state.availableOutputs }
		);
	});
	spotlightParams(state, placed);
	return placed.length;
}

function getAllGroupsWithTab(schema: UISchema): { tabId: string | null; group: GroupConfig }[] {
	if (schema.layout?.type === 'tabbed')
		return schema.layout.tabs.flatMap((t) => t.groups.map((group) => ({ tabId: t.id, group })));
	if (schema.layout?.type === 'flat')
		return schema.layout.groups.map((group) => ({ tabId: null, group }));
	return [];
}

export function handleSchemaSaveRejected(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsSchemaSaveRejectedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	// Server says our base hash is stale. Replace canonical with the server's current schema
	// so the next save attempt uses the fresh hash. The user keeps their dirty draft; the
	// toast tells them what happened.
	state.canonical = message.schema;
	state.canonicalHash = message.schemaHash ?? null;
	state.divergedSinceFork = true;

	deps.notify.error(message.reason ?? 'Grasshopper changed since you started editing.');
}

export function handleParametersAdded(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsParametersAddedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	const availableParams = message.availableParams;
	let updated = false;

	if (availableParams?.inputs && Array.isArray(availableParams.inputs)) {
		state.availableInputs = availableParams.inputs;
		updated = true;
	}

	if (availableParams?.outputs && Array.isArray(availableParams.outputs)) {
		state.availableOutputs = availableParams.outputs;
		updated = true;
	}

	if (updated) {
		state.syncNeeded = true;
		deps.notify.info('New parameters on the canvas. Click Sync Parameters to add them.');
	} else {
		deps.source.requestInitialData(deps.sessionId);
		deps.notify.info('New parameters on the canvas. Refreshing...');
	}
}

export function syncParameters(state: BuilderState, deps: BuilderDeps): void {
	state.syncNeeded = false;
	deps.source.requestInitialData(deps.sessionId);
	deps.notify.info('Syncing parameters...');
}

export function handleSyncPreview(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsSyncPreviewMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	// C# sends fromGH/toGH as camelCase (anonymous object properties). Each SyncChange has
	// PascalCase properties (serialized from C# class).
	state.syncDiff = {
		fromGH: message.fromGH || [],
		toGH: message.toGH || []
	};
	state.syncLoading = false;
}

export function handleSyncApplied(
	state: BuilderState,
	deps: BuilderDeps,
	message: WsSyncAppliedMessage
): void {
	if (message.sessionId !== deps.sessionId) return;

	state.syncLoading = false;
	if (message.success) {
		deps.notify.success(message.message || 'Sync completed successfully');
		state.syncDialogOpen = false;
		state.syncDiff = null;
		deps.source.requestInitialData(deps.sessionId);
	} else {
		deps.notify.error(message.message || 'Sync failed');
	}
}

export function requestSyncPreview(state: BuilderState, deps: BuilderDeps): void {
	if (!state.draft) return;
	state.syncDiff = null;
	state.syncLoading = true;
	state.syncDialogOpen = true;
	deps.source.requestSyncPreview(deps.sessionId, deps.clone(state.draft));
}

export function applySyncChanges(
	state: BuilderState,
	deps: BuilderDeps,
	selectedChanges: SyncChange[]
): void {
	state.syncLoading = true;
	deps.source.applySyncChanges(deps.sessionId, selectedChanges);
}

/**
 * Persist the draft through the source and apply the post-save lifecycle transition.
 * Returns the SaveResult so the route can act on it. On success, clears dirty (unless the draft
 * changed mid-save) so the next schemaUpdated broadcast re-clones the draft cleanly; on failure
 * the dirty draft is kept.
 */
export async function saveDraft(state: BuilderState, deps: BuilderDeps): Promise<boolean> {
	if (!state.draft) {
		deps.notify.error('Schema not initialized');
		return false;
	}
	if (!deps.sessionId) {
		deps.notify.error('Session not initialized');
		return false;
	}
	if (!deps.source.connected) {
		deps.notify.error('Not connected to Grasshopper');
		return false;
	}

	const savedRevision = state.editRevision;
	const toSave = deps.clone(state.draft);
	// Every byte of an orphaned icon is carried in the .gh and its backups.
	pruneUnusedMedia(toSave);
	const result = await deps.source.save(deps.sessionId, toSave, state.canonicalHash);

	if (result.ok) {
		// The schemaUpdated broadcast that precedes the ack carries the just-saved state.
		// Clearing isDirty lets replaceCanonical re-clone the draft cleanly on that broadcast.
		// Edits made while the save was in flight weren't sent, so they keep the draft dirty.
		if (state.editRevision === savedRevision) state.isDirty = false;
		// Grasshopper now holds what was sent, so any divergence before the save is gone.
		state.divergedSinceFork = false;
		deps.notify.success('Schema saved successfully');
		return true;
	}

	deps.notify.error(`Failed to save schema: ${result.reason}`);
	return false;
}
