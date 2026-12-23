import { getUserAccess, type UserAccess } from '@selvajs/server/organizations';
import { userManagedAccess, type UserManagedAccess } from '@selvajs/server/provisioning';
import type { ManagedView } from '@selvajs/server/provisioning';
import {
	flag,
	getAuthProvider,
	getDataProvider,
	getOrganizationProvider,
	getPlatformProjectGrantStore,
	getProjectProvider
} from '#lib/server/providers.server.js';

type WithManaged<T> = T & { managed?: ManagedView };

/** `UserAccess` plus where managed rows come from: groups, the IdP role, the directory link. */
export interface UserAccessWithSources extends Omit<UserAccess, 'orgs'> {
	orgs: WithManaged<
		Omit<UserAccess['orgs'][number], 'projects'> & {
			projects: WithManaged<UserAccess['orgs'][number]['projects'][number]>[];
		}
	>[];
	groups: UserManagedAccess['groups'];
	directoryLink: UserManagedAccess['directoryLink'];
	platformPermissions: UserManagedAccess['platformPermissions'];
}

/** Caller must have passed the `manage_instance_users` gate. */
export async function loadUserAccess(
	viewerId: string,
	userId: string
): Promise<UserAccessWithSources> {
	const data = getDataProvider();
	const [access, managed] = await Promise.all([
		getUserAccess(
			{
				orgs: getOrganizationProvider(),
				projects: getProjectProvider(),
				grants: flag('ENABLE_PLATFORM_PROJECTS') ? getPlatformProjectGrantStore() : null
			},
			viewerId,
			userId
		),
		userManagedAccess(
			{ groups: data.groups, provenance: data.provenance, directory: getAuthProvider().directory },
			userId
		)
	]);
	return {
		...access,
		orgs: access.orgs.map((org) => ({
			...org,
			...(managed.orgs[org.org.id] && { managed: managed.orgs[org.org.id] }),
			projects: org.projects.map((p) => ({
				...p,
				...(managed.projects[p.id] && { managed: managed.projects[p.id] })
			}))
		})),
		groups: managed.groups,
		directoryLink: managed.directoryLink,
		platformPermissions: managed.platformPermissions
	};
}
