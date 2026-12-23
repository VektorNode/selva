import * as path from 'node:path';
import type { Group, IGroupStore, ListOptions, Page, RequestContext } from '@selvajs/platform';
import { ERASED_ACTOR_ID, ProviderError } from '@selvajs/platform';
import { CachedJsonFile } from './fsJson.js';
import { applyOrder, paginate } from './pagination.js';

interface StoredGroup extends Group {
	members: string[];
	/** Directory groups only: when a refresh or a sign-in last wrote the members. */
	membersSyncedAt?: string;
}

interface GroupsFile {
	version: 1;
	groups: StoredGroup[];
}

const empty = (): GroupsFile => ({ version: 1, groups: [] });

function toGroup({ members: _m, membersSyncedAt: _s, ...group }: StoredGroup): Group {
	// Callers get a copy: the cached object is the store's own state.
	return structuredClone(group);
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** `groups.json` under `DATA_PATH`. One process, like every local store. */
export class LocalGroupStore implements IGroupStore {
	private readonly file: CachedJsonFile<GroupsFile>;

	static fromEnv(env: Record<string, string | undefined>): LocalGroupStore {
		if (!env.DATA_PATH) throw new Error('Missing required env var: DATA_PATH');
		return new LocalGroupStore(path.join(env.DATA_PATH, 'groups.json'));
	}

	constructor(filePath: string) {
		this.file = new CachedJsonFile(filePath, empty);
	}

	async listGroups(_ctx: RequestContext, orgId: string, opts?: ListOptions): Promise<Page<Group>> {
		const { groups } = await this.file.get();
		const inOrg = groups.filter((g) => g.orgId === orgId).map(toGroup);
		return paginate(applyOrder(inOrg, opts), opts);
	}

	async getGroup(_ctx: RequestContext, id: string): Promise<Group | null> {
		const { groups } = await this.file.get();
		const found = groups.find((g) => g.id === id);
		return found ? toGroup(found) : null;
	}

	async createGroup(_ctx: RequestContext, group: Group): Promise<void> {
		const file = await this.file.get();
		if (file.groups.some((g) => g.id === group.id)) {
			throw new ProviderError(`Group '${group.id}' already exists`, 409);
		}
		this.assertNameFree(file, group.orgId, group.name, group.id);
		file.groups.push({ ...structuredClone(group), members: [] });
		await this.file.write(file);
	}

	async updateGroup(
		_ctx: RequestContext,
		id: string,
		patch: Partial<Pick<Group, 'name' | 'grants' | 'directory'>> & { updatedBy: string }
	): Promise<void> {
		const file = await this.file.get();
		const group = this.require(file, id);
		if (patch.name !== undefined) {
			this.assertNameFree(file, group.orgId, patch.name, id);
			group.name = patch.name;
		}
		if (patch.grants !== undefined) group.grants = structuredClone(patch.grants);
		if (patch.directory !== undefined) {
			group.directory = structuredClone(patch.directory);
			if (!group.directory) delete group.membersSyncedAt;
		}
		group.updatedBy = patch.updatedBy;
		group.updatedAt = new Date().toISOString();
		await this.file.write(file);
	}

	async deleteGroup(_ctx: RequestContext, id: string): Promise<void> {
		const file = await this.file.get();
		const before = file.groups.length;
		file.groups = file.groups.filter((g) => g.id !== id);
		if (file.groups.length !== before) await this.file.write(file);
	}

	async listMembers(_ctx: RequestContext, groupId: string): Promise<string[]> {
		const file = await this.file.get();
		return [...this.require(file, groupId).members];
	}

	async setMembers(
		_ctx: RequestContext,
		groupId: string,
		userIds: readonly string[]
	): Promise<{ added: string[]; removed: string[] }> {
		const file = await this.file.get();
		const group = this.require(file, groupId);
		const next = [...new Set(userIds)];
		const before = new Set(group.members);
		const after = new Set(next);
		const added = next.filter((id) => !before.has(id));
		const removed = group.members.filter((id) => !after.has(id));
		// A directory group records the sync even when nothing changed.
		if (added.length === 0 && removed.length === 0 && !group.directory) {
			return { added, removed };
		}
		group.members = next;
		if (group.directory) group.membersSyncedAt = new Date().toISOString();
		await this.file.write(file);
		return { added, removed };
	}

	async listGroupsForUser(_ctx: RequestContext, userId: string): Promise<Group[]> {
		const { groups } = await this.file.get();
		return groups.filter((g) => g.members.includes(userId)).map(toGroup);
	}

	async listGroupsByDirectory(
		_ctx: RequestContext,
		provider: string,
		externalId: string
	): Promise<Group[]> {
		const { groups } = await this.file.get();
		return groups
			.filter((g) => g.directory?.provider === provider && g.directory.externalId === externalId)
			.map(toGroup);
	}

	async removeProjectGrants(_ctx: RequestContext, projectId: string): Promise<string[]> {
		const file = await this.file.get();
		const affected: string[] = [];
		for (const group of file.groups) {
			const kept = group.grants.projects.filter((p) => p.projectId !== projectId);
			if (kept.length === group.grants.projects.length) continue;
			group.grants.projects = kept;
			affected.push(group.id);
		}
		if (affected.length > 0) await this.file.write(file);
		return affected;
	}

	async removeUserFromOrgManualGroups(
		_ctx: RequestContext,
		orgId: string,
		userId: string
	): Promise<void> {
		const file = await this.file.get();
		let changed = false;
		for (const group of file.groups) {
			if (group.orgId !== orgId || group.directory || !group.members.includes(userId)) continue;
			group.members = group.members.filter((id) => id !== userId);
			changed = true;
		}
		if (changed) await this.file.write(file);
	}

	async deleteForOrg(_ctx: RequestContext, orgId: string): Promise<void> {
		const file = await this.file.get();
		const before = file.groups.length;
		file.groups = file.groups.filter((g) => g.orgId !== orgId);
		if (file.groups.length !== before) await this.file.write(file);
	}

	async eraseUser(_ctx: RequestContext, userId: string): Promise<void> {
		const file = await this.file.get();
		let changed = false;
		for (const group of file.groups) {
			if (group.members.includes(userId)) {
				group.members = group.members.filter((id) => id !== userId);
				changed = true;
			}
			if (group.createdBy === userId) {
				group.createdBy = ERASED_ACTOR_ID;
				changed = true;
			}
			if (group.updatedBy === userId) {
				group.updatedBy = ERASED_ACTOR_ID;
				changed = true;
			}
		}
		if (changed) await this.file.write(file);
	}

	private require(file: GroupsFile, id: string): StoredGroup {
		const group = file.groups.find((g) => g.id === id);
		if (!group) throw new ProviderError(`Group '${id}' not found`, 404);
		return group;
	}

	private assertNameFree(file: GroupsFile, orgId: string, name: string, selfId: string): void {
		if (file.groups.some((g) => g.orgId === orgId && g.id !== selfId && sameName(g.name, name))) {
			throw new ProviderError(`A group named '${name}' already exists in this org`, 409);
		}
	}
}
