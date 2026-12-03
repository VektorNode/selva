import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchDirectoryGroups } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiRoute } from '#lib/server/api/http.js';
import {
	failDirectory,
	requireDirectory,
	requireSearchQuery
} from '#lib/server/admin/directory.server.js';

/** GET /api/admin/directory/groups/search?q=: directory groups by name, flagged when linked. */
export const GET: RequestHandler = apiRoute(
	'Failed to search the directory',
	async ({ url, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const q = requireSearchQuery(url);
		const result = await searchDirectoryGroups(directory, locals.ctx!.userId, q);
		if (!result.ok) failDirectory(result.reason);
		return json(result.value);
	}
);
