import { json } from '@sveltejs/kit';
import { oauthRateLimited, oauthServer, oauthUnavailable } from '#lib/server/oauth/server.js';
import { publicUrl } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const limited = oauthRateLimited(event, 'register');
	if (limited) return limited;
	const oauth = oauthServer(publicUrl(event.url).origin);
	if (!oauth) return oauthUnavailable();
	const body = await event.request.json().catch(() => null);
	const { status, body: out } = oauth.register(body);
	return json(out, { status, headers: { 'Cache-Control': 'no-store' } });
};
