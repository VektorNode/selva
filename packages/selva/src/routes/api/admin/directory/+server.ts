import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { directoryOverview } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiRoute } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { directoryConsentUrl, requireDirectory } from '#lib/server/admin/directory.server.js';

/** GET /api/admin/directory: linked groups, role mapping, defaults, last runs and warnings. */
export const GET: RequestHandler = apiRoute(
	'Failed to load the directory settings',
	async ({ locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const overview = await directoryOverview(signInDeps(locals.log), directory, locals.ctx!.userId);
		return json({ ...overview, consentUrl: directoryConsentUrl() });
	}
);
