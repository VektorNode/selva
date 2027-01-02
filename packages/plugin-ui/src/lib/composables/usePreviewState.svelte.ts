// Reactive shell over preview-state-core.ts + a Solve Session (see @selvajs/ui CONTEXT.md).
// It owns the $state for schema/loading/error/sync, constructs a SchemaSource and — once the
// first schema arrives — a SolveSession driven by that source's WebSocket SolveDriver. The
// session owns values/meshes/solve-gating; this shell owns schema/notifications and routes
// push events to the pure core. All transport quirks live in the GrasshopperSource adapter.

import type { SupportedTypes } from '@selvajs/schemas';
import type { WsOutputsMessage } from '#lib/websocket/websocket.svelte.js';
import {
	createSolveSession,
	hiddenInputDefaults,
	valuelessInputIds,
	EMPTY_LIVE_SOLVE,
	type SolvePhase,
	type SolveSession,
	type SolveReporter,
	type SolveDiagnostic
} from '@selvajs/ui';
import { getWebSocketPortFromUrl } from '#lib/utils/session.js';
import { getGrasshopperSource } from '#lib/schema-source/grasshopper-source.js';
import type { SchemaSource, PreviewSolveDriver } from '#lib/schema-source/schema-source.js';
import { createNotificationManager } from '#lib/features/preview/notifications.svelte.js';
import {
	createInitialPreviewState,
	handleInitialData as coreHandleInitialData,
	handleCurrentValues as coreHandleCurrentValues,
	handleOutputUpdate as coreHandleOutputUpdate,
	handleSchemaUpdated as coreHandleSchemaUpdated,
	handleMetadataUpdated as coreHandleMetadataUpdated,
	handleParametersAdded as coreHandleParametersAdded,
	clearSyncNeeded,
	type PreviewState,
	type PreviewDeps
} from './preview-state-core';

const EMPTY_VALUES: Record<string, unknown> = {};
const EMPTY_MESHES: unknown[] = [];
// Shared instance: a fresh [] each read would be a new identity every time, retriggering
// every $derived that reads it.
const EMPTY_MESSAGES: string[] = [];
const EMPTY_DIAGNOSTICS: SolveDiagnostic[] = [];
const NO_INPUTS: ReadonlySet<string> = new Set();

/**
 * @param source Defaults to the Grasshopper WebSocket source bound to the URL's wsPort.
 *   Tests inject a FakeSource to exercise the state machine without a live socket.
 */
