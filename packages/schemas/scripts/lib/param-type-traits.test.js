import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paramTypeTraitsErrors } from './param-type-traits.js';

const source = readFileSync(new URL('../../ui-schema.json', import.meta.url), 'utf8');

/** The errors for the real schema after `edit` changed it. */
function errorsAfter(edit) {
	const schema = JSON.parse(source);
	edit(schema.constants.paramTypeTraits, schema);
	return paramTypeTraitsErrors(schema);
}

describe('paramTypeTraitsErrors', () => {
	it('accepts the schema as it is', () => {
		expect(errorsAfter(() => {})).toEqual([]);
	});

	it('names a ParamType without a row', () => {
		expect(errorsAfter((_, schema) => schema.definitions.ParamType.enum.push('hologram'))).toEqual([
			'"hologram" is a ParamType without a row.'
		]);
	});

	it('names every ParamType when the table is gone', () => {
		const errors = errorsAfter((_, schema) => delete schema.constants.paramTypeTraits);
		expect(errors).toHaveLength(JSON.parse(source).definitions.ParamType.enum.length);
	});

	it('refuses a row for a type the enum does not have', () => {
		expect(errorsAfter((rows) => (rows.hologram = rows.text))).toEqual([
			'"hologram" is not a ParamType.'
		]);
	});

	it('refuses a missing, misspelled or mistyped trait', () => {
		expect(errorsAfter((rows) => delete rows.file.resendUnchanged)).toEqual([
			'"file".resendUnchanged must be a boolean.'
		]);
		expect(errorsAfter((rows) => (rows.file.resend = true))).toEqual([
			'"file".resend is not a known trait.'
		]);
		expect(errorsAfter((rows) => (rows.file.holdsValue = 'yes'))).toEqual([
			'"file".holdsValue must be a boolean.'
		]);
	});

	it('refuses a widget that only an output has', () => {
		expect(errorsAfter((rows) => (rows.text.defaultWidget = 'chart'))).toEqual([
			'"text".defaultWidget "chart" is not an input widgetType.'
		]);
	});
});
