import * as THREE from 'three';

const _center = new THREE.Vector3();
const _cameraPos = new THREE.Vector3();

/**
 * Screen pixels per world unit at the centre of `object`'s bounding sphere. Infinity for an unknown
 * projection, a degenerate one, or a camera inside the sphere: callers read that as "near", never
 * as a reason to fade.
 */
export function pixelsPerWorldUnit(
	object: THREE.Object3D & { geometry: THREE.BufferGeometry },
	camera: THREE.Camera,
	viewportHeightPx: number
): number {
	if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
	const sphere = object.geometry.boundingSphere;
	if (!sphere) return Infinity;

	if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
		const perspective = camera as THREE.PerspectiveCamera;
		_center.copy(sphere.center).applyMatrix4(object.matrixWorld);
		const distance = _cameraPos.setFromMatrixPosition(camera.matrixWorld).distanceTo(_center);
		if (distance <= worldRadius(object)) return Infinity;
		const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(perspective.fov) * 0.5);
		const worldHeightAtCentre = (2 * distance * tanHalfFov) / perspective.zoom;
		return worldHeightAtCentre > 0 ? viewportHeightPx / worldHeightAtCentre : Infinity;
	}
	if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
		const ortho = camera as THREE.OrthographicCamera;
		const worldHeight = (ortho.top - ortho.bottom) / ortho.zoom;
		return worldHeight > 0 ? viewportHeightPx / worldHeight : Infinity;
	}
	return Infinity;
}

/** `object`'s bounding-sphere radius in world units; 0 when it has no geometry to bound. */
export function worldRadius(object: THREE.Object3D & { geometry: THREE.BufferGeometry }): number {
	if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
	const radius = object.geometry.boundingSphere?.radius ?? 0;
	return radius * object.matrixWorld.getMaxScaleOnAxis();
}
