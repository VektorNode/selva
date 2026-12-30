import { describe, expect, it } from 'vitest';
import { MODEL_UNIT_OPTIONS, documentUnitsNote, pickedModelUnits } from '../model-units';

describe('the "Solve in" options', () => {
	it('marks millimetres as the default, and picking it leaves the field out', () => {
		expect(MODEL_UNIT_OPTIONS[0]).toEqual({
			value: 'Millimeters',
			label: 'Millimetres (default)'
		});
		expect(pickedModelUnits('Millimeters')).toBeUndefined();
	});

	it('saves any other unit by its Rhino name', () => {
		expect(MODEL_UNIT_OPTIONS).toContainEqual({ value: 'Meters', label: 'Metres' });
		expect(pickedModelUnits('Meters')).toBe('Meters');
	});
});

describe('documentUnitsNote', () => {
	it('names the document units when they differ from the setting', () => {
		expect(documentUnitsNote('Meters', 'Inches')).toContain('is in inches');
	});

	// The plugin sends an unset field as null.
	it.each([undefined, null])('reads an unset setting (%s) as millimetres', (setting) => {
		expect(documentUnitsNote(setting, 'Meters')).toContain('is in metres');
		expect(documentUnitsNote(setting, 'Millimeters')).toBeNull();
	});

	it.each([null, 'None', 'CustomUnits'])('says nothing about a document in %s', (units) => {
		expect(documentUnitsNote('Meters', units)).toBeNull();
	});
});
