import { getUserAccess, type UserAccess } from '@selvajs/server/organizations';
import {
	flag,
	getOrganizationProvider,
	getPlatformProjectGrantStore,
	getProjectProvider
} from '#lib/server/providers.server.js';

/** Caller must have passed the `manage_instance_users` gate. */
export function loadUserAccess(viewerId: string, userId: string): Promise<UserAccess> {
	return getUserAccess(
		{
			orgs: getOrganizationProvider(),
			projects: getProjectProvider(),
			grants: flag('ENABLE_PLATFORM_PROJECTS') ? getPlatformProjectGrantStore() : null
		},
		viewerId,
		userId
	);
}
