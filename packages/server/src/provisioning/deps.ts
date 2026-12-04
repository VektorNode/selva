import type { ILogger } from '@selvajs/platform';
import type { SelvaDeps } from '../api/index.js';
import type { ReconcileDeps } from './reconcile.js';

/** The reconcile's stores, taken from a handler's deps. */
export function reconcileDepsOf(deps: SelvaDeps, log: ILogger): ReconcileDeps {
	return {
		auth: deps.auth,
		orgs: deps.orgs,
		projects: deps.projects,
		permissions: deps.permissions,
		groups: deps.data.groups,
		provenance: deps.data.provenance,
		events: deps.events,
		log
	};
}
