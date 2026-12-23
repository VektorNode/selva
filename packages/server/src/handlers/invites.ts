/**
 * Org invites: list, mint, revoke, resend.
 *
 * **The raw token exists only in the response.** The store sees an HMAC digest,
 * so a leak of the `invites` table cannot be replayed without the instance
 * secret — and `tokenHash` is dropped by the response schema, which is why
 * every response here goes through `shaped`/`shapedCollection` rather than
 * `{ body }`.
 */

import { randomUUID } from 'node:crypto';
import {
	apiError,
	ApiErrorCode,
	CreatedInviteResponseSchema,
	CreateInviteBodySchema,
	InviteResponseSchema,
	noContent,
	parseBody,
	parseListOptions,
	requireCaller,
	requireParams,
	shaped,
	shapedCollection,
	requireSession
} from '../api/index.js';
import type { ApiHandler, ApiRequest } from '../api/index.js';
import {
	DEFAULT_ORG_PERMISSIONS,
	MEMBER_ASSIGNABLE_PERMISSIONS,
	SYSTEM_CONTEXT,
	canChangeOrgRole,
	type IAuthProvider,
	type Invite,
	type IOrgStore,
	type IPlatformPermissionStore
} from '@selvajs/platform';
import {
	assertCanGrantPlatformPermissions,
	canActorChangeOrgRole,
	requireManageOrgMembers,
	requireActingOrg,
	splitFlatPermissions
} from '../access/index.js';
import { deliverInvite, type InviteDelivery } from '../notifications/index.js';
import { tokenCodec } from './services.js';
import { findPendingInviteInOrg } from './invite-lookup.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** List and revoke stay open, so invites made before the switch can be cleaned up. */
function requireInvitesAllowed(req: ApiRequest): void {
	if (req.deps.auth.allowsInvites === false) {
		apiError(
			409,
			ApiErrorCode.CONFLICT,
			'Invitations are not used on this instance: people come from the directory.'
		);
	}
}

/**
 * Mail the accept link, or report why not.
 *
 * Mint and resend must send the identical message, so the deps threading lives
 * here rather than at each call site. `not-configured` when the host wired no
 * notification provider: the invite row is already committed and the caller
 * still holds `acceptUrl`, so an instance without mail is a working instance,
 * not a failed write.
 */
async function mailInvite(
	req: ApiRequest,
	invite: Invite,
	acceptUrl: string
): Promise<InviteDelivery> {
	const notifications = req.deps.notifications;
	if (!notifications) return 'not-configured';
	return deliverInvite({
		ctx: req.ctx!,
		log: req.log,
		invite,
		acceptUrl,
		actor: { profile: req.profile, user: req.user },
		orgs: req.deps.orgs,
		notifications,
		productName: req.deps.instanceName,
		render: req.deps.mailTemplates?.invite,
		fallbackOrgName: req.deps.instanceName
	});
}

/** Pending and recently accepted invites for the acting org. */
export const listInvites: ApiHandler = async (req) => {
	// Invitee emails are personal data, and a key outlives the admin who made it.
	requireSession(req, 'Invites are managed from the web app, not with an API key.');
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);

	// `tokenHash` is the server-side lookup key; the response schema drops it.
	return shapedCollection(
		InviteResponseSchema,
		await req.deps.invites.listByOrg(ctx, orgId, parseListOptions(req.url))
	);
};

/** Create an invite and return the accept URL. */
export const createInvite: ApiHandler = async (req) => {
	requireSession(req, 'Invites are sent from the web app, not with an API key.');
	requireInvitesAllowed(req);
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);
	const { user } = requireCaller(req);

	const input = await parseBody(req.request, CreateInviteBodySchema);
	const { platform: submittedPlatformPerms, org: submittedOrgPerms } = splitFlatPermissions(
		input.permissions
	);

	// An invite is a third write path into platform scope, so it shares the
	// guard with both /api/admin/users handlers rather than restating it.
	assertCanGrantPlatformPermissions(ctx, submittedPlatformPerms);

	// An invite is a second door into `org_members`, so it carries the same
	// owner-only role gate as PATCH /orgs/{orgId}/members/{userId}. Without
	// it an admin mints themselves an `owner` invite, accepts it, and then
	// passes the sole-owner check when removing the founder — `accept-invite`
	// writes `invite.orgRole` verbatim and cannot re-verify the minter.
	if (!(await canActorChangeOrgRole(ctx, orgId, input.orgRole, req))) {
		apiError(
			403,
			ApiErrorCode.FORBIDDEN,
			'Only the org owner can invite someone as owner or admin.'
		);
	}

	// owner/admin always carry the full set — the checkbox array from the UI is
	// ignored for those roles. `member` takes the caller's selection intersected
	// with MEMBER_ASSIGNABLE_PERMISSIONS, so governance permissions
	// (manage_org_members, manage_org_compute) cannot be granted to a member.
	const orgPermissions =
		input.orgRole === 'member'
			? submittedOrgPerms.filter((p) => MEMBER_ASSIGNABLE_PERMISSIONS.includes(p))
			: [...DEFAULT_ORG_PERMISSIONS[input.orgRole]];

	const codec = tokenCodec(req.deps, 'invites');
	const rawToken = codec.mintRawToken();
	const now = new Date();
	const invite: Invite = {
		id: randomUUID(),
		tokenHash: codec.hashToken(rawToken),
		email: input.email,
		orgId,
		orgRole: input.orgRole,
		orgPermissions,
		platformPermissions: submittedPlatformPerms,
		invitedBy: user.id,
		createdAt: now.toISOString(),
		expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString()
	};
	await req.deps.invites.create(ctx, invite);

	// `acceptUrl` carries the raw token and exists only in this response — it
	// is not a field of the stored invite.
	const acceptUrl = `${req.url.origin}/accept-invite?token=${rawToken}`;
	const delivery = await mailInvite(req, invite, acceptUrl);

	return shaped(CreatedInviteResponseSchema, { ...invite, acceptUrl, delivery }, 201);
};

