import type {
	InputLayoutItem,
	LayoutItem,
	OutputLayoutItem,
	VisibilityRule,
	VisibilityCondition,
	GroupVisibilityCondition,
	TabConfig,
	UISchema
} from '@selvajs/schemas';
import { getInputItems } from '@selvajs/schemas';
import { isFileData } from '../utils/file-download';

export interface VisibilityResult {
	visible: boolean;
	disabled: boolean;
	defaultValue?: unknown;
}

type RuleOperatorFn = (a: unknown, b: unknown, values?: unknown[]) => boolean;

const toStringArray = (value: unknown): string[] => {
	if (Array.isArray(value)) return value.map(String);
	if (value === undefined || value === null || value === '') return [];
	return [String(value)];
};

const RULE_OPERATORS: Record<string, RuleOperatorFn> = {
	equals: (a, b) => a === b,
	notEquals: (a, b) => a !== b,
	greaterThan: (a, b) => Number(a) > Number(b),
	lessThan: (a, b) => Number(a) < Number(b),
	greaterThanOrEqual: (a, b) => Number(a) >= Number(b),
	lessThanOrEqual: (a, b) => Number(a) <= Number(b),
	between: (a, _, vals) =>
		vals?.length === 2 && Number(a) >= Number(vals[0]) && Number(a) <= Number(vals[1]),
	in: (a, _, vals) => vals?.includes(String(a)) ?? false,
	notIn: (a, _, vals) => !(vals?.includes(String(a)) ?? false),
	matches: (a, b) => {
		try {
			return new RegExp(String(b)).test(String(a));
		} catch {
			return false;
		}
	},
	contains: (a, b) => toStringArray(a).includes(String(b)),
	containsAny: (a, _, vals) => {
		const arr = toStringArray(a);
		return vals?.some((v) => arr.includes(String(v))) ?? false;
	},
	isEmpty: (a) => toStringArray(a).length === 0,
	isNotEmpty: (a) => toStringArray(a).length > 0
};

export function evaluateRule(rule: VisibilityRule, values: Record<string, unknown>): boolean {
	const fn = RULE_OPERATORS[rule.operator];
	return fn ? fn(values[rule.paramId], rule.value, rule.values) : false;
}

export function evaluateCondition(
	condition: VisibilityCondition | GroupVisibilityCondition,
	values: Record<string, unknown>
): boolean {
	const results = condition.rules.map((rule) => evaluateRule(rule, values));
	return condition.mode === 'any' ? results.some(Boolean) : results.every(Boolean);
}

type ActionFn = (met: boolean, defaultValue?: unknown) => VisibilityResult;

const ACTIONS: Record<string, ActionFn> = {
	show: (met) => ({ visible: met, disabled: false }),
	hide: (met, dv) => ({ visible: !met, disabled: false, defaultValue: dv }),
	disable: (met, dv) => ({ visible: true, disabled: met, defaultValue: met ? dv : undefined })
};

export function evaluateVisibility(
	item: LayoutItem,
	values: Record<string, unknown>
): VisibilityResult {
	if (item.type === 'linebreak') return { visible: true, disabled: false };
	if ('visible' in item && item.visible === false) {
		return { visible: false, disabled: false };
	}
	if (item.type === 'output' && drawsNothing(item, values[item.paramId])) {
		return { visible: false, disabled: false };
	}
	if (!item.visibilityCondition?.rules) return { visible: true, disabled: false };

	const { action = 'show', defaultValue } = item.visibilityCondition;
	const met = evaluateCondition(item.visibilityCondition, values);
	const actionFn = ACTIONS[action] ?? ACTIONS.show;

	return actionFn(met, defaultValue);
}

/**
 * An image or chart output has nothing to draw until a solve returns its data, and an empty
 * preview box would hold its group, tab and pane open; it counts as hidden until then. A dynamic
 * value list output never draws: it only feeds the options of an input.
 */
