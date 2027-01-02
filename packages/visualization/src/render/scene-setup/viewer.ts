import type * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import type { CameraController } from '../camera-controller.js';
import type { EdgeOptions } from '../edges.js';
import type { Grid } from '../grid.js';
import type { LabelLayer } from '../label-layer.js';
import type { MeasureTool } from '../measure.js';
import type { ToolRegistry } from '../tool-registry.js';
import type { Look, MaterialAppearanceOptions } from '../types.js';
import type { ViewGizmo } from '../view-gizmo.js';
import type { SetLookOptions } from './appearance.js';

/** One thing to select: a whole object, or one member of a merged mesh. */
export interface SelectionTarget {
	object: THREE.Object3D;
	memberIndex: number | null;
}

export interface ThreeViewer {
	scene: THREE.Scene;
	camera: THREE.PerspectiveCamera;
	controls: OrbitControls;
	renderer: THREE.WebGLRenderer;
	cameraController: CameraController;
	grid: Grid | null;
	gizmo: ViewGizmo | null;
	/** Null unless `measure.enabled`. */
	measureTool: MeasureTool | null;
	/** CSS2D annotation overlay. Always present — labels render above the canvas and don't take input. */
	labelLayer: LabelLayer;
	/**
	 * Pointer tools competing for canvas clicks, ahead of object selection. Built-ins are already
	 * registered as `'measure'` and `'gizmo'`; register your own and drive it with `setActive`.
	 */
	tools: ToolRegistry;
	/**
	 * No-op unless `edges.enabled`. Extraction runs off-thread for large meshes, so overlays can
	 * attach a beat later; meshes over `edges.maxTriangles` fall back to the screen-space edge shader.
	 *
	 * `overrides` applies to this call only, leaving the viewer's configured edge options alone —
	 * a line-drawing look wants `distanceFade: false` without changing what a later toggle does.
	 *
	 * Resolves once every overlay is attached. Safe to ignore: the viewer repaints by itself.
	 */
	applyEdges: (root: THREE.Object3D, overrides?: Partial<EdgeOptions>) => Promise<void>;
	/**
	 * Prefer over `removeEdges` directly — also cancels in-flight async attaches and stands down the
	 * screen-space edge fallback if active.
	 */
	clearEdges: (root: THREE.Object3D) => void;
	/**
	 * Request a repaint from the on-demand render loop. Built-in setters and input invalidate
	 * automatically; call this after mutating the scene externally. No-op when `render.onDemand` is false.
	 */
	invalidate: () => void;
	/**
	 * PNG (or `type`) snapshot of the current view. Use this rather than reading the canvas directly —
	 * it forces a synchronous draw first, which a plain `toBlob` on a `preserveDrawingBuffer: false`
	 * context cannot do, and would hand back a blank image.
	 */
	captureImage: (type?: string, quality?: number) => Promise<Blob | null>;
	setAmbientOcclusion: (enabled: boolean) => void;
	/**
	 * Retunes lighting/material (tone mapping, fill, IBL, AO) only — never edges/grid. Overwrites
	 * any granular lighting dials set earlier with the preset's values.
	 */
	setLook: (look: Look, options?: SetLookOptions) => void;
	/**
	 * Call after showing or hiding objects, solve output included: a look that lights the scene from
	 * glowing parts reads what is drawn when it runs, so a hidden lamp would keep shining.
	 */
	syncEmissiveLights: () => void;
	/**
	 * Raising `hemisphereIntensity` is the most effective way to lift shadowed surfaces a dark HDR
	 * leaves black. Lazily creates the hemisphere light if the viewer was built without one; `0` turns
	 * it back off.
	 */
	setFillLights: (opts: {
		hemisphereIntensity?: number;
		hemisphereSkyColor?: THREE.Color | number;
		hemisphereGroundColor?: THREE.Color | number;
		ambientIntensity?: number;
	}) => void;
	/**
	 * Normalizes IBL brightness across HDRs of differing exposure. Applies even before the HDR
	 * finishes decoding.
	 */
	setEnvironmentIntensity: (intensity: number) => void;
	setToneMappingExposure: (exposure: number) => void;
	/** GTAO strength (0-1). No-op when ambient occlusion isn't active. */
	setAoIntensity: (intensity: number) => void;
	/** Feed into the batch parser's `material` option so freshly-loaded meshes match the active look. */
	getMaterialAppearance: () => MaterialAppearanceOptions;
	/** Call after loading or replacing geometry. No-op when sunlight/shadows are off. */
	updateShadowBounds: () => void;
	/** Call after loading or replacing geometry. No-op when the grid is off or empty. */
	updateGridScale: () => void;
	dispose: () => void;
	fitToView: () => void;
	clearSelection: () => void;
	/**
	 * Selects from outside the viewport (an outliner's rows), replacing any current selection and
	 * firing no events. `[]` drops a selection made here and leaves one made by a canvas click.
	 */
	selectEntries: (targets: SelectionTarget[]) => void;
	/**
	 * Tints one object, or one member of a merged mesh, as a preview (an outliner row under the
	 * pointer), lighter than a selection. `null` clears it. A selected object keeps its selection tint.
	 * Pass a list to tint several at once: a row's `parts`.
	 */
	setHover: (
		target: THREE.Object3D | readonly SelectionTarget[] | null,
		memberIndex?: number | null
	) => void;
	/**
	 * Adds host-owned geometry that survives `updateScene` solves and counts for fit-to-view.
	 * Pass `appId` to scope it to one app (`userData.source = 'app:<id>'`) so `clearUserGeometry`
	 * can clear that app alone; without one it's tagged `'user'` and only a global clear removes it.
	 *
	 * Not restyled by `setLook` — the caller owns these materials.
	 */
	addUserGeometry: (object: THREE.Object3D, appId?: string) => void;
	removeUserGeometry: (object: THREE.Object3D) => void;
	/** Removes and disposes geometry added via `addUserGeometry` — one app's, or all of it. */
	clearUserGeometry: (appId?: string) => void;
}
