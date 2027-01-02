import type {
	IProjectStore,
	IEventSink,
	Project,
	ProjectMember,
	ProjectRole,
	RequestContext,
	ListOptions,
	Page
} from '@selvajs/platform';
import { ERASED_ACTOR_ID, ProviderError, actorOf, NoopEventSink } from '@selvajs/platform';
import type { ClientBundle } from './client.js';
import { SupabasePlatformProjectGrantStore } from './SupabasePlatformProjectGrantStore.js';
import { mapPostgrestError } from './errors.js';
import { nextCursorFromRange, orderColumn, toRange } from './pagination.js';
import { stampSoftDelete, stampUpdate } from './rowStamp.js';

/** Explicit column list for `projects` — every field `rowToProject` consumes. */
const PROJECT_COLUMNS =
	'id, org_id, name, slug, description, visibility, owner_id, created_by, updated_by, auto_join_on_upload, created_at, updated_at, deleted_at';
/** Explicit column list for `project_members` — every field `rowToProjectMember` consumes. */
const PROJECT_MEMBER_COLUMNS =
	'project_id, user_id, role, joined_at, updated_at, updated_by, deleted_at';

/**
 * Project + project-membership store backed by Postgres. Visibility (public /
 * org / private) is enforced by the `visible_project()` RLS helper. Access
 * predicates (canEdit / canManage / canView) live in `@selvajs/platform/access`;
 * the route layer composes them with pre-loaded entities.
 */
export class SupabaseProjectStore implements IProjectStore {
	private readonly events: IEventSink;

	/** Grants have no soft-delete: deleting a project removes its grants, as in the local provider. */
	private readonly grants: SupabasePlatformProjectGrantStore;

	constructor(
		private readonly clients: ClientBundle,
		events: IEventSink = new NoopEventSink()
	) {
		this.events = events;
		this.grants = new SupabasePlatformProjectGrantStore(clients);
	}

	async listProjects(
		ctx: RequestContext,
		orgId: string,
		opts?: ListOptions
	): Promise<Page<Project>> {
		const range = toRange(opts);
		const direction = opts?.orderDir ?? 'desc';
		const { data, error, count } = await this.clients
			.forRequest(ctx)
			.from('projects')
			.select(PROJECT_COLUMNS, { count: 'exact' })
			.eq('org_id', orgId)
			.is('deleted_at', null)
			.order(orderColumn(opts?.orderBy), { ascending: direction === 'asc' })
			.range(range.from, range.to);
		if (error) throw mapPostgrestError(error);
		const items = (data ?? []).map(rowToProject);
		return { items, nextCursor: nextCursorFromRange(range, items.length, count) };
	}

	async getProject(ctx: RequestContext, id: string): Promise<Project | null> {
		const { data, error } = await this.clients
			.forRequest(ctx)
			.from('projects')
			.select(PROJECT_COLUMNS)
			.eq('id', id)
			.is('deleted_at', null)
			.maybeSingle();
		if (error) throw mapPostgrestError(error);
		return data ? rowToProject(data) : null;
	}

	async getProjectBySlug(
		ctx: RequestContext,
		orgId: string,
		slug: string
	): Promise<Project | null> {
		const { data, error } = await this.clients
			.forRequest(ctx)
			.from('projects')
			.select(PROJECT_COLUMNS)
			.eq('org_id', orgId)
			.eq('slug', slug)
			.is('deleted_at', null)
			.maybeSingle();
		if (error) throw mapPostgrestError(error);
		return data ? rowToProject(data) : null;
	}

