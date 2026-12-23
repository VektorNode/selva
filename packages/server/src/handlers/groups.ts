/**
 * Groups of the acting org: list, create, read, change, delete, and the members of a manual
 * group.
 *
 * Every handler needs a browser session, `manage_org_members` and the acting org. A change to
 * grants or members also needs the rights for everything the group grants (`requireCanGrant`),
 * since a group expands into ordinary rows.
 */

import {
	apiError,
	ApiErrorCode,
	collection,
	created,
	noContent,
	parseBody,
	parseListOptions,
	requireParams,
	requireSession,
	CreateGroupBodySchema,
	SetGroupMembersBodySchema,
	UpdateGroupBodySchema
} from '../api/index.js';
import type { ApiHandler, ApiRequest } from '../api/index.js';
import {
	SYSTEM_CONTEXT,
	actorOf,
	type Group,
	type GroupGrants,
	type RequestContext
} from '@selvajs/platform';
import { requireActingOrg, requireCanGrant, requireManageOrgMembers } from '../access/index.js';
import {
	changeGroupMembers,
	lastKnownDirectoryMembers,
	reconcileDepsOf,
	reconcileUsers,
	type GroupDeps
} from '../provisioning/index.js';

const SESSION_ONLY = 'Groups are managed from the web app, not with an API key.';

interface GroupScope {
	ctx: RequestContext;
	orgId: string;
	deps: GroupDeps;
}

function requireGroupScope(req: ApiRequest): GroupScope {
	requireSession(req, SESSION_ONLY);
	requireManageOrgMembers(req);
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);
	const groups = req.deps.data.groups;
	if (!groups) apiError(404, ApiErrorCode.NOT_FOUND, 'Groups are not available on this instance.');
	const deps = {
		...reconcileDepsOf(req.deps, req.log),
		groups,
		directory: req.deps.auth.directory
	};
	return { ctx, orgId, deps };
}

/** A group of another org reads as missing. */
async function requireGroup(scope: GroupScope, groupId: string): Promise<Group> {
	const group = await scope.deps.groups.getGroup(SYSTEM_CONTEXT, groupId);
	if (!group || group.orgId !== scope.orgId)
		apiError(404, ApiErrorCode.NOT_FOUND, 'Group not found');
	return group;
}

/** The directory link a body asks for, refused unless an instance admin linked that group. */
async function resolveDirectory(
	scope: GroupScope,
	requested: { externalId: string }
): Promise<{ provider: string; externalId: string; displayName: string }> {
	const directory = scope.deps.directory;
	const linked = directory
		? (await directory.listLinkedGroups()).find((g) => g.externalId === requested.externalId)
		: undefined;
	if (!directory || !linked) {
		apiError(
			422,
			ApiErrorCode.UNPROCESSABLE,
			'That directory group is not linked to this instance.'
		);
	}
	return { provider: directory.id, externalId: linked.externalId, displayName: linked.displayName };
}

const EMPTY_GRANTS: GroupGrants = { orgRole: null, projects: [] };

export const listGroups: ApiHandler = async (req) => {
	const scope = requireGroupScope(req);
	const page = await scope.deps.groups.listGroups(
		SYSTEM_CONTEXT,
		scope.orgId,
		parseListOptions(req.url)
	);
	const linked = new Map(
		((await scope.deps.directory?.listLinkedGroups()) ?? []).map((g) => [
			g.externalId,
			g.displayName
		])
	);
	const items = await Promise.all(
		page.items.map(async (g) => ({
			id: g.id,
			name: g.name,
			directory: g.directory
				? {
						externalId: g.directory.externalId,
						displayName: linked.get(g.directory.externalId) ?? null
					}
				: null,
			grants: g.grants,
			memberCount: (await scope.deps.groups.listMembers(SYSTEM_CONTEXT, g.id)).length
		}))
	);
	return collection({ ...page, items });
};

export const createGroup: ApiHandler = async (req) => {
	const scope = requireGroupScope(req);
	const input = await parseBody(req.request, CreateGroupBodySchema);
	const grants = input.grants ?? EMPTY_GRANTS;
	await requireCanGrant(req, scope.orgId, grants);
	const directory = input.directory ? await resolveDirectory(scope, input.directory) : null;

	const now = new Date().toISOString();
	const actor = scope.ctx.userId;
	const group: Group = {
		id: crypto.randomUUID(),
		orgId: scope.orgId,
		name: input.name,
		directory: directory && { provider: directory.provider, externalId: directory.externalId },
		grants,
		createdAt: now,
		createdBy: actor,
		updatedAt: now,
		updatedBy: actor
	};
	await scope.deps.groups.createGroup(SYSTEM_CONTEXT, group);
	await scope.deps.events.emit({
		type: 'group.created',
		groupId: group.id,
		orgId: scope.orgId,
		...actorOf(scope.ctx)
	});

	if (directory) {
		const members = await lastKnownDirectoryMembers(
			scope.deps.groups,
			directory.provider,
			directory.externalId,
			group.id
		);
		await changeGroupMembers(scope.deps, scope.ctx, group, members);
	}
	return created(group);
};

