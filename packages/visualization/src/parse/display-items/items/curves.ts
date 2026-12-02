import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import {
	ErrorCodes,
	pixelsPerWorldUnit,
	VisualizationError,
	worldRadius
} from '../../../shared/index.js';
import { materialParams } from './appearance.js';

import type { DisplayCurve } from '../types';

// Every pixel across a fat line takes its centreline's depth. Beside a surface seen at a shallow
// angle, a pixel off that centre lands where the surface is already farther away and draws
// through it: at 2 px, engraving 2.3 mm under a cover showed through it from 6 m.
const DEFAULT_LINE_WIDTH = 1;

// A line keeps its pixel width at any distance, so a small curve does not shrink away like a mesh:
// seen from across the model, a part's 10 mm engraved label folds into a dark speck. Below these
// on-screen diameters (CSS px) a curve fades: opaque at START, gone at END, linear between.
export const CURVE_FADE_START_PX = 10;
export const CURVE_FADE_END_PX = 4;

/** Two vertices — the shortest renderable polyline. */
const MIN_POSITIONS = 6;

/**
 * Curves arrive tessellated: the backend sends `points`, this builds the line. Nothing decodes
 * geometry in the browser.
 *
 * Uses `Line2`/`LineMaterial` instead of `THREE.Line`: plain `THREE.Line` is hard-capped at 1px on
 * every major GPU backend, so `item.width` would go unhonoured. `Line2.onBeforeRender` sets
 * `LineMaterial`'s required `resolution`, so no renderer reference is needed here.
 *
 * @throws VisualizationError when the item has no `points` — see {@link curvePositions}.
 */
export function buildCurveLine(item: DisplayCurve): Line2 | null {
	const positions = curvePositions(item);
	if (!positions) return null;

	const geometry = new LineGeometry();
	geometry.setPositions(positions);

	// @types/three's LineMaterial omits `linewidth`/`transparent`/`opacity` though all exist at runtime.
	const params = materialParams(item.color, item.opacity);
	const material = new LineMaterial({ color: params.color });
	const styled = material as LineMaterial & {
		linewidth: number;
		transparent: boolean;
		opacity: number;
	};
	styled.linewidth = item.width ?? DEFAULT_LINE_WIDTH; // CSS px (worldUnits defaults false)
	styled.transparent = params.transparent;
	styled.opacity = params.opacity;

	const line = new Line2(geometry, material);
	line.computeLineDistances();
	fadeWhenSmall(line);
	line.name = item.name;
	line.userData = {
		source: 'compute',
		id: item.id,
		layer: item.layer,
		kind: 'curve',
		metadata: item.metadata
	};
	return line;
}

/**
 * Fades the line per draw and puts the material back after it, so a look's own opacity (xray) and
 * transparency stay the material's. `transparent` is forced for the faded draw only: it sets the
 * blending, which is read at draw time. Not writing depth while faded keeps a half-gone line from
 * hiding the mesh behind it, which may draw after it in the opaque pass.
 */
function fadeWhenSmall(line: Line2): void {
	const material = line.material as LineMaterial & { opacity: number; transparent: boolean };
	let saved: { opacity: number; transparent: boolean; depthWrite: boolean } | null = null;
	// Assign via the Object3D base type: Line2's typings narrow onBeforeRender to (renderer) only,
	// but the renderer calls it with (renderer, scene, camera, …).
	(line as THREE.Object3D).onBeforeRender = (renderer, _scene, camera) => {
		Line2.prototype.onBeforeRender.call(line, renderer);
		const diameterPx =
			2 * worldRadius(line) * pixelsPerWorldUnit(line, camera, material.resolution.y);
		const fade = THREE.MathUtils.clamp(
			(diameterPx - CURVE_FADE_END_PX) / (CURVE_FADE_START_PX - CURVE_FADE_END_PX),
			0,
			1
		);
		if (fade >= 1) return;
		saved = {
			opacity: material.opacity,
			transparent: material.transparent,
			depthWrite: material.depthWrite
		};
		material.opacity *= fade;
		material.transparent = true;
		material.depthWrite = false;
	};
	line.onAfterRender = () => {
		if (!saved) return;
		Object.assign(material, saved);
		saved = null;
	};
}

/**
 * Flat `[x,y,z, …]`, or null for a degenerate curve — one of those can't abort the batch.
 *
 * A curve with no `points` **throws** instead. It means the definition was solved by a Display
 * component predating backend tessellation, which is a stale definition rather than one bad curve:
 * skipping would render a scene silently missing geometry, indistinguishable from a definition that
 * has no curves, with the fix nowhere in sight.
 */
function curvePositions(item: DisplayCurve): number[] | null {
	if (!item.points) {
		throw new VisualizationError(
			`Curve display item '${item.id}' has no tessellated points. It was produced by an ` +
				'outdated Display component — upgrade it in Grasshopper (Solution → Upgrade obsolete ' +
				'components) and re-save the definition.',
			ErrorCodes.INVALID_CONFIG,
			{ context: { itemId: item.id, kind: item.kind } }
		);
	}

	return item.points.length >= MIN_POSITIONS ? item.points : null;
}
