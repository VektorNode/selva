import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { z } from 'zod';
import { saveNewUserDefaults } from '@selvajs/server/provisioning';
import { requireInstanceAdmin } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, parseBody } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { requireDirectory } from '#lib/server/admin/directory.server.js';

const DefaultsBody = z
	.object({
		orgId: z.string().min(1),
		projectId: z.string().min(1),
		projectRole: z.enum(['viewer', 'editor'])
	})
	.nullable();

/**
 * PUT /api/admin/directory/defaults: where users the directory brings in land. `instance_admin`
 * only: it puts every new user on a project, and only `instance_admin` passes the management
 * bypass for project members.
 */
export const PUT: RequestHandler = apiRoute(
	'Failed to save the new-user defaults',
	async ({ request, locals }) => {
		requireInstanceAdmin(locals);
		const directory = requireDirectory();
		const defaults = await parseBody(request, DefaultsBody);

		const outcome = await saveNewUserDefaults(
			signInDeps(locals.log),
			directory,
			locals.ctx!,
			defaults
		);
		if (outcome.kind === 'project_not_in_org') {
			apiError(422, ApiErrorCode.UNPROCESSABLE, 'That project is not in that organization.');
		}
		return json(defaults);
	}
);
