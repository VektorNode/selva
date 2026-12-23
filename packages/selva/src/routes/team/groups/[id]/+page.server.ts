import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadTeamGroups } from '#lib/server/team-groups.server.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	const { groups, ...rest } = await loadTeamGroups(locals.ctx);
	const group = groups.find((g) => g.id === params.id);
	if (!group) error(404, 'Group not found');
	return { ...rest, group };
};