	async createProject(ctx: RequestContext, project: Project): Promise<void> {
		const client = this.clients.serviceClient;
		const { error } = await client.from('projects').insert(projectToRow(project));
		if (error) throw mapPostgrestError(error);

		// Upsert: a stale soft-deleted row from a prior project with this id
		// gets reactivated instead of blocking creation.
		const { error: memberError } = await client.from('project_members').upsert(
			{
				project_id: project.id,
				user_id: project.ownerId,
				role: 'owner',
				joined_at: new Date().toISOString(),
				deleted_at: null
			},
			{ onConflict: 'project_id,user_id' }
		);
		if (memberError) throw mapPostgrestError(memberError);
		await this.events.emit({
			type: 'project.created',
			projectId: project.id,
			orgId: project.orgId,
			...actorOf(ctx)
		});
	}

	async updateProject(
		ctx: RequestContext,
		id: string,
		patch: Partial<
			Pick<Project, 'name' | 'slug' | 'description' | 'visibility' | 'autoJoinOnUpload'>
		>
	): Promise<void> {
		const row: Record<string, unknown> = {};
		if (patch.name !== undefined) row.name = patch.name;
		if (patch.slug !== undefined) row.slug = patch.slug;
		if (patch.description !== undefined) row.description = patch.description;
		if (patch.visibility !== undefined) row.visibility = patch.visibility;
		if (patch.autoJoinOnUpload !== undefined) row.auto_join_on_upload = patch.autoJoinOnUpload;
		if (Object.keys(row).length === 0) return;
		Object.assign(row, stampUpdate(ctx));

		const { data, error } = await this.clients.serviceClient
			.from('projects')
			.update(row)
			.eq('id', id)
			.is('deleted_at', null)
			.select('id');
		if (error) throw mapPostgrestError(error);
		if (!data || data.length === 0) throw new ProviderError(`Project '${id}' not found`, 404);
	}

	async deleteProject(ctx: RequestContext, id: string): Promise<void> {
		// Soft-delete cascades in app code, not via FK: project → project_members,
		// definitions. FK CASCADE only fires on a real DELETE.
		const client = this.clients.serviceClient;
		const stampRow = stampSoftDelete(ctx);

		const { data, error } = await client
			.from('projects')
			.update(stampRow)
			.eq('id', id)
			.is('deleted_at', null)
			.select('id');
		if (error) throw mapPostgrestError(error);
		if (!data || data.length === 0) throw new ProviderError(`Project '${id}' not found`, 404);

		const { error: pmErr } = await client
			.from('project_members')
			.update(stampRow)
			.eq('project_id', id)
			.is('deleted_at', null);
		if (pmErr) throw mapPostgrestError(pmErr);

		// Cascades to definitions inline instead of delegating to the definition
		// store, to avoid a cross-store constructor dependency. Must stay in sync
		// with SupabaseDefinitionStore.deleteByProject.
		const { data: deletedDefs, error: defErr } = await client
			.from('definitions')
			.update(stampRow)
			.eq('project_id', id)
			.is('deleted_at', null)
			.select('guid');
		if (defErr) throw mapPostgrestError(defErr);
		for (const row of deletedDefs ?? []) {
			await this.events.emit({
				type: 'definition.deleted',
				definitionId: row.guid,
				...actorOf(ctx)
			});
		}

		await this.grants.deleteByProject(ctx, id);

		await this.events.emit({ type: 'project.deleted', projectId: id, ...actorOf(ctx) });
	}

	async reactivateProject(
		ctx: RequestContext,
		orgId: string,
		slug: string
	): Promise<Project | null> {
		const client = this.clients.serviceClient;

		// `.not('deleted_at', 'is', null)` guards against clobbering a live row;
		// the unique constraint on (org_id, slug) means at most one tombstone exists.
		const { data, error } = await client
			.from('projects')
			.update({ deleted_at: null })
			.eq('org_id', orgId)
			.eq('slug', slug)
			.not('deleted_at', 'is', null)
			.select(PROJECT_COLUMNS)
			.maybeSingle();
		if (error) throw mapPostgrestError(error);
		if (!data) return null;

		// deleteProject cascades the soft-delete to project_members; undo it here too.
		if (data.owner_id) {
			const { error: pmErr } = await client
				.from('project_members')
				.update({ deleted_at: null })
				.eq('project_id', data.id)
				.eq('user_id', data.owner_id)
				.not('deleted_at', 'is', null);
			if (pmErr) throw mapPostgrestError(pmErr);
		}

		const project = rowToProject(data);
		await this.events.emit({
			type: 'project.created',
			projectId: project.id,
			orgId: project.orgId,
			...actorOf(ctx)
		});
		return project;
	}