/** Revoke a pending invite. Consumed invites are preserved for audit. */
export const revokeInvite: ApiHandler = async (req) => {
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);
	const { id } = requireParams(req.params, 'id');

	if (!(await findPendingInviteInOrg(ctx, orgId, id, req.deps.invites))) {
		apiError(404, ApiErrorCode.NOT_FOUND, 'Invite not found');
	}
	await req.deps.invites.revoke(ctx, id);
	return noContent();
};

/**
 * Re-send an invite: mint a replacement and revoke the original.
 *
 * A resend cannot reuse the original link. The raw token is never stored — only
 * its HMAC digest is — so there is nothing to re-read, and rather than weaken
 * that, this issues a fresh token and revokes the row it replaces. The old link
 * stops working the moment this returns, which is also what an admin wants
 * after mailing an invite to the wrong address.
 *
 * Grants are copied verbatim from the original: re-deriving them here would let
 * a since-demoted admin silently change what the invite carries. The resender
 * still passes the gates the original's minter did, because the response hands
 * them a working link: an admin resending an owner invite could accept it.
 */
export const resendInvite: ApiHandler = async (req) => {
	requireSession(req, 'Invites are sent from the web app, not with an API key.');
	requireInvitesAllowed(req);
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);
	const { id } = requireParams(req.params, 'id');

	const existing = await findPendingInviteInOrg(ctx, orgId, id, req.deps.invites);
	if (!existing) apiError(404, ApiErrorCode.NOT_FOUND, 'Invite not found');
	if (existing.acceptedAt) {
		apiError(409, ApiErrorCode.CONFLICT, 'This invite has already been accepted.');
	}
	assertCanGrantPlatformPermissions(ctx, existing.platformPermissions ?? []);
	if (!(await canActorChangeOrgRole(ctx, orgId, existing.orgRole, req))) {
		apiError(
			403,
			ApiErrorCode.FORBIDDEN,
			'Only the org owner can resend an invite for an owner or admin.'
		);
	}

	const codec = tokenCodec(req.deps, 'invites');
	const rawToken = codec.mintRawToken();
	const now = new Date();
	const replacement: Invite = {
		...existing,
		id: randomUUID(),
		tokenHash: codec.hashToken(rawToken),
		// The resender passed the minter's gates above, so they vouch for it now.
		// Accepting re-checks the sender, so the original one, once gone, would void it.
		invitedBy: requireCaller(req).user.id,
		createdAt: now.toISOString(),
		expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString()
	};

	// Create before revoking: if the revoke fails the invitee holds a working
	// link, whereas the reverse order can leave them with none at all.
	await req.deps.invites.create(ctx, replacement);
	await req.deps.invites.revoke(ctx, existing.id);

	const acceptUrl = `${req.url.origin}/accept-invite?token=${rawToken}`;
	const delivery = await mailInvite(req, replacement, acceptUrl);

	return shaped(CreatedInviteResponseSchema, { ...replacement, acceptUrl, delivery }, 201);
};

/**
 * Whether the person who sent `invite` could still send it today: enabled, and
 * still passing every gate `createInvite` ran. Checked at acceptance, so
 * disabling, removing or demoting someone also kills the invites they sent.
 * Without the demotion half, an owner about to lose the role could park it in
 * an invite to a second address and take it back within the invite's 7 days.
 */
export async function inviterStillVouches(
	invite: Pick<Invite, 'orgId' | 'invitedBy' | 'orgRole' | 'platformPermissions'>,
	deps: {
		auth: Pick<IAuthProvider, 'getUser'>;
		orgs: Pick<IOrgStore, 'getOrgMember'>;
		permissions: Pick<IPlatformPermissionStore, 'getFor'>;
	}
): Promise<boolean> {
	const [inviter, member, platform] = await Promise.all([
		deps.auth.getUser(invite.invitedBy),
		deps.orgs.getOrgMember(SYSTEM_CONTEXT, invite.orgId, invite.invitedBy),
		deps.permissions.getFor(SYSTEM_CONTEXT, invite.invitedBy)
	]);
	if (!inviter || inviter.disabled) return false;

	const instanceAdmin = platform.includes('instance_admin');
	if (invite.platformPermissions?.length && !instanceAdmin) return false;
	// An instance admin may invite into an org they don't belong to, but the
	// owner boundary has no bypass: only an owner hands out owner or admin.
	const managesMembers = instanceAdmin || !!member?.permissions.includes('manage_org_members');
	return managesMembers && canChangeOrgRole({ actorMember: member, role: invite.orgRole });
}
