import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
	DirectoryLink,
	LinkedDirectoryGroup,
	NewUserDefaults,
	PlatformPermission
} from '@selvajs/platform';
import { ERASED_ACTOR_ID } from '@selvajs/platform';
import { CachedJsonFile } from '@selvajs/local-provider';

// ============================================================================
// entra-links.json
// ============================================================================

export type LinkedVia = 'signin' | 'auto' | 'picker' | 'refresh' | 'import';

export interface StoredLink {
	oid: string;
	userId: string;
	kind: DirectoryLink['kind'];
	linkedAt: string;
	linkedVia: LinkedVia;
	managed: boolean;
	disabledByDirectory: boolean;
	/** The latest `roles` claim; empty until a sign-in brings one. */
	roles: string[];
	rolesAt?: string;
}

/** A header-auth import waiting for its first Entra sign-in. */
export interface PendingLink {
	userId: string;
	/** Lower-cased sign-in name. */
	upn: string;
	createdAt: string;
}

interface LinksFile {
	version: 1;
	tenantId: string;
	links: StoredLink[];
	pending: PendingLink[];
}

/**
 * `(tid, oid) → userId` and the bookkeeping per link. One tenant per file: links from another
 * tenant name other people, so a mismatch stops startup.
 */
export class EntraLinkStore {
	private readonly file: CachedJsonFile<LinksFile>;

	constructor(
		readonly filePath: string,
		private readonly tenantId: string
	) {
		this.file = new CachedJsonFile(filePath, () => ({
			version: 1,
			tenantId,
			links: [],
			pending: []
		}));
	}

	/** Throws when the file on disk belongs to another tenant. Synchronous, for `fromEnv`. */
	assertTenant(): void {
		if (!fs.existsSync(this.filePath)) return;
		const onDisk = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Partial<LinksFile>;
		if (onDisk.tenantId && onDisk.tenantId !== this.tenantId) {
			throw new Error(
				`${path.basename(this.filePath)} belongs to tenant ${onDisk.tenantId}, but ENTRA_TENANT_ID is ` +
					`${this.tenantId}. Its links name people of the other tenant: move the file away to start over.`
			);
		}
	}

	async byOid(oid: string): Promise<StoredLink | null> {
		const { links } = await this.file.get();
		const link = links.find((l) => l.oid === oid);
		return link ? { ...link, roles: [...link.roles] } : null;
	}

	async byUserId(userId: string): Promise<StoredLink | null> {
		const { links } = await this.file.get();
		const link = links.find((l) => l.userId === userId);
		return link ? { ...link, roles: [...link.roles] } : null;
	}

	async all(): Promise<StoredLink[]> {
		const { links } = await this.file.get();
		return links.map((l) => ({ ...l, roles: [...l.roles] }));
	}

	/** Adds a link and drops the user's pending entry, which it fulfils. */
	async add(link: StoredLink): Promise<void> {
		const file = await this.file.get();
		if (file.links.some((l) => l.oid === link.oid || l.userId === link.userId)) {
			throw new Error('A link for this account or user already exists');
		}
		file.links.push({ ...link, roles: [...link.roles] });
		file.pending = file.pending.filter((p) => p.userId !== link.userId);
		await this.file.write(file);
	}

	async update(
		userId: string,
		patch: Partial<
			Pick<StoredLink, 'kind' | 'managed' | 'disabledByDirectory' | 'roles' | 'rolesAt'>
		>
	): Promise<void> {
		const file = await this.file.get();
		const link = file.links.find((l) => l.userId === userId);
		if (!link) return;
		Object.assign(link, patch);
		await this.file.write(file);
	}

	async pendingByUpn(upn: string): Promise<PendingLink | null> {
		const { pending } = await this.file.get();
		return pending.find((p) => p.upn === upn.toLowerCase()) ?? null;
	}

	async addPending(entry: PendingLink): Promise<void> {
		const file = await this.file.get();
		file.pending = file.pending.filter((p) => p.userId !== entry.userId);
		file.pending.push({ ...entry, upn: entry.upn.toLowerCase() });
		await this.file.write(file);
	}

	/** Erasure: the user's link and pending entry. */
	async eraseUser(userId: string): Promise<void> {
		const file = await this.file.get();
		const links = file.links.filter((l) => l.userId !== userId);
		const pending = file.pending.filter((p) => p.userId !== userId);
		if (links.length === file.links.length && pending.length === file.pending.length) return;
		file.links = links;
		file.pending = pending;
		await this.file.write(file);
	}
}

// ============================================================================
// entra-config.json
// ============================================================================

