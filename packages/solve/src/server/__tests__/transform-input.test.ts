import { describe, it, expect } from 'vitest';
import type { DataTree } from '@selvajs/compute/grasshopper';
import type { SchemaInput, UISchema } from '@selvajs/schemas';
import {
	buildSolveInputTree,
	postedServerSourcedIds,
	solveInputsFromSchema
} from '../transform-input.js';

type Input = SchemaInput & { minimum?: number; maximum?: number };

function input(partial: Partial<Input>): Input {
	return { id: 'id-1', nickname: 'Param', paramType: 'text', ...partial } as Input;
}

/** The items of the one tree built from `input` and `value`, or `undefined` when it is empty. */
function itemsOf(partial: Partial<Input>, value?: unknown): unknown[] | undefined {
	const trees = buildSolveInputTree([input(partial)], value === undefined ? {} : { 'id-1': value });
	expect(trees).toHaveLength(1);
	return trees[0].InnerTree['{0}']?.map((item) => item.data);
}

describe('buildSolveInputTree', () => {
	it('names each tree by the input nickname', () => {
		const trees: DataTree[] = buildSolveInputTree(
			[input({ id: 'a', nickname: 'Width' }), input({ id: 'b', nickname: 'Label' })],
			{ a: 'x', b: 'y' }
		);
		expect(trees.map((t) => t.ParamName)).toEqual(['Width', 'Label']);
	});

	it('solves an input without a paramType on its default, never on the posted value', () => {
		expect(itemsOf({ paramType: undefined, default: 'd' }, 'posted')).toEqual(['d']);
		expect(itemsOf({ paramType: undefined }, 'posted')).toBeUndefined();
	});

	// Rhino.Compute keeps the document open and only sets the inputs a request names, so an
	// input left out would solve on the value the last caller sent.
	it('names an input that has no value, with an empty tree', () => {
		const inputs = [
			input({ id: 'g', nickname: 'Outline', paramType: 'geometry' }),
			input({ id: 't', nickname: 'Label' })
		];
		const names = (values: Record<string, unknown>) =>
			buildSolveInputTree(inputs, values).map((tree) => [
				tree.ParamName,
				Object.values(tree.InnerTree).flat().length
			]);
		expect(names({ g: { archive3dm: 70 }, t: 'first caller' })).toEqual([
			['Outline', 1],
			['Label', 1]
		]);
		expect(names({ t: 'second caller' })).toEqual([
			['Outline', 0],
			['Label', 1]
		]);
	});

	it('lets the value win over the schema default', () => {
		expect(itemsOf({ paramType: 'number', default: 1, minimum: 0, maximum: 10 }, 7)).toEqual([7]);
	});

	it('falls back to the schema default when no value is supplied', () => {
		expect(itemsOf({ paramType: 'number', default: 3 })).toEqual([3]);
	});

	it('keeps an explicit false over a true default', () => {
		expect(itemsOf({ paramType: 'boolean', default: true }, false)).toEqual([false]);
	});

	it('clamps a number to its minimum and maximum', () => {
		expect(itemsOf({ paramType: 'number', minimum: 0, maximum: 10 }, 50)).toEqual([10]);
	});

	it('reads only the values map itself, not what it inherits', () => {
		const [tree] = buildSolveInputTree(
			[input({ id: 'constructor', paramType: 'text', default: 'd' })],
			{}
		);
		expect(tree.InnerTree['{0}'].map((item) => item.data)).toEqual(['d']);
	});
});

describe('solveInputsFromSchema', () => {
	function schema(items: unknown[], inputs: Input[]): UISchema {
		return {
			inputs,
			outputs: [],
			layout: { type: 'flat', groups: [{ items }] }
		} as unknown as UISchema;
	}

	const number = (id: string, config?: Record<string, unknown>) => ({
		type: 'input',
		widgetType: 'number',
		paramId: id,
		...(config ? { config } : {})
	});

	it('adds the bounds a number widget declares, which `schema.inputs` does not carry', () => {
		const inputs = solveInputsFromSchema(
			schema([number('w', { minimum: 1, maximum: 100 })], [input({ id: 'w', paramType: 'number' })])
		);
		expect(inputs[0]).toMatchObject({ id: 'w', minimum: 1, maximum: 100 });
	});

	it('so a forged value clamps', () => {
		const inputs = solveInputsFromSchema(
			schema([number('w', { maximum: 100 })], [input({ id: 'w', paramType: 'number' })])
		);
		const [tree] = buildSolveInputTree(inputs, { w: 1e9 });
		expect(tree.InnerTree['{0}'][0].data).toBe(100);
	});

	it('leaves an input without a number widget as it was', () => {
		const text = input({ id: 't' });
		const inputs = solveInputsFromSchema(
			schema([{ type: 'input', widgetType: 'text', paramId: 't', config: { minimum: 1 } }], [text])
		);
		expect(inputs[0]).toBe(text);
	});

	it('ignores layout items that are not inputs', () => {
		const a = input({ id: 'a' });
		expect(solveInputsFromSchema(schema([{ type: 'output', paramId: 'a' }], [a]))).toEqual([a]);
	});
});

// Only the host fills a `server` input, and an author marks one to keep it out of the caller's
// hands: a posted value must neither reach the tree nor pass unremarked.
describe('a server-sourced input', () => {
	const sourced = solveInputsFromSchema({
		inputs: [input({ id: 'srv', default: 'from-schema' }), input({ id: 'free', nickname: 'Free' })],
		outputs: [],
		layout: {
			type: 'flat',
			groups: [
				{
					items: [
						{ type: 'input', widgetType: 'text', paramId: 'srv', source: { kind: 'server' } },
						{ type: 'input', widgetType: 'text', paramId: 'free', source: { kind: 'client' } }
					]
				}
			]
		}
	} as unknown as UISchema);

	it('solves with its schema default whatever the caller posts', () => {
		const [tree] = buildSolveInputTree(sourced, { srv: 'forged' });
		expect(tree.InnerTree['{0}'].map((item) => item.data)).toEqual(['from-schema']);
	});

	it('takes the bound value over the default, and never the posted one', () => {
		const [tree] = buildSolveInputTree(sourced, { srv: 'forged' }, { srv: 'resolved' });
		expect(tree.InnerTree['{0}'].map((item) => item.data)).toEqual(['resolved']);
	});

	it('ignores a bound value for an input that is not server-sourced', () => {
		const [, free] = buildSolveInputTree(sourced, { free: 'typed' }, { free: 'bound' });
		expect(free.InnerTree['{0}'].map((item) => item.data)).toEqual(['typed']);
	});

	it('is named when posted, so the host can refuse the request', () => {
		expect(postedServerSourcedIds(sourced, { srv: null, free: 'x' })).toEqual(['srv']);
		expect(postedServerSourcedIds(sourced, { free: 'x' })).toEqual([]);
	});
});
