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
		inputs: [],
		outputs: [],
		layout: { type: 'tabbed', tabs: [{ id: 't', label: 'Size', groups: [] }] }
	}) as unknown as UISchema;

const html = (props: Partial<ComponentProps<typeof AppLayout>> = {}) =>
	render(AppLayout, {
		props: {
			schema: schema(false),
			showViewer: true,
			isSolving: false,
			values: {},
			onValueChange: () => {},
			...props
		}
	}).body;

describe('AppLayout', () => {
	it('draws the viewer only when the host asks for it, with the meshes it got', () => {
		expect(html({ meshes: [{}, {}] })).toContain('data-mesh-count="2"');
		expect(html({ showViewer: false })).not.toContain('viewer-canvas');
	});
});
