import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireManageInstanceUsers } from '#lib/server/access.server.js';
import { apiRoute, requireParams } from '#lib/server/api/http.js';
import { loadUserAccess } from '#lib/server/admin/userAccess.server.js';

export const GET: RequestHandler = apiRoute(
	'Failed to load user access',
	async ({ params, locals }) => {
		requireManageInstanceUsers(locals);
		const { id } = requireParams(params, 'id');
		return json(await loadUserAccess(locals.ctx!.userId, id));
	}
);
