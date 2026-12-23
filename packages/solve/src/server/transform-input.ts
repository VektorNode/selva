import { TreeBuilder, type DataTree } from '@selvajs/compute/grasshopper';
import { getInputItems, type UISchema } from '@selvajs/schemas';
import type { SolveInput } from '../shared/solve-input.js';
import { serverSourcedInputIds } from '../shared/server-sourced.js';

/**
 * What `SolveEngine.solve` takes as `inputs`, from a schema the host stored. The layout, not
 * `schema.inputs`, carries the number widgets' bounds and each input's source: without this,
 * nothing clamps and a `server` input takes the caller's value.
 */
export function solveInputsFromSchema(schema: UISchema): SolveInput[] {
	const bounds = new Map<string, { minimum?: number; maximum?: number }>();
	for (const item of getInputItems(schema)) {
		if (item.widgetType === 'number' && item.config) bounds.set(item.paramId, item.config);
	}
	const serverSourced = serverSourcedInputIds(schema);
	return schema.inputs.map((input) => {
		const widget = bounds.get(input.id);
		if (!widget && !serverSourced.has(input.id)) return input;
		return {
			...input,
			...(widget ? { minimum: widget.minimum, maximum: widget.maximum } : {}),
			...(serverSourced.has(input.id) ? { serverSourced: true } : {})
		};
	});
}

/**
 * Ids in `values` that set a server-sourced input. A host refuses a request carrying any: the
 * input tree would ignore them, and the caller should hear so rather than solve on the default.
 */
export function postedServerSourcedIds(
	inputs: SolveInput[],
	values: Record<string, unknown>
): string[] {
	return inputs
		.filter((input) => input.serverSourced && Object.hasOwn(values, input.id))
		.map((input) => input.id);
}

/**
 * The input trees a solve sends: each input's value, or its schema default when it has none. A
 * server-sourced input takes its value from `boundValues` (what the host resolved), never from
 * `values`. Every input is in the result, one with neither value nor default as an empty tree:
 * an input missing from the request keeps the last solve's value (see `TreeBuilder.fromValues`).
 */
export function buildSolveInputTree(
	inputs: SolveInput[],
	values: Record<string, unknown>,
	boundValues: Record<string, unknown> = {}
): DataTree[] {
	return TreeBuilder.fromValues(
		inputs.map((input) => {
			const from = input.serverSourced ? boundValues : values;
			// Stored schemas are validated at upload only, so an older one can lack `paramType`.
			// Nothing would coerce or clamp a posted value then, so it solves on its default.
			// `hasOwn`: an input id of `constructor` would read the inherited function.
			const given = input.paramType && Object.hasOwn(from, input.id) ? from[input.id] : undefined;
			return {
				paramName: input.nickname,
				paramType: input.paramType ?? 'generic',
				value: given ?? input.default,
				minimum: input.minimum,
				maximum: input.maximum
			};
		})
	);
}
