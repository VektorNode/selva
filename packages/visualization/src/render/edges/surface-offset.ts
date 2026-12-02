import * as THREE from 'three';

// Pushes a surface back by a fraction of its own depth slope while it carries an edge overlay, so
// crease edges keep their full width: an edge line is a screen-space quad at the edge's depth, and
// without this the face on its near side covers half of it. The same push lets anything just behind
// a grazing surface show through (a curve on the far face of a 1 mm sheet), and that gap grows with
// distance. So it applies only while edges are on. Measured on a 1 mm sheet with parts 1 mm behind
// it: 0.5 bled from ~2 m, 0.25 from ~5 m with crease lines barely thinner, 0 only past ~10 m but
// halved lines.
const SURFACE_OFFSET_FACTOR = 0.25;

// Refcounted per material: one material is shared by every mesh of a batch, and removing one
// overlay must not strip the offset from meshes still carrying theirs.
const pushed = new WeakMap<THREE.Material, number>();

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
	return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** A material that already ships its own offset (a look preset's) is left alone. */
export function pushSurfaceBack(mesh: THREE.Mesh): void {
	for (const material of materialsOf(mesh)) {
		const count = pushed.get(material);
		if (count !== undefined) {
			pushed.set(material, count + 1);
		} else if (!material.polygonOffset) {
			material.polygonOffset = true;
			material.polygonOffsetFactor = SURFACE_OFFSET_FACTOR;
			material.polygonOffsetUnits = 0;
			pushed.set(material, 1);
		}
	}
}

export function restoreSurface(mesh: THREE.Mesh): void {
	for (const material of materialsOf(mesh)) {
		const count = pushed.get(material);
		if (count === undefined) continue;
		if (count > 1) {
			pushed.set(material, count - 1);
			continue;
		}
		pushed.delete(material);
		material.polygonOffset = false;
		material.polygonOffsetFactor = 0;
		material.polygonOffsetUnits = 0;
	}
}
