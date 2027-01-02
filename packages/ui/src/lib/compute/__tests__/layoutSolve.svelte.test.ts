import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { createSolveSession, type SolveSession } from '@selvajs/solve/client';
import { layoutSolve, type SolveProps } from '../layoutSolve.svelte';
import { reactiveSession } from '../reactiveSession.svelte';
import { fakeDriver, schema } from './session-fixtures';

type Layout = ReturnType<typeof layoutSolve>;

function setup(props: SolveProps = {}, built = true) {
	const driver = fakeDriver();
	const create = () => reactiveSession(createSolveSession({ schema, scopeKey: 'test', driver }));
	let session = $state.raw<SolveSession | null>(built ? create() : null);
	let layout!: Layout;
	const destroys = [
		$effect.root(() => {
			layout = layoutSolve(() => session, props);
		})
	];
	return {
		driver,
		layout,
		get session() {
			return session!;
		},
		build: () => (session = create()),
		/** What one effect read from the layout on each run. */
		watch<T>(read: (layout: Layout) => T): T[] {
			const runs: T[] = [];
			destroys.push(
				$effect.root(() => {
					$effect(() => {
						runs.push(read(layout));
					});
				})
			);
			flushSync();
			return runs;
		},
		destroy: () => destroys.forEach((destroy) => destroy())
	};
}

describe('a layout given a session', () => {
	it('re-renders a value the session changes in place', () => {
		const { layout, watch, destroy } = setup();
		const runs = watch((l) => l.values.a);
		void layout.setValue('a', 'y');
		flushSync();
		expect(runs).toEqual(['x', 'y']);
		destroy();
	});

	it('picks up a session built after it mounted', () => {
		const host = setup({}, false);
		const runs = host.watch((l) => [l.values.a, l.isSolving, !!l.abort]);
		host.build();
		flushSync();
		host.driver.isSolving = true;
		host.session.notify();
		flushSync();
		expect(runs).toEqual([
			[undefined, false, false],
			['x', false, true],
			['x', true, true]
		]);
		host.destroy();
	});

	it('hands out new meshes after a solve, and not after an edit', () => {
		const { session, watch, destroy } = setup();
		const runs = watch((l) => l.meshes);
		session.setValue('a', 'y');
		flushSync();
		expect(runs).toHaveLength(1);

		const mesh = {};
		session.report({ outputs: {}, errors: [], warnings: [], meshes: [mesh] });
		flushSync();
		expect(runs.at(-1)).toEqual([mesh]);
		destroy();
	});

	it('drives the session', async () => {
		const { driver, layout, session, destroy } = setup();
		layout.calculate();
		expect(driver.solve).toHaveBeenCalledTimes(1);
		layout.abort!();
		expect(driver.cancel).toHaveBeenCalled();
		await layout.loadValues({ a: 'loaded' });
		expect(session.values.a).toBe('loaded');
		expect(driver.solve).toHaveBeenLastCalledWith({ a: 'loaded' }, undefined);
		destroy();
	});
});

describe('a layout given single props', () => {
	it('uses them without a session', async () => {
		const props = {
			values: { a: 'own' } as Record<string, unknown>,
			isSolving: true,
			hasPendingChanges: true,
			onValueChange: vi.fn(),
			oncalculate: vi.fn(),
			onLoadValues: vi.fn()
		};
		const { layout, destroy } = setup(props, false);
		expect(layout.isSolving && layout.hasPendingChanges).toBe(true);
		expect(layout.hasNeverSolved).toBe(false);
		expect(layout.abort).toBeUndefined();
		expect(layout.ensureSolved).toBeUndefined();

		void layout.setValue('a', 'new', true);
		expect(props.onValueChange).toHaveBeenCalledWith('a', 'new', true);
		layout.calculate();
		expect(props.oncalculate).toHaveBeenCalled();
		await layout.loadValues({ a: 'loaded' });
		expect(props.values.a).toBe('loaded');
		expect(props.onLoadValues).toHaveBeenCalledWith({ a: 'loaded' });
		destroy();
	});

	it('lets one win over the session', () => {
		const { layout, session, destroy } = setup({ hasPendingChanges: true });
		expect(session.hasPendingChanges).toBe(false);
		expect(layout.hasPendingChanges).toBe(true);
		destroy();
	});
});
