import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { createSolveSession } from '@selvajs/solve/client';
import { reactiveSession } from '../reactiveSession.svelte';
import { fakeDriver, schema } from './session-fixtures';

const create = () => createSolveSession({ schema, scopeKey: 'test', driver: fakeDriver() });

const fieldsOf = (session: object) =>
	Object.entries(Object.getOwnPropertyDescriptors(session))
		.filter(([, field]) => field.get)
		.map(([name]) => name);

describe('reactiveSession', () => {
	it('carries every field and method of the session', () => {
		const session = create();
		expect(Object.keys(reactiveSession(session))).toEqual(Object.keys(session));
	});

	// Read from a real session, so a field added to it is covered without an edit here.
	it.each(fieldsOf(create()))('re-runs a reader of %s when the session notifies', (name) => {
		const session = create();
		const view = reactiveSession(session) as unknown as Record<string, unknown>;
		let runs = 0;
		const destroy = $effect.root(() => {
			$effect(() => {
				void view[name];
				runs++;
			});
		});
		flushSync();
		session.notify();
		flushSync();
		expect(runs).toBe(2);
		destroy();
	});

	it('does not make an effect that changes the session depend on its change', () => {
		const view = reactiveSession(create());
		let runs = 0;
		const destroy = $effect.root(() => {
			$effect(() => {
				view.setValue('a', `run ${++runs}`);
			});
		});
		flushSync();
		view.notify();
		flushSync();
		expect(runs).toBe(1);
		destroy();
	});
});