	// ============================================================================
	// Project members
	// ============================================================================
	async listProjectMembers(
		ctx: RequestContext,
		projectId: string,
		opts?: ListOptions
	): Promise<Page<ProjectMember>> {
		const range = toRange(opts);
		const { data, error, count } = await this.clients
			.forRequest(ctx)
			.from('project_members')
			.select(PROJECT_MEMBER_COLUMNS, { count: 'exact' })
			.eq('project_id', projectId)
			.is('deleted_at', null)
			.order('joined_at', { ascending: (opts?.orderDir ?? 'desc') === 'asc' })
			.range(range.from, range.to);
		if (error) throw mapPostgrestError(error);
		const items = (data ?? []).map(rowToProjectMember);
		return { items, nextCursor: nextCursorFromRange(range, items.length, count) };
	}

	async getProjectMember(
		ctx: RequestContext,
		projectId: string,
		userId: string
	): Promise<ProjectMember | null> {
		const { data, error } = await this.clients
			.forRequest(ctx)
			.from('project_members')
			.select(PROJECT_MEMBER_COLUMNS)
			.eq('project_id', projectId)
			.eq('user_id', userId)
			.is('deleted_at', null)
			.maybeSingle();
		if (error) throw mapPostgrestError(error);
		return data ? rowToProjectMember(data) : null;
	}

	async getProjectMembersFor(
		ctx: RequestContext,
		projectIds: readonly string[],
		userId: string
	): Promise<Map<string, ProjectMember | null>> {
		const result = new Map<string, ProjectMember | null>(projectIds.map((id) => [id, null]));
		if (projectIds.length === 0) return result;

		const { data, error } = await this.clients
			.forRequest(ctx)
			.from('project_members')
			.select(PROJECT_MEMBER_COLUMNS)
			.in('project_id', [...projectIds])
			.eq('user_id', userId)
			.is('deleted_at', null);
		if (error) throw mapPostgrestError(error);
		for (const row of data ?? []) result.set(row.project_id, rowToProjectMember(row));
		return result;
	}

	// One head count per project, in parallel: tallying selected rows would be capped
	// by PostgREST's max-rows, and grouped aggregates are off by default.
	async countProjectMembers(
		ctx: RequestContext,
		projectIds: readonly string[]
	): Promise<Map<string, number>> {
		const client = this.clients.forRequest(ctx);
		const counts = await Promise.all(
			projectIds.map(async (projectId) => {
				const { count, error } = await client
					.from('project_members')
					.select('user_id', { count: 'exact', head: true })
					.eq('project_id', projectId)
					.is('deleted_at', null);
				if (error) throw mapPostgrestError(error);
				return [projectId, count ?? 0] as const;
			})
		);
		return new Map(counts);
	}

	async addProjectMember(ctx: RequestContext, member: ProjectMember): Promise<void> {
		// Upsert reactivates a prior soft-deleted row instead of throwing duplicate-key.
		const row: Record<string, unknown> = {
			...projectMemberToRow(member),
			deleted_at: null,
			...stampUpdate(ctx)
		};
		const { error } = await this.clients.serviceClient
			.from('project_members')
			.upsert(row, { onConflict: 'project_id,user_id' });
		if (error) throw mapPostgrestError(error);
		await this.events.emit({
			type: 'project_member.added',
			projectId: member.projectId,
			userId: member.userId,
			...actorOf(ctx)
		});
	}

