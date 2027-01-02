import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import { createFakeSource } from '#lib/schema-source/fake-source.js';
import type { PreviewSolveDriver } from '#lib/schema-source/schema-source.js';
import type { WsInitialDataMessage } from '#lib/websocket/websocket.svelte.js';
import { usePreviewState } from '../usePreviewState.svelte';

// Reads the page URL through SvelteKit; a source passed in leaves nothing to read.
vi.mock('#lib/utils/session.js', () => ({}));
vi.mock('#lib/schema-source/grasshopper-source.js', () => ({}));

const schema = {
	id: 'test',
	name: 'Test',
	inputs: [{ id: 'a', nickname: 'A', paramType: 'text', default: 'x' }],
	outputs: [],
	layout: { type: 'tabbed', tabs: [] }
} as unknown as UISchema;

const initialData = (values: Record<string, unknown> = {}) =>
	({
		type: 'initialData',
		sessionId: 's1',
		schema,
		currentValues: values
	}) as unknown as WsInitialDataMessage;

let destroy = () => {};
afterEach(() => destroy());

/** The page's hook, with a list of what one effect read from it on each run. */
async function open<T>(read: (preview: ReturnType<typeof usePreviewState>) => T) {
	const fake = createFakeSource();
	// As the socket store does it: the flag is reactive, and no one notifies the session.
	let solving = $state(false);
	const source = {
		...fake,
		makeSolveDriver: (...args: Parameters<typeof fake.makeSolveDriver>): PreviewSolveDriver =>
			Object.defineProperty(fake.makeSolveDriver(...args), 'isSolving', { get: () => solving })
	};
	const runs: T[] = [];
	let preview!: ReturnType<typeof usePreviewState>;
	destroy = $effect.root(() => {
		preview = usePreviewState(() => 's1', source);
		$effect(() => {
			runs.push(read(preview));
		});
	});
	await preview.initialize();
	flushSync();
	return { fake, preview, runs, setSolving: (value: boolean) => (solving = value) };
}

describe('usePreviewState', () => {
	it('builds the session on the first initialData and shows its values', async () => {
		const { fake, preview, runs } = await open((p) => p.session?.values.a);
		expect(preview.session).toBeNull();

		fake.emit('initialData', initialData({ a: 'from canvas' }));
		flushSync();
		preview.session!.setValue('a', 'typed');
		flushSync();
		expect(runs[0]).toBeUndefined();
		expect(runs.at(-1)).toBe('typed');
		expect(runs).toContain('from canvas');
	});

	it('follows the driver’s solving flag, read before there was a driver', async () => {
		const { fake, runs, setSolving } = await open((p) => p.session?.isSolving ?? false);
		fake.emit('initialData', initialData());
		flushSync();
		setSolving(true);
		flushSync();
		expect(runs.at(-1)).toBe(true);
		setSolving(false);
		flushSync();
		expect(runs.at(-1)).toBe(false);
	});

	it('shows the meshes and messages a solve reports', async () => {
		const { fake, preview, runs } = await open((p) => p.session?.meshes.length);
		fake.emit('initialData', initialData());
		flushSync();
		preview.session!.report({ outputs: {}, errors: [], warnings: ['thin'], meshes: [{}] });
		flushSync();
		expect(runs.at(-1)).toBe(1);
		expect(preview.session!.computeWarnings).toEqual(['thin']);
	});

	it('drops the session on cleanup', async () => {
		const { fake, preview, runs } = await open((p) => p.session === null);
		fake.emit('initialData', initialData());
		flushSync();
		preview.cleanup();
		flushSync();
		expect(runs).toEqual([true, false, true]);
		expect(fake.solveDriver!.disposed).toBe(true);
	});
});
