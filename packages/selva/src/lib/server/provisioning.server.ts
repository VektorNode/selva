import type { ILogger } from '@selvajs/platform';
import type { ReconcileDeps } from '@selvajs/server/provisioning';
import {
	getAuthProvider,
	getDataProvider,
	getEventSink,
	getOrganizationProvider,
	getPermissionStore,
	getProjectProvider
} from './providers.server.js';

/** The reconcile's stores, wired from this app's providers. */
export function reconcileDeps(log: ILogger): ReconcileDeps {
	const data = getDataProvider();
	return {
		auth: getAuthProvider(),
		orgs: getOrganizationProvider(),
		projects: getProjectProvider(),
		permissions: getPermissionStore(),
		groups: data.groups,
		provenance: data.provenance,
		events: getEventSink(),
		log
	};
}
