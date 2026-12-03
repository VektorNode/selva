import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { z } from 'zod';
import { PlatformPermissionSchema } from '@selvajs/platform';
import { saveRoleMappings } from '@selvajs/server/provisioning';
import { requireInstanceAdmin } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, parseBody } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { requireDirectory } from '#lib/server/admin/directory.server.js';
import { getAuthProvider } from '#lib/server/providers.server.js';

const RoleMappingsBody = z
	.array(
		z.object({
			appRole: z.string().trim().min(1).max(120),
			platformPermissions: z.array(PlatformPermissionSchema),
			// Never `owner`: an IdP can't be held to the last-owner rules.
			org: z.object({ orgId: z.string().min(1), role: z.enum(['admin', 'member']) }).nullable()
		})
	)
	.max(50)
	.refine((rows) => new Set(rows.map((r) => r.appRole)).size === rows.length, {
		message: 'Each app role may appear once.'
	});

/**
 * PUT /api/admin/directory/role-mappings: what each IdP app role grants. `instance_admin`
 * only: a mapping hands platform permissions to everyone holding the role.
 */
export const PUT: RequestHandler = apiRoute(
	'Failed to save the role mapping',
	async ({ request, locals }) => {
		requireInstanceAdmin(locals);
		requireDirectory();
		if (!getAuthProvider().provisioning) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');
		const mappings = await parseBody(request, RoleMappingsBody);

		const outcome = await saveRoleMappings(signInDeps(locals.log), locals.ctx!, mappings);
		if (outcome.kind === 'unknown_org') {
			apiError(
				400,
				ApiErrorCode.VALIDATION_FAILED,
				'A mapping names an organization that does not exist.'
			);
		}
		return json(mappings);
	}
);
