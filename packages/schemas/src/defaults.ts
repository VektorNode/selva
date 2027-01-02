import type { ParamType } from './generated/index.js';

const DEFAULT_VALUES = {
	number: 0,
	integer: 0,
	boolean: false,
	text: '',
	valueList: null,
	dynamicValueList: null,
	file: null,
	color: null,
	generic: null,
	geometry: null,
	point: null,
	line: null,
	plane: null
} as const satisfies Record<ParamType, unknown>;

/**
 * The value an input should carry when the schema provides no explicit default.
 * Takes any string: a schema from a newer version can hold a type this build doesn't
 * know, which gets `null` like a type that has no natural default.
 */
export function getDefaultValue(paramType: string): unknown {
	return Object.hasOwn(DEFAULT_VALUES, paramType) ? DEFAULT_VALUES[paramType as ParamType] : null;
}
