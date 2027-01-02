// The widget an output type gets, pinned in one fixture that the plugin's
// WidgetMappingParityTests reads too: an output placed from the canvas or a script must get the
// widget a drag in the editor gives it. Inputs need no pin: both sides read the generated traits.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ParamType, SchemaOutput } from '@selvajs/schemas';
import { mapParamTypeToWidgetType } from '../widget-config';

const fixture = JSON.parse(
	readFileSync(
		new URL('../../../../../../schemas/fixtures/widget-mapping.json', import.meta.url),
		'utf-8'
	)
) as { outputs: Record<string, string> };

describe('widget mapping parity with the plugin', () => {
	it.each(Object.entries(fixture.outputs))('output %s → %s', (type, widget) => {
		expect(mapParamTypeToWidgetType(type as SchemaOutput['type'], 'output')).toBe(widget);
	});

	it('gives a type this build does not know a text widget', () => {
		expect(mapParamTypeToWidgetType('hologram' as ParamType, 'input')).toBe('text');
		expect(mapParamTypeToWidgetType('hologram' as ParamType, 'output')).toBe('text');
	});
});
