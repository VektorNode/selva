import type { RequestHandler } from './$types';
import { mount, mountWithTrustedOrigin } from '#lib/server/api/sveltekit.js';
import { createInvite, listInvites } from '@selvajs/server/handlers';

export const GET: RequestHandler = mount('Failed to list invites', listInvites);
export const POST: RequestHandler = mountWithTrustedOrigin('Failed to create invite', createInvite);
