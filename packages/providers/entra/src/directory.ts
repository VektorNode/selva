import type {
	AuthUser,
	DirectoryLink,
	DirectoryMember,
	DirectoryResult,
	DirectoryImportSummary,
	DirectoryRefreshSummary,
	DirectoryUser,
	IDirectory,
	LinkedDirectoryGroup,
	NewUserDefaults
} from '@selvajs/platform';
import { ProviderError } from '@selvajs/platform';
import type { LocalAuthUserStore } from '@selvajs/local-provider';
import { isGuestUpn, type EntraAccounts } from './accounts.js';
import { searchTerm, type GraphClient } from './graph.js';
import type { EntraConfigStore, EntraLinkStore, StoredLink } from './stores.js';
import type { TokenStash } from './tokens.js';

interface GraphUser {
	id: string;
	displayName?: string | null;
	mail?: string | null;
	userPrincipalName?: string | null;
}

interface GraphGroup {
	id: string;
	displayName?: string | null;
	visibility?: string | null;
}

const TOKEN_REQUIRED = { ok: false, reason: 'token_required' } as const;

/** What the admin pages read beyond sign-in's `User.Read`. */
const DIRECTORY_SCOPES = [
	'https://graph.microsoft.com/GroupMember.ReadBasic.All',
	'https://graph.microsoft.com/User.ReadBasic.All',
	'https://graph.microsoft.com/Group.ReadBasic.All'
] as const;

function toDirectoryLink(link: StoredLink): DirectoryLink {
	return {
		userId: link.userId,
		externalId: link.oid,
		kind: link.kind,
		managed: link.managed,
		disabledByDirectory: link.disabledByDirectory
	};
}

/** The tenant's directory, read with the delegated token of whoever asks. */
export class EntraDirectory implements IDirectory {
	readonly id = 'entra';
	readonly consentScopes = DIRECTORY_SCOPES;

	constructor(
		private readonly deps: {
			graph: GraphClient;
			tokens: TokenStash;
			links: EntraLinkStore;
			config: EntraConfigStore;
			users: LocalAuthUserStore;
			accounts: EntraAccounts;
			toAuthUser: (userId: string) => Promise<AuthUser | null>;
		}
	) {}

	async searchUsers(actorId: string, query: string): Promise<DirectoryResult<DirectoryUser[]>> {
		const token = this.deps.tokens.directoryToken(actorId);
		if (!token) return TOKEN_REQUIRED;
		const q = encodeURIComponent(searchTerm(query));
		const result = await this.deps.graph.get<{ value: GraphUser[] }>(
			token,
			`/users?$search="displayName:${q}" OR "userPrincipalName:${q}"` +
				'&$select=id,displayName,mail,userPrincipalName&$top=25'
		);
		if (!result.ok) return result;
		const users = await Promise.all(
			result.value.value.map(async (u) => ({
				externalId: u.id,
				...(u.displayName ? { displayName: u.displayName } : {}),
				...(u.mail ? { email: u.mail } : {}),
				...(u.userPrincipalName ? { username: u.userPrincipalName } : {}),
				...(await this.linkedUserId(u.id))
			}))
		);
		return { ok: true, value: users };
	}

	async listGroupMembers(
		actorId: string,
		groupExternalId: string
	): Promise<DirectoryResult<DirectoryMember[]>> {
		const token = this.deps.tokens.directoryToken(actorId);
		if (!token) return TOKEN_REQUIRED;
		const result = await this.deps.graph.getAll<GraphUser>(
			token,
			`/groups/${encodeURIComponent(groupExternalId)}/members/microsoft.graph.user` +
				'?$select=id,userPrincipalName&$count=true'
		);
		if (!result.ok) return result;
		return {
			ok: true,
			value: result.value.map((u) => ({
				externalId: u.id,
				...(u.userPrincipalName ? { username: u.userPrincipalName } : {})
			}))
		};
	}

	async memberOf(
		userId: string,
		groupExternalIds: readonly string[]
	): Promise<DirectoryResult<string[]>> {
		const token = this.deps.tokens.takeSignIn(userId);
		if (!token) return TOKEN_REQUIRED;
		const result = await this.deps.graph.getAll<{ id: string }>(
			token,
			'/me/memberOf/microsoft.graph.group?$select=id&$count=true'
		);
		if (!result.ok) return result;
		const direct = new Set(result.value.map((g) => g.id));
		return { ok: true, value: groupExternalIds.filter((id) => direct.has(id)) };
	}

	async provisionUser(
		actorId: string,
		externalId: string
	): Promise<DirectoryResult<{ user: AuthUser; created: boolean }>> {
		const linked = await this.deps.links.byOid(externalId);
		if (linked) {
			const user = await this.deps.toAuthUser(linked.userId);
			if (user) return { ok: true, value: { user, created: false } };
		}
		const token = this.deps.tokens.directoryToken(actorId);
		if (!token) return TOKEN_REQUIRED;
		const read = await this.deps.graph.get<GraphUser>(
			token,
			`/users/${encodeURIComponent(externalId)}?$select=id,displayName,mail,userPrincipalName`
		);
		if (!read.ok) return read;
		const upn = read.value.userPrincipalName ?? '';
		const guest = isGuestUpn(upn);
		const email = (guest ? read.value.mail : upn) || read.value.mail || upn;
		if (!email) return { ok: false, reason: 'not_found' };

		const outcome = await this.deps.accounts.resolve({
			oid: externalId,
			kind: 'unknown',
			upn: guest ? undefined : upn,
			email,
			mayMatchExisting: !guest,
			via: 'picker'
		});
		if (!outcome.ok) {
			throw new ProviderError('Another account already uses this person’s address.', 409);
		}
		const user = await this.deps.toAuthUser(outcome.userId);
		if (!user) throw new Error('Provisioned user vanished');
		const displayName = read.value.displayName;
		return {
			ok: true,
			value: {
				user: displayName ? { ...user, metadata: { ...user.metadata, displayName } } : user,
				created: outcome.created
			}
		};
	}

