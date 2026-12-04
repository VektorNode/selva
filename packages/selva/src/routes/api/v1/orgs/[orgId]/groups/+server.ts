import type { RequestHandler } from './$types';
import { mount } from '#lib/server/api/sveltekit.js';
import { createGroup, listGroups } from '@selvajs/server/handlers';

export const GET: RequestHandler = mount('Failed to list groups', listGroups);
export const POST: RequestHandler = mount('Failed to create group', createGroup);
