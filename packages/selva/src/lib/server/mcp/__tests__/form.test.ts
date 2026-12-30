import { describe, expect, it } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import { formText, resolveValues, viewInputs, type describeInputs } from '../form.js';

type Described = ReturnType<typeof describeInputs>[number];

const input = (id: string, label: string, options?: Record<string, string>): Described =>
	({
		input: { id, nickname: label },
		label,
		item: options
			? { type: 'input', paramId: id, widgetType: 'dropdown', config: { options } }
			: undefined
	}) as unknown as Described;

const lists = {
	id: 's',
	name: 'Shelf',
	schemaVersion: '2.24.0',
	inputs: [
		{ id: 'w', nickname: 'Width', paramType: 'number', inputStructure: 'item', atMost: 1 },
		{ id: 'g', nickname: 'Gaps', paramType: 'number', inputStructure: 'list', atMost: 4 },
		{ id: 'n', nickname: 'Notes', paramType: 'text', inputStructure: 'tree', atMost: 1 },
		{
			id: 'p',
			nickname: 'Parts',
			paramType: 'valueList',
			inputStructure: 'list',
			atMost: 2147483647
		}
	],
	outputs: [],
	layout: {
		type: 'flat',
		groups: [
			{
				id: 'g0',
				label: 'Main',
				items: [
					{
						id: 'li-p',
						type: 'input',
						paramId: 'p',
						widgetType: 'dropdown',
						config: { displayAs: 'checklist', options: { Back: 'back', Feet: 'feet' } }
					}
				]
			}
		]
	}
} as unknown as UISchema;

describe('list and tree inputs', () => {
	it('says what each input takes', () => {
		const text = formText(lists).join('\n');
		expect(text).toContain('"Width" (id w): number\n');
		expect(text).toContain('"Gaps" (id g): number, takes a list of up to 4');
		expect(text).toContain('"Notes" (id n): text, takes a data tree');
		expect(text).toContain('"Parts" (id p): valueList, takes a list, one of: "Back", "Feet"');
	});

	it('keeps them in the view, holding a single value', () => {
		const shown = viewInputs(lists, { Gaps: [3], Parts: ['feet'] });
		expect(shown.map((i) => [i.name, i.kind, i.value])).toEqual([
			['Width', 'number', undefined],
			['Gaps', 'number', 3],
			['Notes', 'text', undefined],
			['Parts', 'choice', 'Feet']
		]);
	});

	it('leaves out a number list holding several values, which one control would cut to one', () => {
		const names = viewInputs(lists, { Gaps: [3, 4], Parts: ['back', 'feet'] }).map((i) => i.name);
		expect(names).toEqual(['Width', 'Notes', 'Parts']);
	});
});

describe('resolveValues', () => {
	it('maps a dropdown label to its value, and leaves other strings alone', () => {
		const described = [input('a', 'Shape', { Round: 'r', Square: 's' })];
		expect(resolveValues(described, { Shape: 'Round' })).toEqual({ a: 'r' });
		expect(resolveValues(described, { Shape: 'constructor' })).toEqual({ a: 'constructor' });
		expect(resolveValues(described, { Shape: 'toString' })).toEqual({ a: 'toString' });
	});

	it('refuses a label two inputs share, and takes their ids', () => {
		const described = [input('a', 'Width'), input('b', 'Width')];
		expect(() => resolveValues(described, { Width: 3 })).toThrow(/more than one input.*a, b/);
		expect(resolveValues(described, { b: 3 })).toEqual({ b: 3 });
	});
});
