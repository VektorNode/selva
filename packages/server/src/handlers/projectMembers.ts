/**
 * Project membership: list, add, change role, remove.
 *
 * Every method here gates on `requireCanManage(req, id, 'members')`. The
 * owner-count preconditions on PATCH and DELETE come from `checkOwnerRemoval`,
 * a pure rules function, so demotion and removal cannot drift apart — a sole
 * owner demoting themselves locks the project exactly as removing themselves
 * would.
 */

import {
	AddProjectMemberBodySchema,
	apiError,
	ApiErrorCode,
	collection,
	created,
	noContent,
	parseBody,
	parseListOptions,
	requireCaller,
	requireParams,
	UpdateProjectMemberBodySchema
} from '../api/index.js';
import type { ApiHandler, ApiRequest, PageResponse, ProjectMemberListItem } from '../api/index.js';
import {
	SYSTEM_CONTEXT,
	checkOwnerRemoval,
	type ProjectMember,
	type ProjectRole
} from '@selvajs/platform';
import { requireCanManage, requireTargetIsOrgMember } from '../access/index.js';
import { serializeOwnerChanges } from './ownerChanges.js';
import {
	applyHandEdit,
	managedViews,
	reconcileDepsOf,
	refuseManagedMembership
} from '../provisioning/index.js';

export const listProjectMembers: ApiHandler<PageResponse<ProjectMemberListItem>> = async (req) => {
	const { id } = requireParams(req.params, 'id');
	const { ctx } = requireCaller(req);
	await requireCanManage(req, id, 'members');

	const page = await req.deps.projects.listProjectMembers(ctx, id, parseListOptions(req.url));
	// Names only, never emails: whoever manages members already sees them on the project page.
	const profiles = await req.deps.userProfile.getProfiles(
		SYSTEM_CONTEXT,
		page.items.map((m) => m.userId)
	);
	const names = new Map(profiles.map((p) => [p.userId, p.displayName]));
	const { groups, provenance } = req.deps.data;
	const managed = provenance
		? await managedViews(groups, await provenance.listForProject(SYSTEM_CONTEXT, id))
		: new Map();
	return collection({
		...page,
		items: page.items.map((m) => {
			const view = managed.get(m.userId);
			return { ...m, displayName: names.get(m.userId) ?? null, ...(view ? { managed: view } : {}) };
		})
	});
};

export const addProjectMember: ApiHandler<ProjectMember> = async (req) => {
	const { id } = requireParams(req.params, 'id');
	const { ctx } = requireCaller(req);
	await requireCanManage(req, id, 'members');

	const input = await parseBody(req.request, AddProjectMemberBodySchema);

	// As system: the gate above has passed, and an instance admin's own session
	// does not see a private project it is not in.
	const project = await req.deps.projects.getProject(SYSTEM_CONTEXT, id);
	if (!project) apiError(404, ApiErrorCode.NOT_FOUND, 'Project not found');
	await requireTargetIsOrgMember(req, project.orgId, input.userId);

	const now = new Date().toISOString();
	const member: ProjectMember = {
		projectId: id,
		userId: input.userId,
		role: input.role,
		joinedAt: now,
		updatedAt: now,
		updatedBy: ctx.userId || input.userId,
		deletedAt: null
	};

	// The store upserts, so an add on an existing row is a role change.
	return serializeOwnerChanges(id, async () => {
		const outcome = await applyHandEdit(
			reconcileDepsOf(req.deps, req.log),
			input.userId,
			{
				kind: 'set_role',
				target: { kind: 'project', projectId: id, orgId: project.orgId },
				role: input.role
			},
			ctx
		);
		if (outcome.kind === 'applied') {
			return created({ ...member, role: outcome.effective as ProjectRole });
		}
		await req.deps.projects.addProjectMember(ctx, member);
		return created(member);
	});
};

