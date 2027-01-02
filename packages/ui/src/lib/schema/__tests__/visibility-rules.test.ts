import { describe, expect, it } from 'vitest';
import {
	evaluateRule,
	evaluateVisibility,
	evaluateGroupVisibility,
	buildVisibilityMap,
	hasVisibleItems,
	hiddenInputDefaults,
	isTabVisible,
	itemKey,
	visibleInputItems
} from '../visibility-rules';
import type {
	GroupVisibilityCondition,
	LayoutItem,
	TabConfig,
	UISchema,
	VisibilityRule
} from '@selvajs/schemas';

// These tests pin the non-obvious branches: operator edge cases that are easy to
// break in a refactor, and the action/short-circuit precedence in evaluateVisibility.
// Trivial passthroughs (equals true === true) are omitted on purpose.

// `operator` is widened to string so tests can exercise the unknown-operator path.
function rule(partial: {
	operator: string;
	paramId: string;
	value?: unknown;
	values?: unknown[];
}): VisibilityRule {
	return partial as unknown as VisibilityRule;
}

describe('evaluateRule — operator edge cases', () => {
	it('between requires exactly two values and is inclusive', () => {
		const r = rule({ operator: 'between', paramId: 'x', values: [10, 20] });
		expect(evaluateRule(r, { x: 10 })).toBe(true);
		expect(evaluateRule(r, { x: 20 })).toBe(true);
		expect(evaluateRule(r, { x: 21 })).toBe(false);
		// Wrong arity must fail closed, not throw or pass.
		expect(evaluateRule(rule({ operator: 'between', paramId: 'x', values: [10] }), { x: 15 })).toBe(
			false
		);
	});

	it('matches returns false for an invalid regex instead of throwing', () => {
		const r = rule({ operator: 'matches', paramId: 'x', value: '(' });
		expect(evaluateRule(r, { x: 'anything' })).toBe(false);
	});

	it('contains / containsAny coerce scalars and arrays through toStringArray', () => {
		expect(evaluateRule(rule({ operator: 'contains', paramId: 'x', value: '5' }), { x: 5 })).toBe(
			true
		);
		expect(
			evaluateRule(rule({ operator: 'containsAny', paramId: 'x', values: ['a', 'b'] }), {
				x: ['b', 'c']
			})
		).toBe(true);
	});

	it('isEmpty treats empty string, null, and [] as empty but not a non-empty value', () => {
		const empty = rule({ operator: 'isEmpty', paramId: 'x' });
		expect(evaluateRule(empty, { x: '' })).toBe(true);
		expect(evaluateRule(empty, { x: null })).toBe(true);
		expect(evaluateRule(empty, { x: [] })).toBe(true);
		expect(evaluateRule(empty, { x: '0' })).toBe(false);
	});

	it('unknown operator fails closed', () => {
		expect(evaluateRule(rule({ operator: 'definitelyNotAnOp', paramId: 'x' }), { x: 1 })).toBe(
			false
		);
	});
});

describe('evaluateVisibility — action & short-circuit precedence', () => {
	const condition = {
		rules: [{ operator: 'equals', paramId: 'mode', value: 'advanced' }],
		mode: 'all'
	};

	it('explicit visible:false beats any visibility condition', () => {
		const item = {
			type: 'input',
			paramId: 'p',
			visible: false,
			visibilityCondition: { ...condition, action: 'show' }
		} as unknown as LayoutItem;
		// Condition is met, but visible:false wins.
		expect(evaluateVisibility(item, { mode: 'advanced' })).toEqual({
			visible: false,
			disabled: false
		});
	});

	it('hide action inverts visibility and only carries defaultValue', () => {
		const item = {
			type: 'input',
			paramId: 'p',
			visibilityCondition: { ...condition, action: 'hide', defaultValue: 7 }
		} as unknown as LayoutItem;
		expect(evaluateVisibility(item, { mode: 'advanced' })).toEqual({
			visible: false,
			disabled: false,
			defaultValue: 7
		});
		expect(evaluateVisibility(item, { mode: 'basic' }).visible).toBe(true);
	});

	it('disable action keeps item visible and only applies defaultValue when the condition is met', () => {
		const item = {
			type: 'input',
			paramId: 'p',
			visibilityCondition: { ...condition, action: 'disable', defaultValue: 'X' }
		} as unknown as LayoutItem;
		expect(evaluateVisibility(item, { mode: 'advanced' })).toEqual({
			visible: true,
			disabled: true,
			defaultValue: 'X'
		});
		expect(evaluateVisibility(item, { mode: 'basic' })).toEqual({
			visible: true,
			disabled: false,
			defaultValue: undefined
		});
	});

	it('item without a condition is visible and enabled', () => {
		const item = { type: 'input', paramId: 'p' } as unknown as LayoutItem;
		expect(evaluateVisibility(item, {})).toEqual({ visible: true, disabled: false });
	});
});

