import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ThreeViewer } from '@selvajs/visualization/render';
import { mountSolveViewer } from '../index.js';

const viewer = vi.hoisted(() => ({ current: undefined as unknown as ThreeViewer }));

// No WebGL here, so a recorder stands in for the viewer; the scene and its updates are real.
vi.mock('@selvajs/visualization/render', async (original) => ({
	...(await original<object>()),
	initThree: () => viewer.current
}));
vi.mock('@selvajs/visualization/parse', () => ({
	clearGeometryCache: vi.fn(),
	setTextureAnisotropy: vi.fn(),
	getThreeObjectsFromComputeResponse: async () => [
		new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
	]
}));

function recorder() {
	return {
		scene: new THREE.Scene(),
		camera: new THREE.PerspectiveCamera(),
		controls: { target: new THREE.Vector3(), update: vi.fn() },
		cameraController: { setCameraView: vi.fn() },
		getMaterialAppearance: () => ({}),
		setLook: vi.fn(),
		applyEdges: vi.fn(),
		clearEdges: vi.fn(),
		updateGridScale: vi.fn(),
		updateShadowBounds: vi.fn(),
		syncEmissiveLights: vi.fn(),
		invalidate: vi.fn(),
		fitToView: vi.fn(),
		dispose: vi.fn()
	};
}

let calls: ReturnType<typeof recorder>;
beforeEach(() => {
	calls = recorder();
	viewer.current = calls as unknown as ThreeViewer;
	vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: vi.fn() }) });
});
afterEach(() => vi.unstubAllGlobals());

const mount = (look?: string) =>
	mountSolveViewer({ append: vi.fn() } as unknown as HTMLElement, { look });

describe('solve viewer', () => {
	it('draws the edges lineart needs, in a solve and when the user picks it', async () => {
		const opened = mount('lineart');
		await opened.show({});
		expect(calls.applyEdges).toHaveBeenCalled();

		calls = recorder();
		viewer.current = calls as unknown as ThreeViewer;
		const picked = mount('technical');
		await picked.show({});
		expect(calls.applyEdges).not.toHaveBeenCalled();
		picked.setLook('lineart');
		expect(calls.applyEdges).toHaveBeenCalled();
	});

	it('takes the edges away again with the look', async () => {
		const solve = mount('lineart');
		await solve.show({});
		solve.setLook('studio');
		expect(calls.clearEdges).toHaveBeenCalledWith(calls.scene);
	});

	it('keeps the picked look over the next solve', async () => {
		const solve = mount();
		solve.setLook('arctic');
		await solve.show({});
		expect(calls.setLook).toHaveBeenLastCalledWith('arctic', { deferEmissiveLights: true });
	});
});