function drawsNothing(item: OutputLayoutItem, value: unknown): boolean {
	switch (item.widgetType) {
		case 'image':
			return !(Array.isArray(value) ? value.some(isFileData) : isFileData(value));
		case 'chart':
			return value === undefined || value === null || value === '';
		case 'dynamicValueList':
			return true;
		default:
			return false;
	}
}

/** Must stay identical to the key the renderers use in their `{#each}` blocks. */
export function itemKey(item: LayoutItem): string {
	return item.type === 'linebreak' ? item.id : item.paramId;
}

/**
 * Evaluates each item once per render. Callers that touch the same item several times
 * (column layout, then cell render, then the default-value sweep) read this map instead of
 * re-evaluating, so they can't disagree about what's visible mid-render.
 */
export function buildVisibilityMap(
	items: LayoutItem[],
	values: Record<string, unknown>
): Record<string, VisibilityResult> {
	const map: Record<string, VisibilityResult> = {};
	for (const item of items) {
		map[itemKey(item)] = evaluateVisibility(item, values);
	}
	return map;
}

/**
 * The defaults hidden and disabled inputs go back to, for the ones not at theirs yet. Such an
 * input still solves, so without this the value last set while it was visible keeps feeding the
 * definition.
 */
export function hiddenInputDefaults(
	schema: UISchema,
	values: Record<string, unknown>
): Record<string, unknown> {
	const inputIds = new Set(schema.inputs.map((input) => input.id));
	const items = getInputItems(schema).filter((item) => inputIds.has(item.paramId));
	const updates: Record<string, unknown> = {};
	// One reset can hide the next input. Rules can also chase each other in a circle, so stop
	// after as many passes as a chain could need.
	for (let pass = 0; pass < items.length; pass++) {
		const current = { ...values, ...updates };
		let changed = false;
		for (const item of items) {
			const { visible, disabled, defaultValue } = evaluateVisibility(item, current);
			if (defaultValue === undefined || (visible && !disabled)) continue;
			if (current[item.paramId] === defaultValue) continue;
			updates[item.paramId] = defaultValue;
			changed = true;
		}
		if (!changed) break;
	}
	return updates;
}

export function evaluateGroupVisibility(
	group: { visibilityCondition?: GroupVisibilityCondition; items?: LayoutItem[] },
	values: Record<string, unknown>
): boolean {
	if (group.items && !hasVisibleItems(group.items, values)) return false;
	if (!group.visibilityCondition?.rules) return true;

	const { action = 'show' } = group.visibilityCondition;
	const met = evaluateCondition(group.visibilityCondition, values);

	return action === 'hide' ? !met : met;
}

export function isTabVisible(tab: TabConfig, values: Record<string, unknown>): boolean {
	return (
		tab.visible !== false && tab.groups.some((group) => evaluateGroupVisibility(group, values))
	);
}

/**
 * The input items the form shows for these values: each passes its own condition, inside a
 * shown group and, when tabbed, a shown tab. For a host that repeats the form back, such as a
 * summary before a commit, without re-deriving the renderer's rules.
 */
export function visibleInputItems(
	schema: UISchema,
	values: Record<string, unknown>
): InputLayoutItem[] {
	const layout = schema?.layout;
	const groups =
		layout?.type === 'tabbed'
			? (layout.tabs ?? []).filter((t) => isTabVisible(t, values)).flatMap((t) => t.groups ?? [])
			: layout?.type === 'flat'
				? (layout.groups ?? [])
				: [];
	return groups
		.filter((g) => evaluateGroupVisibility(g, values))
		.flatMap((g) => g.items ?? [])
		.filter(
			(i): i is InputLayoutItem => i.type === 'input' && evaluateVisibility(i, values).visible
		);
}

/**
 * A linebreak is always "visible" but renders as a divider only, so a group left with
 * nothing but separators counts as empty.
 */
export function hasVisibleItems(items: LayoutItem[], values: Record<string, unknown>): boolean {
	return items.some(
		(item) => item.type !== 'linebreak' && evaluateVisibility(item, values).visible
	);
}
