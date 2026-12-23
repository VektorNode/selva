import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { SYSTEM_CONTEXT, listAll } from '@selvajs/platform';
import { directoryOverview } from '@selvajs/server/provisioning';
import { assertManageInstanceUsers } from '#lib/server/access.server.js';
import { directoryConsentUrl } from '#lib/server/admin/directory.server.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import {
	getAuthProvider,
	getOrganizationProvider,
	getProjectProvider
} from '#lib/server/providers.server.js';

export interface OrgOption {
	id: string;
	name: string;
	projects: { id: string; name: string }[];
}

export const load: PageServerLoad = async ({ locals, url }) => {
	assertManageInstanceUsers(locals);
	const directory = getAuthProvider().directory;
	if (!directory) error(404, 'Not found');
	const ctx = locals.ctx!;

	const orgs = await listAll((p) => getOrganizationProvider().listOrgs(SYSTEM_CONTEXT, p));
	const orgOptions: OrgOption[] = await Promise.all(
		orgs.map(async (org) => ({
			id: org.id,
			name: org.name,
			projects: (await listAll((p) => getProjectProvider().listProjects(SYSTEM_CONTEXT, org.id, p)))
				.filter((p) => p.visibility !== 'platform')
				.map((p) => ({ id: p.id, name: p.name }))
		}))
	);

	const consent = url.searchParams.get('directory');
	return {
		overview: await directoryOverview(signInDeps(locals.log), directory, ctx.userId),
		consentUrl: directoryConsentUrl(),
		consentResult: consent === 'refused' || consent === 'failed' ? consent : null,
		isInstanceAdmin: ctx.platformPermissions.includes('instance_admin'),
		orgs: orgOptions
	};
};
