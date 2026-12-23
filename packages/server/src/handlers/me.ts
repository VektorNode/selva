/**
 * Whoami. The first call a non-browser client makes, and the only way a token
 * holder can see which org their credential resolved into — `actingOrgId` is
 * derived per request from the caller's membership, not frozen at mint time.
 */

import { formatApiScope } from '@selvajs/platform';
import { requireCaller, type ApiHandler } from '../api/index.js';
import { canCreateProjectIn } from '../access/index.js';

export const getMe: ApiHandler = async (req) => {
	const { ctx, user } = requireCaller(req);

	return {
		body: {
			userId: user.id,
			email: user.email,
			displayName: req.profile?.displayName,
			actingOrgId: ctx.actingOrgId,
			platformPermissions: ctx.platformPermissions,
			orgPermissions: ctx.orgPermissions,
			starredDefinitions: req.profile?.starredDefinitions ?? [],
			capabilities: {
				createProjects: !!ctx.actingOrgId && (await canCreateProjectIn(req, ctx, ctx.actingOrgId))
			},
			...(ctx.apiScope && {
				apiToken: {
					id: ctx.apiScope.tokenId,
					scopes: ctx.apiScope.scopes.map(formatApiScope),
					expiresAt: ctx.apiScope.expiresAt,
					...(ctx.apiScope.source && { source: ctx.apiScope.source })
				}
			})
		}
	};
};
