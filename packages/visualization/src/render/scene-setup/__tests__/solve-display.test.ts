import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { beforeEach, describe, expect, it } from 'vitest';

import { createSolveDisplay, type SolveDisplayOptions } from '../solve-display.js';

type Viewer = Parameters<typeof createSolveDisplay>[0];

let calls: string[];
let edgeOverrides: unknown;
let viewer: Viewer;

beforeEach(() => {
	calls = [];
	edgeOverrides = undefined;
	viewer = {
		scene: new THREE.Scene(),
		camera: new THREE.PerspectiveCamera(),
		controls: { target: new THREE.Vector3(), update: () => {} } as unknown as OrbitControls,
		setLook: (look, options) =>
			calls.push(`look ${look}${options?.deferEmissiveLights ? ', lamps later' : ''}`),
		applyEdges: async (_root, overrides) => {
			calls.push('edges on');
			edgeOverrides = overrides;
		},
		clearEdges: () => calls.push('edges off'),
		updateGridScale: () => calls.push('grid'),
		updateShadowBounds: () => calls.push('shadows'),
		syncEmissiveLights: () => calls.push('lamps'),
		invalidate: () => calls.push('repaint')
	};
});

const create = (options: SolveDisplayOptions) => createSolveDisplay(viewer, options);
const box = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());

/** What `action` makes the viewer do. */
function callsDuring(action: () => void): string[] {
	calls = [];
	action();
	return calls;
}

describe('showing a solve', () => {
	it('refreshes the look, edges, grid, shadows and lamps in order, hiding before the lamps', () => {
		const display = create({ look: 'night', edges: true });
		display.show([box()], {
			keepCamera: false,
			restoreVisibility: () => calls.push('visibility')
		});
		expect(calls).toEqual([
			'look night, lamps later',
			'edges on',
			'grid',
			'shadows',
			'visibility',
			'lamps',
			'repaint'
		]);
	});

	it('replaces the objects and frames only when asked', () => {
		const display = create({ look: 'technical' });
		const [first, second] = [box(), box()];
		display.show([first], { keepCamera: false });
		const framed = viewer.camera.position.clone();
		expect(framed.length()).toBeGreaterThan(0);

		second.position.set(100, 0, 0);
		display.show([second], { keepCamera: true });
		expect(viewer.scene.children).toEqual([second]);
		expect(viewer.camera.position).toEqual(framed);
		expect(calls).not.toContain('edges on');
	});

	it('applies a look picked between solves to the next one', () => {
		const display = create({ look: 'technical' });
		display.setLook('arctic');
		expect(callsDuring(() => display.show([box()], { keepCamera: true }))[0]).toBe(
			'look arctic, lamps later'
		);
	});
});

describe('a look that needs edges', () => {
	it('opens with them, drawn for a line drawing', () => {
		const display = create({ look: 'lineart' });
		expect(display.edgesVisible).toBe(true);
		display.show([box()], { keepCamera: false });
		expect(calls).toContain('edges on');
		expect(edgeOverrides).toMatchObject({ distanceFade: false, color: 0x1a1d21 });
	});

	it('turns them on, and off again on leaving', () => {
		const display = create({ look: 'technical' });
		expect(callsDuring(() => display.setLook('lineart'))).toEqual(['look lineart', 'edges on']);
		expect(display.edgesVisible).toBe(true);
		expect(callsDuring(() => display.setLook('studio'))).toEqual(['look studio', 'edges off']);
		expect(display.edgesVisible).toBe(false);
	});

	it('goes back to the edges the definition opened with', () => {
		const display = create({ look: 'lineart', edges: true });
		display.setLook('technical');
		expect(display.edgesVisible).toBe(true);
		expect(edgeOverrides).toBeUndefined();
	});

	it('rebuilds edges the user already had, both ways', () => {
		const display = create({ look: 'technical', edges: true });
		const rebuilt = ['edges off', 'edges on'];
		expect(callsDuring(() => display.setLook('lineart')).slice(1)).toEqual(rebuilt);
		expect(edgeOverrides).toMatchObject({ distanceFade: false });
		expect(callsDuring(() => display.setLook('technical')).slice(1)).toEqual(rebuilt);
		expect(edgeOverrides).toBeUndefined();
	});

	it('keeps what the user toggled inside it', () => {
		const display = create({ look: 'technical', edges: true });
		display.setLook('lineart');
		display.setEdgesVisible(false);
		expect(callsDuring(() => display.setLook('technical'))).toEqual(['look technical']);
		expect(display.edgesVisible).toBe(false);
	});
});

it('rebuilds edges between two shaded looks, whose materials colour them', () => {
	const display = create({ look: 'technical', edges: true });
	expect(callsDuring(() => display.setLook('arctic'))).toEqual([
		'look arctic',
		'edges off',
		'edges on'
	]);
	expect(callsDuring(() => display.setLook('arctic'))).toEqual([]);
});

it('completes edges only while they are on', async () => {
	const display = create({ look: 'technical' });
	await display.completeEdges();
	expect(calls).toEqual([]);
	display.setLook('lineart');
	calls = [];
	await display.completeEdges();
	expect(calls).toEqual(['edges on']);
});
