import { PARAM_TYPE_TRAITS, type ParamType } from './generated/index.js';

export type ParamTypeTraits = (typeof PARAM_TYPE_TRAITS)[ParamType];

/**
 * What every part of Selva must agree on about a param type. Undefined for a type from a newer
 * schema than this build, so each caller says what it falls back to.
 */
export function paramTypeTraits(paramType: string | undefined): ParamTypeTraits | undefined {
	return paramType !== undefined && Object.hasOwn(PARAM_TYPE_TRAITS, paramType)
		? PARAM_TYPE_TRAITS[paramType as ParamType]
		: undefined;
}