export interface RoleMapping {
	appRole: string;
	platformPermissions: PlatformPermission[];
	org: { orgId: string; role: 'admin' | 'member' } | null;
}

export interface LastRefresh {
	at: string;
	by: string;
	scope: 'all' | 'group';
	created: number;
	disabled: number;
	enabled: number;
	heldBack: number;
	failed: number;
	addressConflicts: number;
}

export interface LastImport {
	at: string;
	imported: number;
	conflicts: { userId: string; reason: 'email_taken' | 'no_identifier' }[];
}

interface ConfigFile {
	version: 1;
	linkedGroups: LinkedDirectoryGroup[];
	roleMappings?: RoleMapping[];
	newUserDefaults?: NewUserDefaults | null;
	lastRefresh?: LastRefresh;
	lastImport?: LastImport;
}

/** Used until an admin saves a mapping; never written back, so a changed default still applies. */
export const DEFAULT_ROLE_MAPPINGS: readonly RoleMapping[] = [
	{ appRole: 'Selva.Admin', platformPermissions: ['instance_admin'], org: null }
];

/** Linked groups, role mapping, new-user defaults and the last refresh and import. */
export class EntraConfigStore {
	private readonly file: CachedJsonFile<ConfigFile>;

	constructor(readonly filePath: string) {
		this.file = new CachedJsonFile(filePath, () => ({ version: 1, linkedGroups: [] }));
	}

	async linkedGroups(): Promise<LinkedDirectoryGroup[]> {
		return (await this.file.get()).linkedGroups.map((g) => ({ ...g }));
	}

	/** Adds the group, or overwrites the name of one already linked. */
	async upsertLinkedGroup(group: LinkedDirectoryGroup): Promise<LinkedDirectoryGroup> {
		const file = await this.file.get();
		const existing = file.linkedGroups.find((g) => g.externalId === group.externalId);
		if (existing) {
			existing.displayName = group.displayName;
			existing.nameSyncedAt = group.nameSyncedAt;
		} else {
			file.linkedGroups.push({ ...group });
		}
		await this.file.write(file);
		return { ...(existing ?? group) };
	}

	async removeLinkedGroup(externalId: string): Promise<void> {
		const file = await this.file.get();
		const before = file.linkedGroups.length;
		file.linkedGroups = file.linkedGroups.filter((g) => g.externalId !== externalId);
		if (file.linkedGroups.length !== before) await this.file.write(file);
	}

	async roleMappings(): Promise<RoleMapping[]> {
		const saved = (await this.file.get()).roleMappings;
		return structuredClone(saved ?? [...DEFAULT_ROLE_MAPPINGS]);
	}

	async setRoleMappings(mappings: readonly RoleMapping[]): Promise<void> {
		const file = await this.file.get();
		file.roleMappings = structuredClone([...mappings]);
		await this.file.write(file);
	}

	/** `undefined`: never saved. */
	async newUserDefaults(): Promise<NewUserDefaults | null | undefined> {
		const saved = (await this.file.get()).newUserDefaults;
		return saved === undefined ? undefined : structuredClone(saved);
	}

	async setNewUserDefaults(defaults: NewUserDefaults | null): Promise<void> {
		const file = await this.file.get();
		file.newUserDefaults = defaults;
		await this.file.write(file);
	}

	async lastRefresh(): Promise<LastRefresh | null> {
		return (await this.file.get()).lastRefresh ?? null;
	}

	async setLastRefresh(refresh: LastRefresh): Promise<void> {
		const file = await this.file.get();
		file.lastRefresh = refresh;
		await this.file.write(file);
	}

	async lastImport(): Promise<LastImport | null> {
		return (await this.file.get()).lastImport ?? null;
	}

	async setLastImport(result: LastImport): Promise<void> {
		const file = await this.file.get();
		file.lastImport = result;
		await this.file.write(file);
	}

	/** Erasure: tombstones the user where they acted and drops their conflict rows. */
	async eraseUser(userId: string): Promise<void> {
		const file = await this.file.get();
		let changed = false;
		for (const group of file.linkedGroups) {
			if (group.linkedBy !== userId) continue;
			group.linkedBy = ERASED_ACTOR_ID;
			changed = true;
		}
		if (file.lastRefresh?.by === userId) {
			file.lastRefresh.by = ERASED_ACTOR_ID;
			changed = true;
		}
		if (file.lastImport?.conflicts.some((c) => c.userId === userId)) {
			file.lastImport.conflicts = file.lastImport.conflicts.filter((c) => c.userId !== userId);
			changed = true;
		}
		if (changed) await this.file.write(file);
	}
}