export function usePreviewState(getSessionId: () => string, source?: SchemaSource) {
	const schemaSource = source ?? getGrasshopperSource(getWebSocketPortFromUrl());
	const state = $state<PreviewState>(createInitialPreviewState());
	const { manager: notification, getMessage: getNotification } = createNotificationManager();

	let session: SolveSession | null = null;
	// Reactive on assignment: `isSolving` is first read before the driver exists, and a plain
	// variable would leave that read, and the solving indicator, subscribed to nothing for good.
	let driver = $state.raw<PreviewSolveDriver | null>(null);
	let initialized = false;
	let initGeneration = 0;
	let unsubscribeSession: (() => void) | null = null;

	// The Solve Session is framework-free, so its getters are inert on their own. This counter
	// is bumped on every session notification and read by the getters below — that's what makes
	// `values`/`displayMeshes` re-render. useSolveSession does the same via $effect at init, but
	// this session is built lazily on the first initialData, so the subscription is wired by
	// hand instead.
	let sessionVersion = $state(0);

	const reporter: SolveReporter = {
		report: (result) => session?.report(result),
		reportError: (message) => {
			if (session) session.reportError(message);
			else state.error = message;
		},
		reportAborted: () => session?.reportAborted()
	};

	// Built lazily on the first initialData (from inside handleInitialData's loadValues, once
	// state.schema is set) rather than at init — before that the route is `loading` and never
	// reads values/meshes, so a build-on-demand getter keeps the pure handlers total without a
	// no-op stand-in.
	function getOrBuildSession(): SolveSession {
		if (!session) {
			const schema = state.schema!; // set by the core before it touches the session
			driver = schemaSource.makeSolveDriver(
				getSessionId(),
				() => reporter,
				() => (state.schema ? valuelessInputIds(state.schema) : NO_INPUTS)
			);
			session = createSolveSession({
				schema,
				scopeKey: getSessionId(),
				driver,
				adjustValues: hiddenInputDefaults
			});
			unsubscribeSession = session.subscribe(() => {
				sessionVersion += 1;
			});
		}
		return session;
	}

	/** Build deps with the live sessionId for a handler invocation. */
	function depsFor(): PreviewDeps {
		return {
			sessionId: getSessionId(),
			get session() {
				return getOrBuildSession();
			},
			notify: notification
		};
	}

	// Bound push-event handlers (stable refs for on/off).
	const onInitialData = (m: Parameters<typeof coreHandleInitialData>[2]) => {
		coreHandleInitialData(state, depsFor(), m);
		// initialData carries the last solve's outputs/meshes so the preview paints immediately.
		// The core seeded values + built the session via loadValues; now feed those outputs
		// through the driver's parse+report path (it owns mesh-frame collection).
		if (state.schema && m.outputs && Object.keys(m.outputs).length > 0) {
			driver?.primeFromInitialData(m as WsOutputsMessage);
		}
	};
	const onCurrentValues = (m: Parameters<typeof coreHandleCurrentValues>[2]) =>
		coreHandleCurrentValues(state, depsFor(), m);
	const onOutputUpdate = (m: Parameters<typeof coreHandleOutputUpdate>[2]) =>
		coreHandleOutputUpdate(state, depsFor(), m);
	const onSchemaUpdated = (m: Parameters<typeof coreHandleSchemaUpdated>[2]) =>
		coreHandleSchemaUpdated(state, depsFor(), m);
	const onMetadataUpdated = (m: Parameters<typeof coreHandleMetadataUpdated>[2]) =>
		coreHandleMetadataUpdated(state, depsFor(), m);
	const onParametersAdded = (m: Parameters<typeof coreHandleParametersAdded>[2]) =>
		coreHandleParametersAdded(state, depsFor(), m);

	function handleValueChange(paramId: string, value: SupportedTypes, forceSolve?: boolean) {
		session?.setValue(paramId, value, forceSolve);
	}

	function handleCalculate() {
		session?.solve();
	}

	/**
	 * Preset/external values were applied to the live values map by the host; re-run the solve
	 * (auto mode) or mark pending (manual). loadValues({}) merges nothing new but applies the
	 * instanceSolve gating — same outcome as the old "send current values or set pending".
	 */
	function handleLoadValues() {
		session?.loadValues({});
	}

	function syncParameters() {
		clearSyncNeeded(state);
		schemaSource.requestInitialData(getSessionId());
		notification.show('Syncing parameters...');
	}

	async function initialize() {
		const sessionId = getSessionId();
		if (!sessionId) return;
		if (initialized) return;
		initialized = true;
		const generation = ++initGeneration;

		schemaSource.on('initialData', onInitialData);
		schemaSource.on('currentValues', onCurrentValues);
		schemaSource.on('outputUpdate', onOutputUpdate);
		schemaSource.on('schemaUpdated', onSchemaUpdated);
		schemaSource.on('metadataUpdated', onMetadataUpdated);
		schemaSource.on('parametersAdded', onParametersAdded);

		const result = await schemaSource.connect(sessionId);
		// Cleaned up (and maybe initialized again) while connecting: the newer call asks instead.
		if (generation !== initGeneration) return;
		if (!result.ok) {
			state.error = result.error;
			state.loading = false;
			return;
		}

		schemaSource.requestInitialData(sessionId);
	}

	function cleanup() {
		if (!initialized) return;
		initialized = false;
		initGeneration++;

		notification.clear();
		schemaSource.off('initialData', onInitialData);
		schemaSource.off('currentValues', onCurrentValues);
		schemaSource.off('outputUpdate', onOutputUpdate);
		schemaSource.off('schemaUpdated', onSchemaUpdated);
		schemaSource.off('metadataUpdated', onMetadataUpdated);
		schemaSource.off('parametersAdded', onParametersAdded);
		driver?.dispose();
		driver = null;
		unsubscribeSession?.();
		unsubscribeSession = null;
		session?.dispose();
		session = null;
	}

	return {
		get state() {
			return state;
		},
		// `void sessionVersion` registers the reactive dependency on the session's subscribe()
		// notifications — without it these getters read correct values but never re-render.
		/** Values map (inputs + reported outputs). Empty until the session is built. */
		get values() {
			void sessionVersion;
			return session?.values ?? EMPTY_VALUES;
		},
		/** Display meshes from the latest solve. Empty until the session is built. */
		get displayMeshes() {
			void sessionVersion;
			return session?.meshes ?? EMPTY_MESHES;
		},
		get isSolving() {
			// No sessionVersion read here: the WebSocket driver's isSolving is backed by the
			// socket store's own $state.
			return driver?.isSolving ?? false;
		},
		get hasPendingChanges() {
			void sessionVersion;
			return session?.hasPendingChanges ?? false;
		},
		/** Error-level runtime messages from the last solve. */
		get computeErrors() {
			void sessionVersion;
			return session?.computeErrors ?? EMPTY_MESSAGES;
		},
		/** Warning- and remark-level runtime messages from the last solve. */
		get computeWarnings() {
			void sessionVersion;
			return session?.computeWarnings ?? EMPTY_MESSAGES;
		},
		/** The last solve's messages with level, source and `isGate`. */
		get diagnostics() {
			void sessionVersion;
			return session?.diagnostics ?? EMPTY_DIAGNOSTICS;
		},
		/** A Message component refused the last solve: its outputs were withheld on purpose. */
		get blocked() {
			void sessionVersion;
			return session?.blocked ?? false;
		},
		/** The last solve's messages are waiting on the user; its result is held until then. */
		get awaitingAck() {
			void sessionVersion;
			return session?.awaitingAck ?? false;
		},
		/** Releases the held result. No-op when nothing is held. */
		acknowledge() {
			session?.acknowledge();
		},
		/** Drops the held result, keeping what the viewer shows. No-op when nothing is held. */
		discard() {
			session?.discard();
		},
		/** What the running solve has said so far over the live channel. */
		get live() {
			void sessionVersion;
			return session?.live ?? EMPTY_LIVE_SOLVE;
		},
		get phase(): SolvePhase {
			void sessionVersion;
			return session?.phase ?? 'idle';
		},
		/** Asks Grasshopper to abort the running solution (cooperative, next component boundary). */
		abort() {
			session?.abort();
		},
		get connected() {
			return schemaSource.connected;
		},
		get notification() {
			return getNotification();
		},
		handleValueChange,
		handleCalculate,
		handleLoadValues,
		syncParameters,
		initialize,
		cleanup
	};
}
