import { error, isHttpError } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { AuthUser, PlatformPermission } from '@selvajs/platform';
import { ProviderError } from '@selvajs/platform';
import { getAuthProvider } from '#lib/server/providers.server.js';
import {
	listMembershipsByUser,
	listProjectsByUser,
	type UserOrgMembership,
	type UserProjectSummary
} from '@selvajs/server/organizations';
import {
	getLogger,
	getOrganizationProvider,
	getPermissionStore,
	getProjectProvider,
	getUserProfileStore
} from '#lib/server/providers.server.js';
import { assertManageInstanceUsers } from '#lib/server/access.server.js';
import { loadEditableOrg } from '#lib/server/admin/orgPeople.server.js';

/**
 * `memberships` covers every org, not just the acting one, so an admin can find
 * a person by the org they are in. This page edits platform scope only.
 *
 * `displayName` lives on `UserProfile`, not `AuthUser`. Profiles are
 * batch-loaded and merged into the row so the UI keeps one row per user.
 */
export interface UserRow extends AuthUser {
	displayName?: string;
	platformPermissions: PlatformPermission[];
	memberships: UserOrgMembership[];
	projects: UserProjectSummary;
}

export const load: PageServerLoad = async ({ locals }) => {
	assertManageInstanceUsers(locals);
	const ctx = locals.ctx!;
	const auth = getAuthProvider();
	// Admins never set another user's password, so the only direct-create path is
	// the passwordless allowlist.
	//
	// `createUser` says the provider CAN allowlist, not that it SHOULD. A
	// credential-owning provider (Supabase, local) admits users by invite — the
	// invitee sets their own password — and offering both paths there is two
	// buttons for one job. Worse on Supabase: allowlisting mints a confirmed
	// row with no password, so unless magic-link or OAuth is configured the
	// user it creates cannot sign in at all. Invite is the honest single path.
	const userCreation: 'email-only' | 'none' =
		auth.createUser && !auth.passwordAuth ? 'email-only' : 'none';
	const providerInfo = { name: auth.name, userCreation };

	// The rosters need no user ids, so they read beside the user list.
	const pendingMembers = listMembershipsByUser(getOrganizationProvider(), getLogger());
	const pendingProjects = listProjectsByUser(
		{ orgs: getOrganizationProvider(), projects: getProjectProvider() },
		ctx.userId
	);
	const pendingEditableOrg = loadEditableOrg(ctx).catch(() => null);
	pendingMembers.catch(() => {});
	pendingProjects.catch(() => {});

	let users: UserRow[] | null = null;
	try {
		const page = await auth.listUsers({ limit: 200 });
		if (page) {
			const userIds = page.items.map((u) => u.id);
			const [profiles, platformByUser, membershipsByUser, projectsByUser] = await Promise.all([
				getUserProfileStore().getProfiles(ctx, userIds),
				getPermissionStore().getForBatch(ctx, userIds),
				pendingMembers,
				pendingProjects
			]);
			const profileById = new Map(profiles.map((p) => [p.userId, p]));
			users = page.items.map((u) => {
				const profile = profileById.get(u.id);
				const platformPermissions = platformByUser.get(u.id) ?? [];
				// Header-auth carries the IdP display name on the identity's
				// metadata; the profile store only has a value once the user
				// sets one themselves.
				const metadataDisplayName =
					typeof u.metadata?.displayName === 'string' ? u.metadata.displayName : undefined;
				return {
					...u,
					displayName: profile?.displayName ?? metadataDisplayName,
					platformPermissions,
					memberships: membershipsByUser.get(u.id) ?? [],
					projects: projectsByUser.get(u.id) ?? { projects: [], hiddenPrivateProjects: 0 }
				};
			});
		}
	} catch (err) {
		// `users: null` means "this provider exposes no user store" — the page
		// renders wiring advice for it. Anything thrown here is a different thing
		// entirely, so it gets logged rather than rendered as that same message:
		// this block spans four provider calls, and swallowing all of them silently
		// turned every outage into "configure DATA_PATH".
		//
		// A denial still propagates. `ProviderError` carries `statusCode`, not
		// `status` — checking the wrong field is what made a 403 from
		// `getForBatch` render as an unavailable store on Supabase.
		if (isHttpError(err)) throw err;
		if (err instanceof ProviderError) error(err.statusCode, err.message);
		getLogger().error('Failed to load the admin user list', {
			actorId: ctx.userId,
			error: err instanceof Error ? err.message : String(err)
		});
	}

	const isPlatformAdmin = ctx.platformPermissions.includes('instance_admin');

	return { users, provider: providerInfo, isPlatformAdmin, editableOrg: await pendingEditableOrg };
};
