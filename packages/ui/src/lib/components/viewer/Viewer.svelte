<script lang="ts">
	import { APP_DEFAULTS } from '../../constants';
	import { onMount, untrack } from 'svelte';
	import {
		createSolveDisplay,
		initThree,
		DEFAULT_LOOK,
		LOOKS,
		type Look,
		type ThreeInitializerOptions,
		type CameraController,
		type CameraProjection,
		type CameraView,
		type MeasureTool,
		type ViewPreset,
		type Grid,
		type SolveDisplay,
		type ThreeViewer
	} from '@selvajs/visualization/render';
	import { SvelteSet } from 'svelte/reactivity';
	import { Box3 } from 'three';
	import type * as THREE from 'three';
	import { createSceneOutliner, type SceneOutliner } from '@selvajs/visualization/scene';
	import { clearGeometryCache } from '@selvajs/visualization/parse';
	import { withViewerDefaults } from './viewer-config';
	import SceneManager from './SceneManager.svelte';
	import ViewerDock from './ViewerDock.svelte';
	import MeshMetadataPanel from './MeshMetadataPanel.svelte';
	import * as Resizable from '#lib/components/primitives/resizable/index.js';
	import type { Locale } from '#lib/i18n/messages.js';
	import { layerLocaleContext } from '#lib/i18n/localeContext.svelte.js';
	import { saveBlob } from '#lib/utils/host-files.js';

	export interface ViewerConfig {
		showScreenshotButton?: boolean;
		showFullscreenButton?: boolean;
		showSceneManager?: boolean;
		showToolsMenu?: boolean;
		showGridToggle?: boolean;
		showDisplayMenu?: boolean;
		enableMeshClick?: boolean;
		backgroundColor?: string;
		/** The look to open in. Default `technical`. */
		look?: Look;
		/** Initial state of the edge overlay and its display-menu checkmark. Default false. */
		showEdges?: boolean;
		/** The view the first solve opens in. Default: the iso view, framed to the model. */
		camera?: CameraView;
	}

	interface Props {
		meshes: any[];
		isFullscreen?: boolean;
		/** @deprecated Ignored: the panel's solve status shows a running solve. */
		isSolving?: boolean;
		/** @deprecated Ignored, like `isSolving`. */
		isSlow?: boolean;
		isBlurred?: boolean;
		drawerOpen?: boolean;
		viewerConfig?: ViewerConfig;
		/** Shown as a watermark in the bottom-right corner. */
		logoUrl?: string;
		/**
		 * Hands the live three.js viewer to the host once the canvas is up, for apps drawing their
		 * own content. Return a cleanup function to tear down what you added; it runs before the
		 * viewer disposes. Anything added outside a solve needs `viewer.invalidate()` to repaint —
		 * the render loop is on-demand.
		 */
		onViewerReady?: (viewer: ThreeViewer) => void | (() => void);
		/**
		 * UI language for the viewer's own chrome. Omitted, the viewer reads the nearest locale
		 * context. Does not translate Grasshopper-sourced names/metadata.
		 */
		lang?: Locale;
	}

	let {
		meshes,
		isFullscreen = $bindable(false),
		isBlurred = false,
		drawerOpen = false,
		viewerConfig = {},
		logoUrl,
		onViewerReady,
		lang
	}: Props = $props();

	const config = $derived(withViewerDefaults(viewerConfig));

	// A getter, not a value: it is re-read reactively, so changing `lang` updates the chrome live.
	const locale = layerLocaleContext(() => lang);
	const t = $derived(locale.messages);

	let canvas: HTMLCanvasElement;
	let scene: THREE.Scene | null = $state(null);
	let cameraController: CameraController | null = null;
	let measureTool: MeasureTool | null = null;
	let grid: Grid | null = null;
	let display: SolveDisplay | null = null;
	let invalidate: (() => void) | null = null;
	let captureImage: ThreeViewer['captureImage'] | null = null;
	let syncEmissiveLights: (() => void) | null = null;
	let fitToView: (() => void) | null = null;
	let clearSelection: (() => void) | null = null;
	let selectEntries: ThreeViewer['selectEntries'] | null = null;
	let setHover: ThreeViewer['setHover'] | null = null;
	let viewerInitialized = false;
	let sceneVersion = $state(0);
	let hideButton = $state(false);
	let sceneManagerOpen = $state(false);

	// The outliner lives here, not in <SceneManager>: that component mounts only while its panel is
	// open, and hidden objects must stay hidden — and be re-hidden after each solve — while it is closed.
	const hiddenObjects = new SvelteSet<string>();
	const selectedObjects = new SvelteSet<string>();
	const collapsedLayers = new SvelteSet<string>();
	let outliner: SceneOutliner | null = $state(null);
	let projection: CameraProjection = $state('perspective');
	let measureActive = $state(false);
	let gridVisible = $state(false);
	// A saved schema can name a look this build doesn't have, and an unknown look throws on mount.
	const openingLook = untrack(() => {
		const { look } = config;
		return LOOKS.includes(look) ? look : DEFAULT_LOOK;
	});
	const configuredEdges = untrack(() => config.showEdges);
	let renderStyle: Look = $state(openingLook);
	// A copy for the markup; `display` decides.
	let edgesVisible = $state(configuredEdges);
	let selectedMeshMetadata: Record<string, any> | null = $state(null);
	let selectedMeshName: string | null = $state(null);

	// Derived from LOOKS so a look added in @selvajs/visualization shows up here with no edit,
	// under its capitalised name until it gets a message.
	const lookLabels = $derived<Partial<Record<Look, string>>>({
		technical: t.lookTechnical,
		studio: t.lookStudio,
		showcase: t.lookShowcase,
		arctic: t.lookArctic,
		xray: t.lookXray,
		lineart: t.lookLineart,
		wireframe: t.lookWireframe,
		night: t.lookNight
	});
	// Night has its own toggle, so it stays out of the radio list.
	const styleOptions = $derived<{ look: Look; label: string }[]>(
		LOOKS.filter((look) => look !== 'night').map((look) => ({
			look,
			label: lookLabels[look] ?? look.charAt(0).toUpperCase() + look.slice(1)
		}))
	);
	const nightOn = $derived(renderStyle === 'night');

	// What the night toggle returns to.
	let dayLook: Look = $state(openingLook === 'night' ? DEFAULT_LOOK : openingLook);

	const VIEW_PRESETS: { preset: ViewPreset; label: () => string }[] = [
		{ preset: 'top', label: () => t.viewTop },
		{ preset: 'front', label: () => t.viewFront },
		{ preset: 'right', label: () => t.viewRight },
		{ preset: 'back', label: () => t.viewBack },
		{ preset: 'left', label: () => t.viewLeft },
		{ preset: 'bottom', label: () => t.viewBottom },
		{ preset: 'iso', label: () => t.viewIso }
	];

	// Hide button instantly when expanding, show after animation when collapsing
	$effect(() => {
		if (drawerOpen) {
			hideButton = true;
		} else {
			const timer = setTimeout(() => {
				hideButton = false;
			}, APP_DEFAULTS.TIMEOUTS.DRAWER_ANIMATION_MS);
			return () => clearTimeout(timer);
		}
	});

	onMount(() => {
		if (!canvas) return;

		// Only what differs from the library defaults. Sunlight, shadows and AO are left ON (the
		// library default) and their strength comes from the look — with IBL alone every face of a
		// box lights nearly equally and the model reads as a flat white silhouette.
		const opts: ThreeInitializerOptions = {
			look: renderStyle,
			environment: { backgroundColor: config.backgroundColor },
			grid: { enabled: config.showToolsMenu && config.showGridToggle },
			measure: { enabled: config.showToolsMenu },
			events: {
				// Fires before onMeshMetadataClicked, so picking an object without metadata closes the
				// previous object's panel instead of leaving it describing the wrong thing.
				onObjectSelected: dropPanelSelection,
				onBackgroundClicked: dropPanelSelection,
				onMeshMetadataClicked: config.enableMeshClick
					? (metadata: Record<string, unknown>) => {
							if (hasUsefulMetadata(metadata)) {
								selectedMeshMetadata = metadata;
								selectedMeshName = String(metadata?.name ?? '') || t.objectFallbackName;
							}
						}
					: undefined
			}
		};

		const init = initThree(canvas, opts);
		scene = init.scene;
		outliner = createSceneOutliner(init.scene, {
			sets: { hidden: hiddenObjects, selected: selectedObjects, collapsed: collapsedLayers }
		});
		display = createSolveDisplay(init, { look: openingLook, edges: configuredEdges });
		edgesVisible = display.edgesVisible;
		cameraController = init.cameraController;
		measureTool = init.measureTool;
		grid = init.grid;
		grid?.setVisible(gridVisible);
		invalidate = init.invalidate;
		captureImage = init.captureImage;
		syncEmissiveLights = init.syncEmissiveLights;
		fitToView = init.fitToView;
		clearSelection = init.clearSelection;
		selectEntries = init.selectEntries;
		setHover = init.setHover;
		projection = init.cameraController.getProjection();

		// Untracked so the host reading `meshes` or config inside its setup can't re-run onMount's teardown.
		const hostCleanup = untrack(() => onViewerReady?.(init));

		return () => {
			// Before dispose, so the host can still remove its own objects from a live scene.
			hostCleanup?.();
			// Also frees the GL context: a second forceContextLoss() here hits an already-lost one.
			init.dispose();
			// Parsed geometry outlives the viewer otherwise: the cache is page-wide.
			clearGeometryCache();
		};
	});

	function toggleProjection() {
		if (!cameraController) return;
		projection = cameraController.toggleProjection();
	}

	function setView(preset: ViewPreset) {
		cameraController?.setView(preset);
	}

	function toggleMeasure() {
		if (!measureTool) return;
		measureActive = !measureActive;
		measureTool.setEnabled(measureActive);
	}

	function toggleGrid() {
		if (!grid) return;
		gridVisible = !gridVisible;
		grid.setVisible(gridVisible);
		invalidate?.();
	}

	function setRenderStyle(look: Look) {
		if (!display || look === renderStyle) return;
		display.setLook(look);
		renderStyle = look;
		if (look !== 'night') dayLook = look;
		edgesVisible = display.edgesVisible;
	}

	function toggleNight() {
		setRenderStyle(nightOn ? dayLook : 'night');
	}

	function toggleEdges() {
		if (!display) return;
		display.setEdgesVisible(!display.edgesVisible);
		edgesVisible = display.edgesVisible;
	}

	$effect(() => {
		if (scene && display) {
			// Copied out here, so a host that changes its own array in place still redraws.
			const objects = [...meshes];
			untrack(() => {
				display?.show(objects, {
					keepCamera: viewerInitialized,
					// The rebuild un-hid everything; the outliner keys hidden state on Grasshopper
					// identity, not on the instances just discarded, so it can re-hide it.
					restoreVisibility: () => outliner?.applyTo()
				});
				sceneVersion++;
			});

			if (!viewerInitialized && meshes.length > 0) {
				viewerInitialized = true;
				const saved = untrack(() => config.camera);
				if (saved) cameraController?.setCameraView(saved);
				// The same fit again through the controller, which redoes it when the canvas changes
				// shape before anyone moves the camera (a dialog still opening).
				else cameraController?.frameBounds(boundsOf(meshes), false);
			}
		}
	});

	function boundsOf(objects: THREE.Object3D[]): THREE.Box3 {
		const box = new Box3();
		for (const object of objects) box.expandByObject(object);
		return box;
	}

	function closeMetadata() {
		selectedMeshMetadata = null;
		selectedMeshName = null;
	}

	// A click on the canvas replaces whatever the panel selected: one selection at a time.
	function dropPanelSelection() {
		closeMetadata();
		selectedObjects.clear();
	}

	// Mirrors the panel's selection into the viewport. The size check skips walking the entries for
	// the common empty case, which also keeps `has()` from subscribing to every key.
	$effect(() => {
		if (selectedObjects.size === 0) {
			selectEntries?.([]);
			return;
		}
		const chosen = outliner?.entries().filter((entry) => selectedObjects.has(entry.key)) ?? [];
		closeMetadata();
		selectEntries?.(chosen.flatMap((entry) => entry.parts));
	});

	function dismissMetadata() {
		closeMetadata();
		clearSelection?.();
		invalidate?.();
	}

	// The panel describes an object from the previous solve once new meshes arrive.
	$effect(() => {
		void meshes;
		untrack(closeMetadata);
	});

	// Dialogs portal to <body>, so one opened over the fullscreen viewer needs lifting above it.
	$effect(() => {
		document.body.toggleAttribute('data-viewer-fullscreen', isFullscreen);
		return () => document.body.removeAttribute('data-viewer-fullscreen');
	});

	function toggleFullscreen() {
		isFullscreen = !isFullscreen;
	}

	// Single letters; F (fit) is handled by the canvas itself. Held back while typing, e.g. in the
	// scene manager's search box.
	const SHORTCUTS: Record<string, () => void> = {
		o: toggleProjection,
		m: toggleMeasure,
		g: toggleGrid,
		n: toggleNight,
		e: toggleEdges,
		s: () => (sceneManagerOpen = !sceneManagerOpen)
	};

	function handleShortcut(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
		const target = event.target as HTMLElement;
		if (target.closest('input, textarea, select, [contenteditable]')) return;
		const action = SHORTCUTS[event.key.toLowerCase()];
		if (!action) return;
		event.preventDefault();
		action();
	}

	function hasUsefulMetadata(metadata: Record<string, any>): boolean {
		if (!metadata) return false;

		if (metadata.metadata && typeof metadata.metadata === 'object') {
			const nestedMetadata = metadata.metadata;
			return Object.keys(nestedMetadata).length > 0;
		}

		const EXCLUDED_KEYS = new Set([
			'name',
			'layer',
			'id',
			'vertexCount',
			'faceCount',
			'vertexOffset',
			'faceOffset'
		]);
		const usefulEntries = Object.entries(metadata).filter(([key]) => !EXCLUDED_KEYS.has(key));
		return usefulEntries.length > 0;
	}

	async function downloadScreenshot() {
		const blob = await captureImage?.();
		if (!blob) return;

		const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
		await saveBlob(blob, `viewer-${timestamp}.png`);
	}
