import type { UISchema } from '@selvajs/schemas';
import type { RetainedSolveResult } from '@selvajs/solve/client';
import type { SolveDiagnostic } from '@selvajs/solve/shared';

/** What Grasshopper puts in place of a component it can't load, as Compute names it in a message. */
const PLACEHOLDER_COMPONENT = 'GH_PlaceholderComponent';

export interface MissingPluginsCheck {
	schema: UISchema;
	/** Plugins the server lacked when the file was last checked. */
	missingPlugins: readonly string[];
	diagnostics: readonly SolveDiagnostic[];
	/** The result on screen; null before the first solve. */
	result: RetainedSolveResult | null;
}

/**
 * The plugins to name when components that didn't load cost this solve its results: an empty list
 * when they can't be named, null when nothing is missing.
 *
 * `missingPlugins` alone proves nothing, because the plugin may have been installed since the
 * check. It counts only when the solve also left an output empty.
 */
export function pluginsBehindMissingResults({
	schema,
	missingPlugins,
	diagnostics,
	result
}: MissingPluginsCheck): string[] | null {
	// A refused or stopped solve withholds its outputs on purpose.
	if (!result || result.blocked) return null;
	if (diagnostics.some((d) => d.source === PLACEHOLDER_COMPONENT)) return [...missingPlugins];
	if (missingPlugins.length === 0) return null;

	const deferred = new Set(result.deferred ?? []);
	const lostOutput = schema.outputs.some(
		(output) =>
			output.type !== 'dynamicValueList' &&
			!deferred.has(output.id) &&
			isEmpty(result.outputs[output.id])
	);
	return lostOutput ? [...missingPlugins] : null;
}

function isEmpty(value: unknown): boolean {
	return value == null || value === '' || (Array.isArray(value) && value.length === 0);
}
