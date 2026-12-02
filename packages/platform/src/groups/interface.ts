import type { RequestContext } from '../context.js';
import type { ListOptions, Page } from '../pagination.js';
import type { Group } from './types.js';

/**
 * Named sets of users with grants, scoped to one org. The server expands them into ordinary
 * org and project rows; nothing that checks access reads this store.
 *
 * Written only with `SYSTEM_CONTEXT` after a gate has passed. Deletion is hard: a group carries
 * no history worth keeping, and its audit events carry `groupId`.
 */
export interface IGroupStore {
	listGroups(ctx: RequestContext, orgId: string, opts?: ListOptions): Promise<Page<Group>>;
	getGroup(ctx: RequestContext, id: string): Promise<Group | null>;
	/** 409 `ProviderError` on a duplicate name (case-insensitive) within the org. */
	createGroup(ctx: RequestContext, group: Group): Promise<void>;
	/** 404 for an unknown id; 409 when a rename collides. */
	updateGroup(
		ctx: RequestContext,
		id: string,
		patch: Partial<Pick<Group, 'name' | 'grants' | 'directory'>> & { updatedBy: string }
	): Promise<void>;
	/** Hard delete: nothing references a group once the reconcile has dropped its sources. */
	deleteGroup(ctx: RequestContext, id: string): Promise<void>;

	listMembers(ctx: RequestContext, groupId: string): Promise<string[]>;
	/** Replaces the member set; returns the difference so the caller reconciles only those. */
	setMembers(
		ctx: RequestContext,
		groupId: string,
		userIds: readonly string[]
	): Promise<{ added: string[]; removed: string[] }>;

	listGroupsForUser(ctx: RequestContext, userId: string): Promise<Group[]>;
	listGroupsByDirectory(
		ctx: RequestContext,
		provider: string,
		externalId: string
	): Promise<Group[]>;

	/** Drops grants naming the project; returns the ids of groups that had one. */
	removeProjectGrants(ctx: RequestContext, projectId: string): Promise<string[]>;
	/** Removes `userId` from the org's manual groups. Directory groups are left to the directory. */
	removeUserFromOrgManualGroups(ctx: RequestContext, orgId: string, userId: string): Promise<void>;
	deleteForOrg(ctx: RequestContext, orgId: string): Promise<void>;
	/** Drops the user from every group's members and tombstones them in `createdBy`/`updatedBy`. */
	eraseUser(ctx: RequestContext, userId: string): Promise<void>;
}
