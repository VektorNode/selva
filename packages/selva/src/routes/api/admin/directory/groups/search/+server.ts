import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchDirectoryGroups } from '@selvajs/server/provisioning';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiRoute } from '#lib/server/api/http.js';
import {
	failDirectory,
	requireDirectory,
	pickerQuery
} from '#lib/server/admin/directory.server.js';

/** GET /api/admin/directory/groups/search?q=&cursor=: a page of groups, flagged when linked. */
export const GET: RequestHandler = apiRoute(
	'Failed to search the directory',
	async ({ url, locals }) => {
		requireManageInstanceUsers(locals);
		const directory = requireDirectory();
		const { q, cursor } = pickerQuery(url);
		const result = await searchDirectoryGroups(directory, locals.ctx!.userId, q, cursor);
		if (!result.ok) failDirectory(result.reason);
		return json(result.value);
	}
);
