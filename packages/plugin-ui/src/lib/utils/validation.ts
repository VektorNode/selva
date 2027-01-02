import type {
	VisibilityRule,
	DiscoveredInput,
	ParamType,
	UISchema,
	SchemaInput,
	SchemaOutput,
	LayoutItem
} from '@selvajs/schemas';

export function validateRuleValue(
	rule: VisibilityRule,
	paramInfo?: DiscoveredInput
): string | null {
	if (!paramInfo) return null;

	// 'isEmpty' / 'isNotEmpty' take no value
	if (rule.operator === 'isEmpty' || rule.operator === 'isNotEmpty') {
		return null;
	}

	// Validate 'in', 'notIn', and 'containsAny' operators (which use rule.values array)
	if (
		(rule.operator === 'in' || rule.operator === 'notIn' || rule.operator === 'containsAny') &&
		rule.values
	) {
		if (!Array.isArray(rule.values) || rule.values.length === 0) {
			return 'At least one value is required';
		}

		// Validate each value in the array based on parameter type
		for (let i = 0; i < rule.values.length; i++) {
			const val = rule.values[i];

			if (paramInfo.type === 'number' || paramInfo.type === 'integer') {
				const numValue = Number(val);
				if (isNaN(numValue)) {
					return `Value ${i + 1} must be a valid number`;
				}
				if (paramInfo.type === 'integer' && !Number.isInteger(numValue)) {
					return `Value ${i + 1} must be a whole number`;
				}
				if (paramInfo.minimum !== undefined && numValue < paramInfo.minimum) {
					return `Value ${i + 1} must be >= ${paramInfo.minimum}`;
				}
				if (paramInfo.maximum !== undefined && numValue > paramInfo.maximum) {
					return `Value ${i + 1} must be <= ${paramInfo.maximum}`;
				}
			}

			if (paramInfo.type === 'valueList' && paramInfo.options) {
				const validValues = Object.values(paramInfo.options);
				if (!validValues.includes(String(val))) {
					return `Value ${i + 1} must be one of: ${validValues.join(', ')}`;
				}
			}
		}
		return null;
	}

	// Validate 'between' operator (which uses rule.values as [min, max])
	if (rule.operator === 'between' && rule.values) {
		if (!Array.isArray(rule.values) || rule.values.length !== 2) {
			return 'Between operator requires min and max values';
		}

		const minValue = Number(rule.values[0]);
		const maxValue = Number(rule.values[1]);

		if (isNaN(minValue) || isNaN(maxValue)) {
			return 'Both min and max must be valid numbers';
		}

		if (paramInfo && paramInfo.type === 'integer') {
			if (!Number.isInteger(minValue)) {
				return 'Min value must be a whole number';
			}
			if (!Number.isInteger(maxValue)) {
				return 'Max value must be a whole number';
			}
		}

		if (minValue > maxValue) {
			return 'Min value must be less than or equal to max value';
		}

		return null;
	}

	// Validate 'matches' operator (regex pattern)
	if (rule.operator === 'matches' && rule.value) {
		try {
			new RegExp(String(rule.value));
		} catch (err) {
			return `Invalid regex pattern: ${err instanceof Error ? err.message : 'Unknown error'}`;
		}
		return null;
	}

	// Remaining operators use rule.value (single value).
	if (!rule.value) return null;

	if (paramInfo.type === 'number' || paramInfo.type === 'integer') {
		const numValue = Number(rule.value);

		if (isNaN(numValue)) {
			return 'Value must be a valid number';
		}

		if (paramInfo.type === 'integer' && !Number.isInteger(numValue)) {
			return 'Value must be a whole number';
		}

		if (paramInfo.minimum !== undefined && numValue < paramInfo.minimum) {
			return `Value must be >= ${paramInfo.minimum}`;
		}

		if (paramInfo.maximum !== undefined && numValue > paramInfo.maximum) {
			return `Value must be <= ${paramInfo.maximum}`;
		}
	}

	if (paramInfo.type === 'valueList' && paramInfo.options) {
		const validValues = Object.values(paramInfo.options);
		if (!validValues.includes(String(rule.value))) {
			return `Value must be one of: ${validValues.join(', ')}`;
		}
	}

	if (paramInfo.type === 'boolean') {
		const boolValue = String(rule.value).toLowerCase();
		if (boolValue !== 'true' && boolValue !== 'false') {
			return 'Value must be true or false';
		}
	}

	return null;
}

