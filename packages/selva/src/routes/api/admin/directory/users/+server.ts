import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { z } from 'zod';
import { provisionDirectoryUser } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { apiRoute, created, parseBody } from '#lib/server/api/http.js';
import { signInDeps } from '#lib/server/auth/oidc.server.js';
import {
	failDirectory,
	requireDirectory,
	pickerQuery
} from '#lib/server/admin/directory.server.js';

/** GET /api/admin/directory/users?q=&cursor=: a page of people, with their Selva user if linked. */
export const GET: RequestHandler = apiRoute(
	'Failed to search the directory',
	async ({ url, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const { q, cursor } = pickerQuery(url);
		const result = await directory.searchUsers(locals.ctx!.userId, q, cursor);
		if (!result.ok) failDirectory(result.reason);
		return json(result.value);
	}
);

const ProvisionBody = z.object({ externalId: z.string().trim().min(1).max(200) });

/** POST /api/admin/directory/users: the Selva user for a directory account, made if missing. */
export const POST: RequestHandler = apiRoute(
	'Failed to add the user from the directory',
	async ({ request, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const { externalId } = await parseBody(request, ProvisionBody);

		const outcome = await provisionDirectoryUser(
			signInDeps(locals.log),
			directory,
			locals.ctx!,
			externalId
		);
		switch (outcome.kind) {
			case 'ok': {
				const body = { user: outcome.user, created: outcome.created };
				return outcome.created ? created(body) : json(body);
			}
			case 'email_taken':
				return apiError(
					409,
					ApiErrorCode.CONFLICT,
					'Another account already uses this person’s address.'
				);
			case 'failed':
				return failDirectory(outcome.reason);
		}
	}
);