describe('buildVisibilityMap', () => {
	const cond = {
		rules: [{ operator: 'equals', paramId: 'mode', value: 'advanced' }],
		mode: 'all'
	};

	it('keys each item by paramId (inputs/outputs) or id (linebreak) and matches evaluateVisibility', () => {
		const items = [
			{ type: 'input', paramId: 'a' },
			{ type: 'linebreak', id: 'lb1' },
			{
				type: 'input',
				paramId: 'b',
				visibilityCondition: { ...cond, action: 'show' }
			}
		] as unknown as LayoutItem[];
		const values = { mode: 'basic' };

		const map = buildVisibilityMap(items, values);
		expect(map.a).toEqual(evaluateVisibility(items[0], values));
		expect(map.lb1).toEqual(evaluateVisibility(items[1], values));
		// 'b' shows only when mode === 'advanced'; here it's hidden.
		expect(map.b.visible).toBe(false);
		expect(map.b).toEqual(evaluateVisibility(items[2], values));
	});

	it('itemKey returns paramId for controls and id for linebreaks', () => {
		expect(itemKey({ type: 'input', paramId: 'p1' } as unknown as LayoutItem)).toBe('p1');
		expect(itemKey({ type: 'linebreak', id: 'lb' } as unknown as LayoutItem)).toBe('lb');
	});
});

describe('evaluateGroupVisibility', () => {
	it('hide action inverts, show is the default, no condition means visible', () => {
		const cond = (action?: string): { visibilityCondition: GroupVisibilityCondition } => ({
			visibilityCondition: {
				action,
				mode: 'all',
				rules: [{ operator: 'equals', paramId: 'show', value: true }]
			} as unknown as GroupVisibilityCondition
		});
		expect(evaluateGroupVisibility(cond('hide'), { show: true })).toBe(false);
		expect(evaluateGroupVisibility(cond('show'), { show: true })).toBe(true);
		expect(evaluateGroupVisibility(cond(), { show: true })).toBe(true);
		expect(evaluateGroupVisibility({}, {})).toBe(true);
	});

	it('hides a group whose every item is hidden, even when its own condition passes', () => {
		const items = [
			{
				type: 'input',
				paramId: 'a',
				visibilityCondition: {
					action: 'show',
					mode: 'all',
					rules: [{ operator: 'equals', paramId: 'mode', value: 'advanced' }]
				}
			},
			{ type: 'input', paramId: 'b', visible: false }
		] as unknown as LayoutItem[];

		expect(evaluateGroupVisibility({ items }, { mode: 'basic' })).toBe(false);
		expect(evaluateGroupVisibility({ items }, { mode: 'advanced' })).toBe(true);
	});

	it('a group of linebreaks only is empty', () => {
		const items = [{ type: 'linebreak', id: 'lb' }] as unknown as LayoutItem[];
		expect(evaluateGroupVisibility({ items }, {})).toBe(false);
	});

	it('an empty items array hides the group', () => {
		expect(evaluateGroupVisibility({ items: [] }, {})).toBe(false);
	});
});

describe('hasVisibleItems', () => {
	it('ignores linebreaks and respects per-item conditions', () => {
		const visible = [{ type: 'output', paramId: 'o' }] as unknown as LayoutItem[];
		const separators = [{ type: 'linebreak', id: 'lb' }] as unknown as LayoutItem[];

		expect(hasVisibleItems(visible, {})).toBe(true);
		expect(hasVisibleItems([...separators, ...visible], {})).toBe(true);
		expect(hasVisibleItems(separators, {})).toBe(false);
	});
});

describe('isTabVisible', () => {
	const shownItem = [{ type: 'output', paramId: 'o' }] as unknown as LayoutItem[];
	const hiddenItem = [{ type: 'input', paramId: 'i', visible: false }] as unknown as LayoutItem[];
	const tab = (partial: Partial<TabConfig>): TabConfig =>
		({ id: 't', label: 'T', groups: [], ...partial }) as TabConfig;

	it('visible: false hides a tab that has visible items', () => {
		const groups = [{ id: 'g', label: 'G', items: shownItem }];
		expect(isTabVisible(tab({ groups }), {})).toBe(true);
		expect(isTabVisible(tab({ groups, visible: false }), {})).toBe(false);
	});

	it('hides a tab whose groups are all hidden or empty', () => {
		expect(isTabVisible(tab({}), {})).toBe(false);
		expect(
			isTabVisible(
				tab({
					groups: [
						{ id: 'a', label: 'A', items: hiddenItem },
						{ id: 'b', label: 'B', items: [] }
					]
				}),
				{}
			)
		).toBe(false);
	});
});