	async getLink(userId: string): Promise<DirectoryLink | null> {
		const link = await this.deps.links.byUserId(userId);
		return link ? toDirectoryLink(link) : null;
	}

	async findUserId(externalId: string): Promise<string | null> {
		return (await this.deps.links.byOid(externalId))?.userId ?? null;
	}

	async updateLink(
		userId: string,
		patch: Partial<Pick<DirectoryLink, 'managed' | 'disabledByDirectory'>>
	): Promise<void> {
		await this.deps.links.update(userId, patch);
	}

	async listLinks(): Promise<DirectoryLink[]> {
		return (await this.deps.links.all()).map(toDirectoryLink);
	}

	listLinkedGroups(): Promise<LinkedDirectoryGroup[]> {
		return this.deps.config.linkedGroups();
	}

	async searchGroups(
		actorId: string,
		query: string
	): Promise<
		DirectoryResult<{ externalId: string; displayName: string; hiddenMembership: boolean }[]>
	> {
		const token = this.deps.tokens.directoryToken(actorId);
		if (!token) return TOKEN_REQUIRED;
		const q = encodeURIComponent(searchTerm(query));
		const result = await this.deps.graph.get<{ value: GraphGroup[] }>(
			token,
			`/groups?$search="displayName:${q}"&$select=id,displayName,visibility&$top=25`
		);
		if (!result.ok) return result;
		return {
			ok: true,
			value: result.value.value.map((g) => ({
				externalId: g.id,
				displayName: g.displayName ?? g.id,
				hiddenMembership: g.visibility === 'HiddenMembership'
			}))
		};
	}

	async linkGroup(
		actorId: string,
		externalId: string
	): Promise<DirectoryResult<LinkedDirectoryGroup>> {
		const token = this.deps.tokens.directoryToken(actorId);
		if (!token) return TOKEN_REQUIRED;
		const group = await this.deps.graph.get<GraphGroup>(
			token,
			`/groups/${encodeURIComponent(externalId)}?$select=id,displayName,visibility`
		);
		if (!group.ok) return group;
		if (group.value.visibility === 'HiddenMembership') return { ok: false, reason: 'forbidden' };
		// A group whose members can't be read would count for access and never be refreshed.
		const members = await this.deps.graph.get<unknown>(
			token,
			`/groups/${encodeURIComponent(externalId)}/members/microsoft.graph.user` +
				'?$select=id&$count=true&$top=1'
		);
		if (!members.ok) return members;

		const now = new Date().toISOString();
		const stored = await this.deps.config.upsertLinkedGroup({
			externalId,
			displayName: group.value.displayName ?? externalId,
			nameSyncedAt: now,
			linkedAt: now,
			linkedBy: actorId
		});
		return { ok: true, value: stored };
	}

	unlinkGroup(externalId: string): Promise<void> {
		return this.deps.config.removeLinkedGroup(externalId);
	}

	async hasLocalCredential(userId: string): Promise<boolean> {
		return !!(await this.deps.users.findById(userId))?.passwordHash;
	}

	getNewUserDefaults(): Promise<NewUserDefaults | null | undefined> {
		return this.deps.config.newUserDefaults();
	}

	setNewUserDefaults(defaults: NewUserDefaults | null): Promise<void> {
		return this.deps.config.setNewUserDefaults(defaults);
	}

	hasDirectoryToken(actorId: string): boolean {
		return this.deps.tokens.hasDirectoryToken(actorId);
	}

	/** A renamed member keeps their account; the old address stays while another holds the new. */
	async followAddress(
		userId: string,
		username: string
	): Promise<'unchanged' | 'changed' | 'conflict'> {
		const upn = username.trim();
		if (!upn || isGuestUpn(upn)) return 'unchanged';
		const stored = await this.deps.users.findById(userId);
		if (!stored || stored.email === upn) return 'unchanged';
		try {
			await this.deps.users.setEmail(userId, upn);
			return 'changed';
		} catch (err) {
			if (err instanceof ProviderError && err.statusCode === 409) return 'conflict';
			throw err;
		}
	}

	lastRefresh(): Promise<DirectoryRefreshSummary | null> {
		return this.deps.config.lastRefresh();
	}

	setLastRefresh(summary: DirectoryRefreshSummary): Promise<void> {
		return this.deps.config.setLastRefresh(summary);
	}

	lastImport(): Promise<DirectoryImportSummary | null> {
		return this.deps.config.lastImport();
	}

	private async linkedUserId(oid: string): Promise<{ linkedUserId?: string }> {
		const userId = await this.findUserId(oid);
		return userId ? { linkedUserId: userId } : {};
	}
}
