import type * as THREE from 'three';

import { LOOK_PRESETS, type Look } from '../../shared/index.js';
import type { EdgeOptions } from '../edges.js';
import { updateScene } from '../three-helpers.js';
import type { ThreeViewer } from './viewer.js';

/**
 * Meshes past the overlay budget get the screen-space fallback instead, and that pass thresholds
 * a depth/normal discontinuity to decide what is an edge, so a shallow crease sitting near the
 * cutoff flips on and off as the camera turns a degree. Tolerable as a hint over a shaded model;
 * in a line drawing it is the picture itself flickering. Raised far enough that a building model
 * gets real overlays throughout: they cost draw calls, but they are stable under orbit.
 */
const LINE_DRAWING_MAX_OVERLAYS = 20_000;

/**
 * Edge colour is normally derived per mesh from that mesh's own material, darkened. lineart
 * repaints every material near-white, so a derived edge lands at rgb(62,62,62) or lighter, and
 * which colour the derivation sees depends on whether the look or the edges were applied last.
 */
const LINE_DRAWING_EDGE_COLOR = 0x1a1d21;

const LINE_DRAWING_EDGES: Partial<EdgeOptions> = {
	// The density fade sets opacity per overlay, so a finely detailed mesh fades as a whole and its
	// long silhouette edges go with it. In a line drawing that erases the only thing on screen, and
	// it recomputes per frame, so edges pop while orbiting.
	distanceFade: false,
	maxOverlays: LINE_DRAWING_MAX_OVERLAYS,
	color: LINE_DRAWING_EDGE_COLOR
};

const isLineDrawing = (look: Look) => LOOK_PRESETS[look].requiresEdges === true;

export interface SolveDisplayOptions {
	/** The look the viewer was made with. */
	look: Look;
	/** Whether the user has edges on. A look that needs them shows them either way. Default false. */
	edges?: boolean;
}

export interface ShowOptions {
	/** False frames the objects, for the first ones a viewer gets. */
	keepCamera: boolean;
	/**
	 * Runs before the lamps of a look are lit. Hide objects here: one hidden later would go on
	 * shining until the next `syncEmissiveLights()`.
	 */
	restoreVisibility?: () => void;
}

/** Keeps a viewer's look and edges the same from one solve to the next. */
export interface SolveDisplay {
	readonly look: Look;
	/** What is drawn now, which a look that needs edges turns on. */
	readonly edgesVisible: boolean;
	/** Replaces the solve's objects with `objects`. */
	show(objects: THREE.Object3D[], options: ShowOptions): void;
	/** Leaving a look that needs edges puts back the edges the user had before it. */
	setLook(look: Look): void;
	setEdgesVisible(visible: boolean): void;
	/**
	 * Draws the missing edges of meshes added outside `show`. Resolves once every mesh has its
	 * edges, the ones from `show` included: a worker extracts those of a large mesh.
	 */
	completeEdges(): Promise<void>;
}

export function createSolveDisplay(
	viewer: Pick<
		ThreeViewer,
		| 'scene'
		| 'camera'
		| 'controls'
		| 'setLook'
		| 'applyEdges'
		| 'clearEdges'
		| 'updateGridScale'
		| 'updateShadowBounds'
		| 'syncEmissiveLights'
		| 'invalidate'
	>,
	options: SolveDisplayOptions
): SolveDisplay {
	const { scene } = viewer;
	let look = options.look;
	const ownEdges = options.edges ?? false;
	let edgesVisible = ownEdges || isLineDrawing(look);
	// The user's own choice while a line drawing overrules it; null once they toggle edges there,
	// which is the more recent choice.
	let edgesBefore: boolean | null = isLineDrawing(look) ? ownEdges : null;

	const applyEdges = () =>
		viewer.applyEdges(scene, isLineDrawing(look) ? LINE_DRAWING_EDGES : undefined);

	return {
		get look() {
			return look;
		},
		get edgesVisible() {
			return edgesVisible;
		},

		show(objects, { keepCamera, restoreVisibility }) {
			updateScene(scene, objects, viewer.camera, viewer.controls, keepCamera);
			// The objects carry the materials the parser built, so a look that overrides them has to be
			// applied again or the solve silently reverts to shaded.
			viewer.setLook(look, { deferEmissiveLights: true });
			// updateScene discarded the last solve's overlays along with its objects.
			if (edgesVisible) void applyEdges();
			viewer.updateGridScale();
			// Left at the old extent, shadows go blocky or fall outside the map.
			viewer.updateShadowBounds();
			restoreVisibility?.();
			viewer.syncEmissiveLights();
			// Repaint now rather than on the render loop's safety interval.
			viewer.invalidate();
		},

		setLook(next) {
			if (next === look) return;
			const wasLineDrawing = isLineDrawing(look);
			const hadEdges = edgesVisible;
			look = next;
			viewer.setLook(next);

			if (isLineDrawing(next)) {
				if (!wasLineDrawing) edgesBefore = edgesVisible;
				edgesVisible = true;
			} else if (wasLineDrawing && edgesBefore !== null) {
				edgesVisible = edgesBefore;
				edgesBefore = null;
			}
			// An overlay keeps the fade it was built with and a colour derived from the material the
			// look just repainted, and applyEdges skips a mesh that has one: rebuild them.
			if (hadEdges) viewer.clearEdges(scene);
			if (edgesVisible) void applyEdges();
		},

		setEdgesVisible(visible) {
			if (isLineDrawing(look)) edgesBefore = null;
			edgesVisible = visible;
			if (visible) void applyEdges();
			else viewer.clearEdges(scene);
		},

		async completeEdges() {
			if (edgesVisible) await applyEdges();
		}
	};
}