describe('outputs that draw nothing', () => {
	const output = (widgetType: string) =>
		({ type: 'output', paramId: 'o', widgetType }) as unknown as LayoutItem;
	const image = { fileName: 'plan', fileType: '.png', data: 'AAAA', isBase64Encoded: true };

	it('an image output is hidden until a solve returns a file, then shown', () => {
		expect(evaluateVisibility(output('image'), { o: null }).visible).toBe(false);
		expect(evaluateVisibility(output('image'), { o: [] }).visible).toBe(false);
		expect(evaluateVisibility(output('image'), { o: image }).visible).toBe(true);
		expect(evaluateVisibility(output('image'), { o: [image] }).visible).toBe(true);
	});

	it('a chart output is hidden until it has data; other outputs show their own placeholder', () => {
		expect(evaluateVisibility(output('chart'), { o: '' }).visible).toBe(false);
		expect(evaluateVisibility(output('chart'), { o: '{"data":[]}' }).visible).toBe(true);
		expect(evaluateVisibility(output('text'), { o: null }).visible).toBe(true);
	});

	it('a dynamic value list output never draws', () => {
		expect(evaluateVisibility(output('dynamicValueList'), { o: ['a'] }).visible).toBe(false);
	});

	it('a tab holding only a pending preview hides, so its pane closes until the image lands', () => {
		const tab = {
			id: 't',
			label: 'Preview',
			groups: [{ id: 'g', label: 'G', items: [output('image')] }]
		} as unknown as TabConfig;
		expect(isTabVisible(tab, { o: null })).toBe(false);
		expect(isTabVisible(tab, { o: [image] })).toBe(true);
	});
});

describe('visibleInputItems', () => {
	const input = (paramId: string, extra: Record<string, unknown> = {}) =>
		({
			type: 'input',
			id: paramId,
			paramId,
			widgetType: 'number',
			...extra
		}) as unknown as LayoutItem;
	const when = (paramId: string, value: unknown) => ({
		mode: 'all',
		rules: [{ paramId, operator: 'equals', value }]
	});
	const schema = (layout: unknown) => ({ layout }) as unknown as UISchema;

	it('keeps the inputs the form shows: their own condition, their group, their tab', () => {
		const tabbed = schema({
			type: 'tabbed',
			tabs: [
				{
					id: 't1',
					label: 'Form',
					groups: [
						{
							id: 'g1',
							label: 'G1',
							items: [
								input('caps'),
								input('capLength', { visibilityCondition: when('caps', true) }),
								{ type: 'output', paramId: 'o', widgetType: 'text' }
							]
						},
						{
							id: 'g2',
							label: 'G2',
							visibilityCondition: when('caps', true),
							items: [input('capAngle')]
						}
					]
				},
				{ id: 't2', label: 'Hidden', visible: false, groups: [{ id: 'g3', items: [input('x')] }] }
			]
		});
		const ids = (values: Record<string, unknown>) =>
			visibleInputItems(tabbed, values).map((i) => i.paramId);

		expect(ids({ caps: false })).toEqual(['caps']);
		expect(ids({ caps: true })).toEqual(['caps', 'capLength', 'capAngle']);
	});

	it('walks a flat layout, and answers nothing without one', () => {
		const flat = schema({ type: 'flat', groups: [{ id: 'g', items: [input('a')] }] });
		expect(visibleInputItems(flat, {}).map((i) => i.paramId)).toEqual(['a']);
		expect(visibleInputItems(schema(undefined), {})).toEqual([]);
	});
});

describe('hiddenInputDefaults', () => {
	const hideUnless = (paramId: string, value: unknown, defaultValue: unknown) => ({
		action: 'hide',
		mode: 'all',
		defaultValue,
		rules: [{ paramId, operator: 'notEquals', value }]
	});
	const form = (items: unknown[]) =>
		({
			inputs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
			outputs: [],
			layout: { type: 'tabbed', tabs: [{ groups: [{ items }] }] }
		}) as unknown as UISchema;
	const item = (paramId: string, visibilityCondition?: unknown) => ({
		type: 'input',
		paramId,
		visibilityCondition
	});

	it('resets an input its rule hides, and leaves a visible one alone', () => {
		const schema = form([item('a'), item('b', hideUnless('a', 'on', 0))]);
		expect(hiddenInputDefaults(schema, { a: 'off', b: 7 })).toEqual({ b: 0 });
		expect(hiddenInputDefaults(schema, { a: 'on', b: 7 })).toEqual({});
		expect(hiddenInputDefaults(schema, { a: 'off', b: 0 })).toEqual({});
	});

	it('follows a reset that hides the next input', () => {
		const schema = form([
			item('c', hideUnless('b', 7, 'none')),
			item('b', hideUnless('a', 'on', 0))
		]);
		expect(hiddenInputDefaults(schema, { a: 'off', b: 7, c: 'x' })).toEqual({ b: 0, c: 'none' });
	});

	it('stops on rules that undo each other', () => {
		const schema = form([item('a', hideUnless('b', 1, 0)), item('b', hideUnless('a', 1, 0))]);
		expect(hiddenInputDefaults(schema, { a: 1, b: 2 })).toEqual({ a: 0, b: 0 });
	});
});
