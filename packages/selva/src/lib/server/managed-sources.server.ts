import { SYSTEM_CONTEXT } from '@selvajs/platform';
import { managedViews, type ManagedView } from '@selvajs/server/provisioning';
import { getDataProvider } from './providers.server.js';

/** Per user, the sources of their managed org row; empty without a provenance store. */
export async function orgManagedViews(orgId: string): Promise<Map<string, ManagedView>> {
	const { groups, provenance } = getDataProvider();
	if (!provenance) return new Map();
	// As system: the page gate has passed, and the result is filtered to one org.
	const records = (await provenance.listForOrg(SYSTEM_CONTEXT, orgId)).filter(
		(r) => r.target.kind === 'org'
	);
	return managedViews(groups, records);
}

/** Per user, the sources of their managed row in this project. */
export async function projectManagedViews(projectId: string): Promise<Map<string, ManagedView>> {
	const { groups, provenance } = getDataProvider();
	if (!provenance) return new Map();
	return managedViews(groups, await provenance.listForProject(SYSTEM_CONTEXT, projectId));
}
