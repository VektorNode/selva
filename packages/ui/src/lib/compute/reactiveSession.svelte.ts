import type { SolveSession } from '@selvajs/solve/client';

/**
 * A view of a Solve Session whose fields read reactively inside Svelte components. The session is
 * framework-free: its own getters return correct values but never re-render.
 *
 * It copies whatever fields the session has, so a new one needs no edit here. The view stops
 * updating when the session is disposed, which is up to the caller.
 *
 * `values` is one object the session changes in place. Read it through the view each time: a
 * `$derived(session.values)` sees the same object again and never updates what reads it.
 */
export function reactiveSession(session: SolveSession): SolveSession {
	// Reading this inside a getter is what registers the dependency; the value never matters.
	let version = $state(0);
	// Counted apart: `version += 1` would also read it, and make an effect that changes the
	// session depend on its own change.
	let notified = 0;
	session.subscribe(() => {
		version = ++notified;
	});

	const view = {};
	for (const [name, field] of Object.entries(Object.getOwnPropertyDescriptors(session))) {
		const read = field.get;
		Object.defineProperty(
			view,
			name,
			read
				? {
						enumerable: true,
						get() {
							void version;
							return read.call(session);
						}
					}
				: field
		);
	}
	return view as SolveSession;
}
