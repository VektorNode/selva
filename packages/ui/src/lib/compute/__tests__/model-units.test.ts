import { afterEach, describe, expect, it, vi } from 'vitest';
import { solveGrasshopperDefinition } from '@selvajs/compute/grasshopper';
import { getThreeObjectsFromComputeResponse } from '@selvajs/visualization/parse';

import { modelUnits } from '#lib/features/sketch/units.js';

const point = {
	items: [{ kind: 'point', id: 'c:0', name: 'Corner', layer: '', position: { X: 2, Y: 0, Z: 0 } }]
};

// Rhino.Compute answers "Millimeters" whatever it solved in.
function answerInMillimeters() {
	const answer = {
		modelunits: 'Millimeters',
		values: [
			{
				ParamName: 'display',
				InnerTree: { '{0}': [{ type: 'Display', data: JSON.stringify(point) }] }
			}
		]
	};
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => Response.json(answer))
	);
}

afterEach(() => vi.unstubAllGlobals());

describe('the units a solve ran in', () => {
	it.each([
		['Meters', 1],
		['Inches', 0.0254],
		[undefined, 0.001]
	] as const)('sets the display and sketch scale: %s', async (units, metersPerUnit) => {
		answerInMillimeters();
		const response = await solveGrasshopperDefinition([], 'https://example.com/a.gh', {
			serverUrl: 'http://localhost:6500',
			...(units && { modelunits: units })
		});

		const [corner] = await getThreeObjectsFromComputeResponse(response, {
			allowAutoPosition: false
		});
		expect(corner.scale.x).toBe(metersPerUnit);
		expect(modelUnits(response.modelunits)?.metersPerUnit).toBe(metersPerUnit);
	});
});
