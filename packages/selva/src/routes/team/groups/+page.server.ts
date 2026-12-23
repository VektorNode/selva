import type { PageServerLoad } from './$types';
import { loadTeamGroups } from '#lib/server/team-groups.server.js';

export const load: PageServerLoad = ({ locals }) => loadTeamGroups(locals.ctx);