</script>

<!-- Key events bubble up from the focused canvas or any control inside; the div itself is not interactive. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="min-h-64 sm:min-h-96 lg:min-h-125 relative h-full flex-1 border {isFullscreen
		? 'fullscreen-viewer'
		: 'overflow-hidden rounded-lg'}"
	onkeydown={handleShortcut}
>
	<Resizable.PaneGroup direction="horizontal" class="h-full w-full">
		<!-- `defaultSize` must sum to 100 across the live panes. Panes register a frame before the
		     group recomputes its layout, so a sum of 115 renders one frame at the raw flex-grow ratio
		     and is then renormalized — and if the recompute short-circuits on an equal layout, the
		     scene pane keeps a sliver of its intended width. Hence 85 + 15, and the explicit id/order
		     so a conditionally-rendered pane keeps its slot. -->
		<Resizable.Pane id="viewport" order={1} defaultSize={sceneManagerOpen ? 85 : 100} minSize={40}>
			<div class="relative h-full w-full touch-none">
				<!-- Mesh count of the geometry currently in the scene. The canvas itself is opaque to
				     the DOM, so this is the only observable proof a solve's geometry decoded and
				     rendered; e2e asserts on it. -->
				<canvas
					class="viewer-canvas block h-full w-full outline-none select-none"
					data-testid="viewer-canvas"
					data-mesh-count={meshes.length}
					bind:this={canvas}
				></canvas>

				<div
					class="inset-0 blur-overlay absolute z-20 {isBlurred
						? 'blur-overlay-active'
						: 'blur-overlay-inactive'}"
				></div>

				{#if logoUrl}
					<!-- pointer-events:none so it never intercepts canvas drags. -->
					<div
						class="right-4 bottom-4 pointer-events-none absolute z-20 {hideButton
							? 'opacity-0'
							: ''}"
					>
						<img
							src={logoUrl}
							alt=""
							class="h-10 max-w-40 drop-shadow-sm sm:h-14 sm:max-w-56 w-auto object-contain opacity-80"
						/>
					</div>
				{/if}

				{#if selectedMeshMetadata}
					<MeshMetadataPanel
						metadata={selectedMeshMetadata}
						meshName={selectedMeshName}
						onClose={dismissMetadata}
						class="top-3 right-3 left-3 sm:right-auto sm:max-h-2/3 sm:w-72 absolute z-30 max-h-1/2"
					/>
				{/if}

				{#if config.showToolsMenu}
					<ViewerDock
						{t}
						hidden={hideButton}
						showDisplay={config.showDisplayMenu}
						showGrid={config.showGridToggle}
						showSceneManager={config.showSceneManager}
						showScreenshot={config.showScreenshotButton}
						showFullscreen={config.showFullscreenButton}
						{styleOptions}
						viewPresets={VIEW_PRESETS.map(({ preset, label }) => ({ preset, label: label() }))}
						{renderStyle}
						{nightOn}
						{edgesVisible}
						{measureActive}
						{gridVisible}
						{sceneManagerOpen}
						{projection}
						{isFullscreen}
						onSetLook={setRenderStyle}
						onToggleNight={toggleNight}
						onToggleEdges={toggleEdges}
						onToggleMeasure={toggleMeasure}
						onToggleGrid={toggleGrid}
						onToggleSceneManager={() => (sceneManagerOpen = !sceneManagerOpen)}
						onToggleProjection={toggleProjection}
						onSetView={setView}
						onFit={() => fitToView?.()}
						onScreenshot={downloadScreenshot}
						onToggleFullscreen={toggleFullscreen}
					/>
				{/if}
			</div>
		</Resizable.Pane>

		{#if sceneManagerOpen && scene && outliner}
			<Resizable.Handle withHandle />
			<Resizable.Pane id="scene-manager" order={2} defaultSize={15} minSize={8} maxSize={30}>
				<SceneManager
					{outliner}
					{sceneVersion}
					onVisibilityChange={() => syncEmissiveLights?.()}
					onHover={(entry) => setHover?.(entry?.parts ?? null)}
				/>
			</Resizable.Pane>
		{/if}
	</Resizable.PaneGroup>
</div>

<style>
	:global([data-viewer-fullscreen] [data-slot='dialog-content']),
	:global([data-viewer-fullscreen] [data-slot='dialog-overlay']) {
		z-index: 10001;
	}

	.fullscreen-viewer {
		position: fixed;
		inset: 0;
		z-index: 10000;
		border-radius: 0 !important;
	}

	/* A long press on touch otherwise selects the canvas as an image and opens the save/copy callout. */
	.viewer-canvas {
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
	}

	.blur-overlay {
		pointer-events: none;
	}

	.blur-overlay-active {
		animation: blur-in 0.35s cubic-bezier(0.32, 0.72, 0, 1) forwards;
	}

	.blur-overlay-inactive {
		animation: blur-out 0.35s cubic-bezier(0.32, 0.72, 0, 1) forwards;
	}

	@keyframes blur-in {
		from {
			backdrop-filter: blur(0px);
		}
		to {
			backdrop-filter: blur(5px);
		}
	}

	@keyframes blur-out {
		from {
			backdrop-filter: blur(5px);
		}
		to {
			backdrop-filter: blur(0px);
		}
	}
</style>
