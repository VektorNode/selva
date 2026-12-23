/**
 * Org member role, permissions, and removal.
 *
 * Two gates run on every request: `requireManageOrgMembers` (owner+admin) and
 * `requireActingOrg` (the URL `orgId` must equal `ctx.actingOrgId`, so
 * cross-org member mutation is blocked even for an actor with permissions in
 * another org).
 *
 * The sole-owner invariant applies to demotion and removal alike — an org with
 * no owner is unadministrable, and removing an owner ends their role exactly as
 * demoting them does.
 */

import {
	apiError,
	ApiErrorCode,
	noContent,
	parseBody,
	requireParams,
	UpdateOrgMemberBodySchema,
	requireSession
} from '../api/index.js';
import type { ApiHandler, ApiRequest } from '../api/index.js';
import {
	MEMBER_ASSIGNABLE_PERMISSIONS,
	ALL_ORG_PERMISSIONS,
	actorOf,
	canChangeOrgRole,
	type OrgPermission,
	type OrgRole,
	type Project,
	SYSTEM_CONTEXT
} from '@selvajs/platform';
import { requireManageOrgMembers, requireActingOrg } from '../access/index.js';
import { revokeUserApiTokens } from './apiTokens.js';
import { applyHandEdit, reconcileDepsOf, refuseManagedMembership } from '../provisioning/index.js';
import { orgHasAnotherOwner, serializeOwnerChanges } from './ownerChanges.js';

const ROSTER_PAGE_LIMIT = 200;

/**
 * Projects in `orgId` where `userId` is the only live owner — the ones that
 * will have no owner once `removeOrgMember` cascades their membership rows.
 *
 * **Report, do not block.** Blocking puts an unbounded chore in front of
 * offboarding — the cost scales with how many projects the departing person
 * owned, which is backwards, because the most prolific people are the ones
 * whose departure most needs to be clean. An offboarding that fails halfway is
 * worse than an ownerless project: the person stays in the org while someone
 * works through the backlog. Reclaim already exists to adopt an ownerless
 * project, so the recovery path is built; what was missing was any signal that
 * recovery was needed. Hence the event.
 *
 * MUST be called before the removal — afterwards the rows it reads are gone.
 */
async function findProjectsLosingSoleOwner(
	req: ApiRequest,
	orgId: string,
	userId: string
): Promise<Project[]> {
	// As system: RLS hides private projects from the acting admin, and those are the
	// likeliest to lose their only owner.
	const projects = req.deps.projects;
	const orgProjects = await projects.listProjects(SYSTEM_CONTEXT, orgId, {
		limit: ROSTER_PAGE_LIMIT
	});

	const checks = await Promise.all(
		orgProjects.items.map(async (project) => {
			const members = await projects.listProjectMembers(SYSTEM_CONTEXT, project.id, {
				limit: ROSTER_PAGE_LIMIT
			});
			const owners = members.items.filter((m) => m.role === 'owner' && !m.deletedAt);
			return owners.length === 1 && owners[0].userId === userId ? project : null;
		})
	);

	return checks.filter((p): p is Project => p !== null);
}

/**
 * Body accepts either or both:
 *   - `{ role: OrgRole }` — change the member's role. Owner-only.
 *   - `{ permissions: OrgPermission[] }` — replace the member's grantable
 *     permissions. Owner/admin via `manage_org_members`. For `member`-role
 *     targets, only `MEMBER_ASSIGNABLE_PERMISSIONS` are accepted; promoting a
 *     member's permissions does NOT change their role.
 */
export const updateOrgMember: ApiHandler = async (req) => {
	requireSession(req, 'Members are managed from the web app, not with an API key.');
	const { userId } = requireParams(req.params, 'orgId', 'userId');

	// Owner+admin gate, covering permission edits. The role-change branch adds
	// an owner-only gate below.
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);

	const patch = await parseBody(req.request, UpdateOrgMemberBodySchema);
	const orgs = req.deps.orgs;

	return serializeOwnerChanges(orgId, async () => {
		const [actorMember, target] = await Promise.all([
			orgs.getOrgMember(ctx, orgId, ctx.userId),
			orgs.getOrgMember(ctx, orgId, userId)
		]);
		if (!target) apiError(404, ApiErrorCode.NOT_FOUND, 'Member not found in this organization.');
		if (!actorMember) {
			apiError(403, ApiErrorCode.FORBIDDEN, 'You are not a member of this organization.');
		}

		const roleChange = patch.role !== undefined && patch.role !== target.role;
		if (roleChange) {
			// Gated on both the role being granted and the one being taken away —
			// demoting an owner is an owner-only act even though `member` is not.
			if (
				!canChangeOrgRole({ actorMember, role: patch.role! }) ||
				!canChangeOrgRole({ actorMember, role: target.role })
			) {
				apiError(403, ApiErrorCode.FORBIDDEN, 'Only the org owner can change roles.');
			}
			if (
				target.role === 'owner' &&
				patch.role !== 'owner' &&
				!(await orgHasAnotherOwner(req.deps, ctx, orgId, target.userId))
			) {
				apiError(
					409,
					ApiErrorCode.CONFLICT,
					'Cannot demote the sole owner of this organization. Promote another member to owner first.'
				);
			}
		}

		if (patch.permissions !== undefined) {
			// Emptying an owner's or admin's set demotes them in all but name.
			if (!canChangeOrgRole({ actorMember, role: target.role })) {
				apiError(
					403,
					ApiErrorCode.FORBIDDEN,
					'Only the org owner can change an owner’s or admin’s permissions.'
				);
			}
			// Validate against the role the member will have, not the one they had.
			const effectiveRole: OrgRole = patch.role ?? target.role;
			const valid =
				effectiveRole === 'member'
					? new Set<OrgPermission>(MEMBER_ASSIGNABLE_PERMISSIONS)
					: new Set<OrgPermission>(ALL_ORG_PERMISSIONS);
			const invalid = patch.permissions.filter((p) => !valid.has(p));
			if (invalid.length > 0) {
				apiError(
					400,
					ApiErrorCode.VALIDATION_FAILED,
					`Permissions [${invalid.join(', ')}] cannot be assigned to a ${effectiveRole}.`
				);
			}
		}

		// Writes only after every check, so a refused permission set can't leave a
		// role change behind.
		if (roleChange) {
			const outcome = await applyHandEdit(
				reconcileDepsOf(req.deps, req.log),
				userId,
				{ kind: 'set_role', target: { kind: 'org', orgId }, role: patch.role as OrgRole },
				ctx
			);
			if (outcome.kind === 'unmanaged') {
				await orgs.updateOrgMemberRole(ctx, orgId, userId, patch.role as OrgRole);
			}
		}
		if (patch.permissions !== undefined) {
			await orgs.updateOrgMemberPermissions(ctx, orgId, userId, patch.permissions);
		}
		return noContent();
	});
};

