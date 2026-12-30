import type { ModelUnits } from '@selvajs/schemas';

/** What Rhino.Compute solves in when a schema names no units. */
export const DEFAULT_MODEL_UNITS: ModelUnits = 'Millimeters';

const LABELS: Record<ModelUnits, string> = {
	Millimeters: 'Millimetres',
	Centimeters: 'Centimetres',
	Decimeters: 'Decimetres',
	Meters: 'Metres',
	Kilometers: 'Kilometres',
	Inches: 'Inches',
	Feet: 'Feet',
	Yards: 'Yards',
	Miles: 'Miles',
	Mils: 'Mils',
	Microns: 'Microns'
};

export const MODEL_UNIT_OPTIONS = (Object.keys(LABELS) as ModelUnits[]).map((value) => ({
	value,
	label: value === DEFAULT_MODEL_UNITS ? `${LABELS[value]} (default)` : LABELS[value]
}));

/** The schema value for a picked option: the default leaves the field out. */
export function pickedModelUnits(value: string): ModelUnits | undefined {
	return value === DEFAULT_MODEL_UNITS ? undefined : (value as ModelUnits);
}

/**
 * Tells the author that the open Rhino document is in other units than Selva solves in. Null when
 * they agree, or when the document's units are unknown or none Selva can solve in.
 */
export function documentUnitsNote(
	setting: ModelUnits | null | undefined,
	documentUnits: string | null
): string | null {
	const label = documentUnits ? LABELS[documentUnits as ModelUnits] : undefined;
	if (!label || documentUnits === (setting ?? DEFAULT_MODEL_UNITS)) return null;
	return `The open Rhino document is in ${label.toLowerCase()}, so results in Rhino and Selva can differ.`;
}
