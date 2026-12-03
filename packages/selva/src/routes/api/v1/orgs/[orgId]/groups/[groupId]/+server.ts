import type { RequestHandler } from './$types';
import { mount } from '#lib/server/api/sveltekit.js';
import { deleteGroup, getGroup, updateGroup } from '@selvajs/server/handlers';

export const GET: RequestHandler = mount('Failed to load group', getGroup);
export const PATCH: RequestHandler = mount('Failed to update group', updateGroup);
export const DELETE: RequestHandler = mount('Failed to delete group', deleteGroup);
