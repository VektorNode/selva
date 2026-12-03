import type { RequestHandler } from './$types';
import { z } from 'zod';
import { linkDirectoryGroup } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, created, parseBody } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import { failDirectory, requireDirectory } from '#lib/server/admin/directory.server.js';

const LinkGroupBody = z.object({ externalId: z.string().trim().min(1).max(200) });

/** POST /api/admin/directory/groups: link a directory group to the instance. */
export const POST: RequestHandler = apiRoute(
	'Failed to link the directory group',
	async ({ request, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const { externalId } = await parseBody(request, LinkGroupBody);

		const outcome = await linkDirectoryGroup(
			signInDeps(locals.log),
			directory,
			locals.ctx!,
			externalId
		);
		switch (outcome.kind) {
			case 'ok':
				return created(outcome.group);
			case 'already_linked':
				return apiError(409, ApiErrorCode.CONFLICT, 'That group is already linked.');
			case 'token_required':
				return failDirectory('token_required');
			case 'hidden':
				return apiError(
					422,
					ApiErrorCode.GROUP_HIDDEN_MEMBERSHIP,
					'That group hides its members, so Selva can’t follow it.'
				);
			case 'unreadable':
				return apiError(
					422,
					ApiErrorCode.GROUP_UNREADABLE,
					'Selva could not read that group’s members.'
				);
		}
	}
);