export const getGroup: ApiHandler = async (req) => {
	const { groupId } = requireParams(req.params, 'orgId', 'groupId');
	const scope = requireGroupScope(req);
	const group = await requireGroup(scope, groupId);
	const memberIds = await scope.deps.groups.listMembers(SYSTEM_CONTEXT, group.id);
	// Names only, never emails, as the project member list does.
	const profiles = await req.deps.userProfile.getProfiles(SYSTEM_CONTEXT, memberIds);
	const names = new Map(profiles.map((p) => [p.userId, p.displayName]));
	return {
		body: {
			...group,
			members: memberIds.map((userId) => ({ userId, displayName: names.get(userId) ?? null }))
		}
	};
};

export const updateGroup: ApiHandler = async (req) => {
	const { groupId } = requireParams(req.params, 'orgId', 'groupId');
	const scope = requireGroupScope(req);
	const patch = await parseBody(req.request, UpdateGroupBodySchema);
	const before = await requireGroup(scope, groupId);

	const grantsChange = patch.grants !== undefined;
	const directoryChange = patch.directory !== undefined;
	if (grantsChange || directoryChange) {
		await requireCanGrant(req, scope.orgId, before.grants, patch.grants ?? before.grants);
	}
	const directory =
		patch.directory === undefined
			? before.directory
			: patch.directory === null
				? null
				: await resolveDirectory(scope, patch.directory);
	const nextDirectory = directory && {
		provider: directory.provider,
		externalId: directory.externalId
	};

	await scope.deps.groups.updateGroup(SYSTEM_CONTEXT, groupId, {
		...(patch.name !== undefined ? { name: patch.name } : {}),
		...(grantsChange ? { grants: patch.grants } : {}),
		...(directoryChange ? { directory: nextDirectory } : {}),
		updatedBy: scope.ctx.userId
	});
	const changed = (['name', 'grants', 'directory'] as const).filter((k) => patch[k] !== undefined);
	await scope.deps.events.emit({
		type: 'group.updated',
		groupId,
		orgId: scope.orgId,
		...actorOf(scope.ctx),
		changed
	});

	const relinked =
		nextDirectory &&
		(before.directory?.provider !== nextDirectory.provider ||
			before.directory?.externalId !== nextDirectory.externalId);
	let diff = { added: [] as string[], removed: [] as string[] };
	if (relinked) {
		// Linking hands the members to the directory. Unlinking keeps them, frozen, as a manual group.
		const members = await lastKnownDirectoryMembers(
			scope.deps.groups,
			nextDirectory.provider,
			nextDirectory.externalId,
			groupId
		);
		diff = await changeGroupMembers(scope.deps, scope.ctx, before, members);
	}
	if (grantsChange) {
		const members = await scope.deps.groups.listMembers(SYSTEM_CONTEXT, groupId);
		const done = new Set([...diff.added, ...diff.removed]);
		await reconcileUsers(
			scope.deps,
			members.filter((m) => !done.has(m))
		);
	}

	return { body: await scope.deps.groups.getGroup(SYSTEM_CONTEXT, groupId) };
};

export const deleteGroup: ApiHandler = async (req) => {
	const { groupId } = requireParams(req.params, 'orgId', 'groupId');
	const scope = requireGroupScope(req);
	const group = await requireGroup(scope, groupId);
	// Deleting a group that grants `admin` demotes its members, which only an owner may do.
	await requireCanGrant(req, scope.orgId, group.grants);

	const affected = new Set([
		...((await scope.deps.provenance?.usersWithSource(SYSTEM_CONTEXT, {
			kind: 'group',
			groupId
		})) ?? []),
		...(await scope.deps.groups.listMembers(SYSTEM_CONTEXT, groupId))
	]);
	await scope.deps.groups.deleteGroup(SYSTEM_CONTEXT, groupId);
	await scope.deps.events.emit({
		type: 'group.deleted',
		groupId,
		orgId: scope.orgId,
		...actorOf(scope.ctx)
	});
	await reconcileUsers(scope.deps, affected);
	return noContent();
};

export const setGroupMembers: ApiHandler = async (req) => {
	const { groupId } = requireParams(req.params, 'orgId', 'groupId');
	const scope = requireGroupScope(req);
	const group = await requireGroup(scope, groupId);
	if (group.directory) {
		apiError(
			409,
			ApiErrorCode.DIRECTORY_GROUP,
			'This group’s members come from the directory and can’t be changed here.'
		);
	}
	await requireCanGrant(req, scope.orgId, group.grants);
	const { userIds } = await parseBody(req.request, SetGroupMembersBodySchema);
	// A manual group never pulls someone into the org: that is what an invite is for.
	for (const userId of new Set(userIds)) {
		if (!(await req.deps.orgs.getOrgMember(SYSTEM_CONTEXT, scope.orgId, userId))) {
			apiError(
				400,
				ApiErrorCode.VALIDATION_FAILED,
				'Only members of this organization can be put in one of its groups.'
			);
		}
	}

	const diff = await changeGroupMembers(scope.deps, scope.ctx, group, userIds);
	return { body: diff };
};
