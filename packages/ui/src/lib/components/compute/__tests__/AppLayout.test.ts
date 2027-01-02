import { render } from 'svelte/server';
import type { ComponentProps } from 'svelte';
import { describe, expect, it } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import AppLayout from '../AppLayout.svelte';

// Rendered as a server would: no DOM, and effects never run, so this is the first paint.
const schema = (instanceSolve: boolean) =>
	({
		id: 'test',
		name: 'Test',
		instanceSolve,
		inputs: [{ id: 'w', nickname: 'W', paramType: 'number', default: 1 }],
		outputs: [],
		layout: {
			type: 'tabbed',
			tabs: [
				{
					id: 't',
					label: 'Size',
					groups: [
						{
							id: 'g',
							label: 'Box',
							items: [
								{
									id: 'i',
									type: 'input',
									paramId: 'w',
									displayName: 'Width',
									widgetType: 'numberInput',
									config: {}
								}
							]
						}
					]
				}
			]
		}
	}) as unknown as UISchema;

const html = (props: Partial<ComponentProps<typeof AppLayout>> = {}) =>
	render(AppLayout, {
		props: {
			schema: schema(false),
			showViewer: true,
			isSolving: false,
			values: { w: 1 },
			onValueChange: () => {},
			...props
		}
	}).body;

/** What the big button in the footer says, without its icon and its Esc hint. */
function buttonLabel(body: string) {
	// Attributes are matched whole: a Tailwind class can contain a `>`.
	const buttons = body.matchAll(/<button((?:\s[\w-]+(?:="[^"]*")?)*)\s*>(.*?)<\/button>/gs);
	const [, , content] = [...buttons].find(([, attributes]) => attributes.includes('aria-busy'))!;
	return content
		.replace(/<(svg|kbd).*?<\/\1>/gs, '')
		.replace(/<[^>]*>/g, '')
		.trim();
}

describe('AppLayout', () => {
	it('draws the viewer only when the host asks for it, with the meshes it got', () => {
		expect(html({ meshes: [{}, {}] })).toContain('data-mesh-count="2"');
		expect(html({ showViewer: false })).not.toContain('viewer-canvas');
	});
});

describe('the calculate button', () => {
	it.each([
		['Up to date', {}],
		['Calculate', { hasPendingChanges: true }],
		['Press to calculate', { hasPendingChanges: true, hasNeverSolved: true }],
		['Solving...', { hasPendingChanges: true, isSolving: true }],
		['Reading values', { hasPendingChanges: true, solveHold: 'Reading values' }]
	])('reads "%s"', (label, props) => {
		expect(buttonLabel(html(props))).toBe(label);
	});

	it('gives way to the solve status when the definition solves on every change', () => {
		const auto = { schema: schema(true) };
		expect(html(auto)).toContain('data-state="idle"');
		expect(html({ ...auto, isSolving: true, showSolvingIndicator: true })).toContain(
			'data-state="work"'
		);
	});
});
