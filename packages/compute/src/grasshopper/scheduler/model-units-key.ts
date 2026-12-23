import type { RhinoModelUnit } from '../types';

/**
 * Appends the model units to a solve key: the same inputs solved in another unit give another
 * result. A solve that names none keeps its key.
 */
export function withModelUnits(key: string, units: RhinoModelUnit | undefined): string {
	return units ? `${key}:${units}` : key;
}