	async updateProjectMemberRole(
		ctx: RequestContext,
		projectId: string,
		userId: string,
		role: ProjectRole
	): Promise<void> {
		const row: Record<string, unknown> = { role, ...stampUpdate(ctx) };
		const { data, error } = await this.clients.serviceClient
			.from('project_members')
			.update(row)
			.eq('project_id', projectId)
			.eq('user_id', userId)
			.is('deleted_at', null)
			.select('user_id');
		if (error) throw mapPostgrestError(error);
		if (!data || data.length === 0)
			throw new ProviderError(`Project member '${userId}' not found`, 404);
		await this.events.emit({
			type: 'project_member.role_changed',
			projectId,
			userId,
			role,
			...actorOf(ctx)
		});
	}

	async removeProjectMember(ctx: RequestContext, projectId: string, userId: string): Promise<void> {
		const { data, error } = await this.clients.serviceClient
			.from('project_members')
			.update(stampSoftDelete(ctx))
			.eq('project_id', projectId)
			.eq('user_id', userId)
			.is('deleted_at', null)
			.select('user_id');
		if (error) throw mapPostgrestError(error);
		// No row: not a member. Not a removal to record.
		if (!data || data.length === 0) return;
		await this.events.emit({
			type: 'project_member.removed',
			projectId,
			userId,
			...actorOf(ctx)
		});
	}
}

// ============================================================================
// Row ↔ domain mappers
// ============================================================================
//
// `created_by` / `updated_by` FK to `auth.users(id)` ON DELETE SET NULL, so they
// go NULL when that user is deleted. Mappers fall back to owner_id (Project) or
// user_id / joined_at (ProjectMember) to keep the domain type non-nullable.

interface ProjectRow {
	id: string;
	org_id: string;
	name: string;
	slug: string;
	description: string | null;
	visibility: Project['visibility'];
	owner_id: string | null;
	created_by?: string | null;
	updated_by?: string | null;
	auto_join_on_upload?: boolean | null;
	created_at: string;
	updated_at: string;
	deleted_at?: string | null;
}

interface ProjectMemberRow {
	project_id: string;
	user_id: string;
	role: ProjectRole;
	joined_at: string;
	updated_at?: string | null;
	updated_by?: string | null;
	deleted_at?: string | null;
}

function rowToProject(row: ProjectRow): Project {
	const owner = row.owner_id ?? ERASED_ACTOR_ID;
	return {
		id: row.id,
		orgId: row.org_id,
		name: row.name,
		slug: row.slug,
		description: row.description ?? undefined,
		visibility: row.visibility,
		ownerId: owner,
		createdBy: row.created_by ?? owner,
		updatedBy: row.updated_by ?? owner,
		autoJoinOnUpload: row.auto_join_on_upload ?? false,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
		deletedAt: row.deleted_at ?? null
	};
}

function projectToRow(p: Project): ProjectRow {
	return {
		id: p.id,
		org_id: p.orgId,
		name: p.name,
		slug: p.slug,
		description: p.description ?? null,
		visibility: p.visibility,
		owner_id: p.ownerId,
		created_by: p.createdBy,
		updated_by: p.updatedBy,
		auto_join_on_upload: p.autoJoinOnUpload,
		created_at: p.createdAt,
		updated_at: p.updatedAt,
		deleted_at: p.deletedAt ?? null
	};
}

function rowToProjectMember(row: ProjectMemberRow): ProjectMember {
	return {
		projectId: row.project_id,
		userId: row.user_id,
		role: row.role,
		joinedAt: row.joined_at,
		updatedAt: row.updated_at ?? row.joined_at,
		updatedBy: row.updated_by ?? row.user_id,
		deletedAt: row.deleted_at ?? null
	};
}

function projectMemberToRow(m: ProjectMember): ProjectMemberRow {
	return {
		project_id: m.projectId,
		user_id: m.userId,
		role: m.role,
		joined_at: m.joinedAt
	};
}
