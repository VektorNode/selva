import type { RequestHandler } from './$types';
import { mount } from '#lib/server/api/sveltekit.js';
import { setGroupMembers } from '@selvajs/server/handlers';

export const PUT: RequestHandler = mount('Failed to change group members', setGroupMembers);
