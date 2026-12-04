import type { Invite, OrgRole, RequestContext } from '@selvajs/platform';
import { hasPermission } from '@selvajs/platform';
import { listAllOrgMembers } from '@selvajs/server/organizations';
import {
	getAuthProvider,
	getInviteStore,
	getLogger,
	getNotificationProvider,
	getOrganizationProvider
} from '#lib/server/providers.server.js';

/**
 * The acting org, as the People pages may edit it. Org edits go through
 * `/api/v1/orgs/{orgId}/...`, which only accepts the acting org and checks the
 * actor's own role there, so this is the only org the UI offers controls for.
 */
export interface EditableOrg {
	orgId: string;
	orgName: string;
	/** The viewer's role in it; `null` for an instance admin who isn't a member. */
	actorRole: OrgRole | null;
	/** Owners in the org, for the sole-owner locks. */
	ownerCount: number;
	invites: Invite[];
	/** SMTP is set up, so minting an invite also mails the link. */
	mailConfigured: boolean;
	/** False under header-auth: the proxy signs the invitee in. */
	inviteeSetsCredentials: boolean;
	/** False when the provider's directory decides who has an account. */
	allowsInvites: boolean;
}

/** `null` when there is no acting org or the viewer can't manage its members. */
export async function loadEditableOrg(ctx: RequestContext): Promise<EditableOrg | null> {
	const orgId = ctx.actingOrgId;
	if (!orgId || !hasPermission(ctx, 'manage_org_members')) return null;

	const orgs = getOrganizationProvider();
	const [org, members, invites] = await Promise.all([
		orgs.getOrg(ctx, orgId),
		listAllOrgMembers(orgs, orgId, getLogger()),
		getInviteStore()
			.listByOrg(ctx, orgId, { limit: 100 })
			.then((page) => page.items)
			.catch((): Invite[] => [])
	]);
	if (!org) return null;

	return {
		orgId,
		orgName: org.name,
		actorRole: members.find((m) => m.userId === ctx.userId)?.role ?? null,
		ownerCount: members.filter((m) => m.role === 'owner').length,
		invites,
		mailConfigured: getNotificationProvider().isConfigured(),
		inviteeSetsCredentials: !!getAuthProvider().passwordAuth,
		allowsInvites: getAuthProvider().allowsInvites !== false
	};
}
