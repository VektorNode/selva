import type { SolveSession, SolveSessionArgs } from '@selvajs/solve/client';
import { createSolveSession } from '@selvajs/solve/client';
import { hiddenInputDefaults } from '../schema/visibility-rules';
import { reactiveSession } from './reactiveSession.svelte';

/**
 * A Solve Session that reads reactively and lives as long as the component that calls this. Use
 * it in a component, never `createSolveSession` directly.
 *
 * Must be called during component initialization: `$effect` ties the session to the component.
 */
export function useSolveSession(args: SolveSessionArgs): SolveSession {
	const session = createSolveSession({ adjustValues: hiddenInputDefaults, ...args });

	// Its event source may outlive the component (the cloud stream belongs to the tab), so the
	// session must stop listening to it.
	$effect(() => () => session.dispose());

	return reactiveSession(session);
}