/**
 * Remove a member from the org. Owner/admin via `manage_org_members`, same
 * tenancy check as PATCH, and the same sole-owner invariant — removing the last
 * owner would leave the org unadministrable.
 */
export const removeOrgMember: ApiHandler = async (req) => {
	requireSession(req, 'Members are managed from the web app, not with an API key.');
	const { userId } = requireParams(req.params, 'orgId', 'userId');
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);

	const orgs = req.deps.orgs;
	const orphaned = await serializeOwnerChanges(orgId, async () => {
		const [actorMember, target] = await Promise.all([
			orgs.getOrgMember(ctx, orgId, ctx.userId),
			orgs.getOrgMember(ctx, orgId, userId)
		]);
		if (!target) apiError(404, ApiErrorCode.NOT_FOUND, 'Member not found in this organization.');

		// Same owner-only gate PATCH applies to demotion. Removing an owner ends
		// their role just as demoting them does, so an admin got 403 on the demote
		// and 204 on the remove — the harder-to-reverse of the two.
		if (!canChangeOrgRole({ actorMember, role: target.role })) {
			apiError(403, ApiErrorCode.FORBIDDEN, 'Only the org owner can remove another owner.');
		}

		if (
			target.role === 'owner' &&
			!(await orgHasAnotherOwner(req.deps, ctx, orgId, target.userId))
		) {
			apiError(
				409,
				ApiErrorCode.CONFLICT,
				'Cannot remove the sole owner of this organization. Promote another member to owner first.'
			);
		}

		const deps = reconcileDepsOf(req.deps, req.log);
		const outcome = await applyHandEdit(
			deps,
			userId,
			{ kind: 'remove', target: { kind: 'org', orgId } },
			ctx
		);
		if (outcome.kind === 'managed') await refuseManagedMembership(deps, outcome.sources);

		// Must run before the removal: the cascade soft-deletes the very rows this
		// reads. Reported, not blocked — see the docblock on `findProjectsLosingSoleOwner`.
		const losing = await findProjectsLosingSoleOwner(req, orgId, userId);
		await orgs.removeOrgMember(ctx, orgId, userId);
		// A manual group must not keep a non-member, or it re-adds them on its next grant.
		await req.deps.data.groups?.removeUserFromOrgManualGroups(SYSTEM_CONTEXT, orgId, userId);
		return losing;
	});

	if (orphaned.length > 0) {
		await req.deps.events.emit({
			type: 'org_member.removed_orphaning_projects',
			orgId,
			userId,
			projectIds: orphaned.map((p) => p.id),
			...actorOf(ctx)
		});
		req.log.warn('Org member removal left projects without an owner', {
			orgId,
			userId,
			actorId: ctx.userId,
			projectCount: orphaned.length
		});
	}

	// `removeOrgMember` cascades `project_members` but not invites, so a
	// dormant invite would let the removed user walk straight back in at
	// their original role. Best-effort: the removal itself has committed, and
	// failing the request now would report an offboarding that did happen as
	// one that didn't. A failure here leaves a live re-entry path, so it is
	// logged rather than swallowed.
	const email = (await req.deps.auth.getUser(userId))?.email;
	if (email) {
		try {
			await req.deps.invites.revokePendingByEmail(ctx, orgId, email);
		} catch (err) {
			req.log.error('Removed org member but failed to revoke their pending invites', {
				orgId,
				userId,
				error: err instanceof Error ? err.message : String(err)
			});
		}
	}

	await revokeUserApiTokens(
		req.deps.data.apiTokens,
		ctx,
		userId,
		{ orgId, reason: 'member_removed', resolutionCache: req.deps.tokens.resolutionCache },
		req.log
	);

	return noContent();
};
