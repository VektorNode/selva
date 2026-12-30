import { describe, expect, it } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import type { SolveDiagnostic } from '@selvajs/solve/shared';
import { pluginsBehindMissingResults } from '../missing-plugins';

const schema = {
	outputs: [
		{ id: 'chart', type: 'chart' },
		{ id: 'area', type: 'text' },
		{ id: 'list', type: 'dynamicValueList' }
	]
} as unknown as UISchema;

const placeholder: SolveDiagnostic = {
	level: 'warning',
	message: 'Parameter failed to collect data',
	source: 'GH_PlaceholderComponent'
};
const check = (over: Partial<Parameters<typeof pluginsBehindMissingResults>[0]>) =>
	pluginsBehindMissingResults({
		schema,
		missingPlugins: [],
		diagnostics: [],
		result: { outputs: { chart: {}, area: '12' } },
		...over
	});

describe('pluginsBehindMissingResults', () => {
	it('names the plugins when a solve ran into a component that did not load', () => {
		expect(check({ missingPlugins: ['Canopy'], diagnostics: [placeholder] })).toEqual(['Canopy']);
	});

	it('reports a component that did not load even when no plugin can be named', () => {
		expect(check({ diagnostics: [placeholder] })).toEqual([]);
	});

	it.each([undefined, null, '', []])('names the plugins when an output is empty: %j', (chart) => {
		const result = { outputs: { chart, area: '12' } };
		expect(check({ missingPlugins: ['Canopy'], result })).toEqual(['Canopy']);
	});

	it('stays quiet when a plugin listed as missing has since been installed', () => {
		expect(check({ missingPlugins: ['Canopy'] })).toBeNull();
	});

	it('stays quiet about an empty output when no plugin is missing', () => {
		expect(check({ result: { outputs: {} } })).toBeNull();
	});

	it('ignores outputs whose files are made on download', () => {
		const result = { outputs: { area: '12' }, deferred: ['chart'] };
		expect(check({ missingPlugins: ['Canopy'], result })).toBeNull();
	});

	it('stays quiet about outputs a blocked solve withheld', () => {
		const result = { outputs: {}, blocked: true };
		expect(check({ missingPlugins: ['Canopy'], result })).toBeNull();
	});

	it('stays quiet before the first solve', () => {
		expect(check({ missingPlugins: ['Canopy'], result: null })).toBeNull();
	});
});
