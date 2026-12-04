import type { RequestHandler } from './$types';
import { mountWithTrustedOrigin } from '#lib/server/api/sveltekit.js';
import { resendInvite } from '@selvajs/server/handlers';

export const POST: RequestHandler = mountWithTrustedOrigin('Failed to resend invite', resendInvite);