export function validateDefaultValue(value: unknown, paramInfo?: DiscoveredInput): string | null {
	if (!paramInfo || value === undefined || value === null) return null;

	if (paramInfo.type === 'number' || paramInfo.type === 'integer') {
		const numValue = Number(value);

		if (isNaN(numValue)) {
			return 'Default value must be a valid number';
		}

		if (paramInfo.type === 'integer' && !Number.isInteger(numValue)) {
			return 'Default value must be a whole number';
		}

		if (paramInfo.minimum !== undefined && numValue < paramInfo.minimum) {
			return `Default value must be >= ${paramInfo.minimum}`;
		}

		if (paramInfo.maximum !== undefined && numValue > paramInfo.maximum) {
			return `Default value must be <= ${paramInfo.maximum}`;
		}
	}

	if (paramInfo.type === 'valueList' && paramInfo.options) {
		const validValues = Object.values(paramInfo.options);
		if (!validValues.includes(String(value))) {
			return `Default value must be one of: ${validValues.join(', ')}`;
		}
	}

	if (paramInfo.type === 'boolean') {
		if (typeof value !== 'boolean') {
			return 'Default value must be true or false';
		}
	}

	return null;
}

export interface DynamicValueListIssue {
	outputId: string;
	message: string;
}

/**
 * Reads targetInputId from the output's layout-item config (the builder's source of truth),
 * falling back to the schema output's targetInputId. Returns one issue per output whose
 * target is missing or no longer a dynamic value list input.
 */
export function validateDynamicValueListOutputs(schema: UISchema): DynamicValueListIssue[] {
	const issues: DynamicValueListIssue[] = [];

	const dynamicInputIds = new Set(
		schema.inputs
			.filter((i: SchemaInput) => i.paramType === 'dynamicValueList')
			.map((i: SchemaInput) => i.id)
	);

	const dynamicOutputs = schema.outputs.filter((o: SchemaOutput) => o.type === 'dynamicValueList');

	const layoutTargets = new Map<string, string | undefined>();
	const groups =
		schema.layout.type === 'tabbed'
			? schema.layout.tabs.flatMap((t) => t.groups)
			: schema.layout.groups;
	for (const group of groups) {
		for (const item of group.items as LayoutItem[]) {
			if (item.type === 'output' && item.widgetType === 'dynamicValueList') {
				layoutTargets.set(item.paramId, item.config?.targetInputId);
			}
		}
	}

	for (const output of dynamicOutputs) {
		const target = layoutTargets.get(output.id) ?? output.targetInputId;
		if (!target) {
			issues.push({
				outputId: output.id,
				message: `Dynamic value list output "${output.nickname}" has no target input selected.`
			});
		} else if (!dynamicInputIds.has(target)) {
			issues.push({
				outputId: output.id,
				message: `Dynamic value list output "${output.nickname}" targets an input that no longer exists or is not a dynamic value list.`
			});
		}
	}

	return issues;
}

const EQUALITY_OPERATORS = [
	{ value: 'equals', label: 'equals' },
	{ value: 'notEquals', label: 'not equals' }
];

const ALL_OPERATORS = [
	...EQUALITY_OPERATORS,
	{ value: 'greaterThan', label: '>' },
	{ value: 'lessThan', label: '<' },
	{ value: 'greaterThanOrEqual', label: '>=' },
	{ value: 'lessThanOrEqual', label: '<=' },
	{ value: 'in', label: 'in' },
	{ value: 'notIn', label: 'not in' },
	{ value: 'between', label: 'between' }
];

export function getOperatorsForType(paramType?: ParamType): { value: string; label: string }[] {
	switch (paramType) {
		case 'number':
		case 'integer':
			return [
				...EQUALITY_OPERATORS,
				{ value: 'greaterThan', label: '>' },
				{ value: 'lessThan', label: '<' },
				{ value: 'greaterThanOrEqual', label: '>=' },
				{ value: 'lessThanOrEqual', label: '<=' },
				{ value: 'between', label: 'between' }
			];

		case 'valueList':
		case 'dynamicValueList':
			return [
				...EQUALITY_OPERATORS,
				{ value: 'in', label: 'in' },
				{ value: 'notIn', label: 'not in' },
				{ value: 'contains', label: 'contains' },
				{ value: 'containsAny', label: 'contains any of' },
				{ value: 'isEmpty', label: 'is empty' },
				{ value: 'isNotEmpty', label: 'is not empty' }
			];

		case 'text':
			return [
				...EQUALITY_OPERATORS,
				{ value: 'in', label: 'in' },
				{ value: 'notIn', label: 'not in' },
				{ value: 'matches', label: 'matches (regex)' }
			];

		case 'boolean':
			return EQUALITY_OPERATORS;

		// The form holds no value for a geometry input, so a rule has nothing to compare.
		case 'geometry':
		case 'point':
		case 'line':
		case 'plane':
			return [];

		case 'file':
		case 'color':
		case 'generic':
		case undefined:
			return ALL_OPERATORS;

		default: {
			// A newer plugin can report a type this build doesn't know.
			const _unhandled: never = paramType;
			return ALL_OPERATORS;
		}
	}
}