/**
 * Guard the owner count before a demotion or removal goes through.
 *
 * `?confirm=true` is what distinguishes "I meant to do this" from a misclick;
 * the sole-owner case has no confirmation, because there is no state the
 * caller could confirm into that leaves the project manageable.
 */
async function assertOwnerRemovable(
	req: ApiRequest,
	projectId: string,
	target: { role: ProjectRole },
	action: 'demote' | 'remove'
): Promise<void> {
	const { ctx } = requireCaller(req);
	const page = await req.deps.projects.listProjectMembers(ctx, projectId, { limit: 200 });
	const decision = checkOwnerRemoval({
		target: { role: target.role },
		allMembers: page.items.map((m) => ({ role: m.role })),
		confirmed: req.url.searchParams.get('confirm') === 'true'
	});

	if (decision === 'sole_owner') {
		apiError(
			409,
			ApiErrorCode.CONFLICT,
			`Cannot ${action} the sole owner of a project. Assign another owner first, or use reclaim to add a co-owner.`
		);
	}
	if (decision === 'needs_confirm') {
		apiError(
			409,
			ApiErrorCode.CONFLICT,
			`${action === 'demote' ? 'Demoting' : 'Removing'} another project owner requires explicit confirmation. Retry with ?confirm=true.`
		);
	}
}

export const updateProjectMemberRole: ApiHandler = async (req) => {
	const { id, userId } = requireParams(req.params, 'id', 'userId');
	const { ctx } = requireCaller(req);
	await requireCanManage(req, id, 'members');
	const { role } = await parseBody(req.request, UpdateProjectMemberBodySchema);

	// Demoting an owner reduces the owner count exactly like removing one, so
	// it runs the same guard DELETE does. Without this a sole owner can PATCH
	// themselves to `viewer` and lock the project — `canManage`,
	// `canEditProjectSettings` and `canEdit` all go false at once.
	return serializeOwnerChanges(id, async () => {
		if (role !== 'owner') {
			const target = await req.deps.projects.getProjectMember(ctx, id, userId);
			if (target?.role === 'owner') {
				await assertOwnerRemovable(req, id, target, 'demote');
			}
		}

		const outcome = await applyHandEdit(
			reconcileDepsOf(req.deps, req.log),
			userId,
			{ kind: 'set_role', target: await projectTarget(req, id), role },
			ctx
		);
		// The row may still hold a higher role a group grants; say which one it kept.
		if (outcome.kind === 'applied') return { body: { role: outcome.effective } };

		await req.deps.projects.updateProjectMemberRole(ctx, id, userId, role);
		return noContent();
	});
};

export const removeProjectMember: ApiHandler = async (req) => {
	const { id, userId } = requireParams(req.params, 'id', 'userId');
	const { ctx } = requireCaller(req);
	await requireCanManage(req, id, 'members');

	return serializeOwnerChanges(id, async () => {
		const target = await req.deps.projects.getProjectMember(ctx, id, userId);
		// Idempotent: already gone, or never there.
		if (!target) return noContent();

		if (target.role === 'owner') {
			await assertOwnerRemovable(req, id, target, 'remove');
		}

		const deps = reconcileDepsOf(req.deps, req.log);
		const outcome = await applyHandEdit(
			deps,
			userId,
			{ kind: 'remove', target: await projectTarget(req, id) },
			ctx
		);
		if (outcome.kind === 'managed') await refuseManagedMembership(deps, outcome.sources);

		await req.deps.projects.removeProjectMember(ctx, id, userId);
		return noContent();
	});
};

async function projectTarget(
	req: ApiRequest,
	projectId: string
): Promise<{ kind: 'project'; projectId: string; orgId: string }> {
	// As system: the caller passed `requireCanManage`, and an instance admin's own session does
	// not see a private project it is not in.
	const project = await req.deps.projects.getProject(SYSTEM_CONTEXT, projectId);
	if (!project) apiError(404, ApiErrorCode.NOT_FOUND, 'Project not found');
	return { kind: 'project', projectId, orgId: project.orgId };
}
