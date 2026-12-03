import type { AuthUser } from './types.js';

export interface DirectoryUser {
	/** Directory object id (Entra `oid`). */
	externalId: string;
	displayName?: string;
	email?: string;
	/** Sign-in name (Entra UPN). */
	username?: string;
	/** The Selva user it is linked to, if any. */
	linkedUserId?: string;
}

export interface DirectoryGroup {
	externalId: string;
	displayName: string;
	/** Tells apart groups with the same name. */
	email?: string;
	/** Members can't be read, so the group can't be linked. */
	hiddenMembership: boolean;
}

/** One page of a directory listing, sorted by display name. */
export interface DirectoryPage<T> {
	items: T[];
	/** Matches across all pages, when the directory counts them. */
	total?: number;
	/** Opaque; hand it back for the next page. Absent on the last one. */
	next?: string;
}

export interface DirectoryLink {
	userId: string;
	externalId: string;
	/** `unknown` until the first sign-in: neither the picker nor the refresh can read it. */
	kind: 'member' | 'guest' | 'unknown';
	/** Seen in a linked group at least once: only such users are disabled by a refresh. */
	managed: boolean;
	/** Set when the directory refresh disabled this user. An admin's disable clears it. */
	disabledByDirectory: boolean;
}

/** A direct member of a directory group that is a user. */
export interface DirectoryMember {
	externalId: string;
	/** Sign-in name (Entra UPN), for the address sync. */
	username?: string;
}

export interface LinkedDirectoryGroup {
	externalId: string;
	/** The directory's display name. Re-read on every refresh; the directory wins. */
	displayName: string;
	nameSyncedAt: string;
	linkedAt: string;
	linkedBy: string;
}

export type DirectoryFailure =
	/** The actor has no directory token in memory; send them through the start route. */
	| 'token_required'
	/** The directory refused (hidden membership, guest actor, missing consent). */
	| 'forbidden'
	| 'not_found'
	/** Network or 5xx. Never a reason to disable anyone. */
	| 'unavailable';

export type DirectoryResult<T> = { ok: true; value: T } | { ok: false; reason: DirectoryFailure };

/** The last directory refresh, as counts: who was affected stays in the audit log. */
export interface DirectoryRefreshSummary {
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

/** The last import of another provider's users. Conflicts name user ids, never addresses. */
export interface DirectoryImportSummary {
	at: string;
	imported: number;
	conflicts: { userId: string; reason: 'email_taken' | 'no_identifier' }[];
}

/** Where a user the directory brings in lands first. Hand rows: no reconcile ever takes them. */
export interface NewUserDefaults {
	orgId: string;
	projectId: string;
	projectRole: 'viewer' | 'editor';
}

/**
 * An external directory the auth provider can read on behalf of a signed-in user. `actorId` is
 * the Selva user whose delegated token makes the call.
 *
 * Nothing here links a user by hand: a link is made by a sign-in, `provisionUser` or an import,
 * and only the provider's `deleteUser` removes one. Letting someone hang a directory account on
 * any Selva user would let them sign in as that user.
 */
export interface IDirectory {
	/** Stable id used in group links and provenance (`'entra'`). */
	readonly id: string;

	/**
	 * Delegated scopes an admin consents to on the directory round trip, passed as
	 * `extraScopes`. Never asked for at an ordinary sign-in.
	 */
	readonly consentScopes: readonly string[];

	/** People by name or sign-in name; an empty query lists everyone. Paged by `cursor`. */
	searchUsers(
		actorId: string,
		query: string,
		cursor?: string
	): Promise<DirectoryResult<DirectoryPage<DirectoryUser>>>;

	/** Direct members that are users. Not transitive. */
	listGroupMembers(
		actorId: string,
		groupExternalId: string
	): Promise<DirectoryResult<DirectoryMember[]>>;

	/**
	 * Which of `groupExternalIds` the user is a direct member of. Valid once, in the request that
	 * signed the user in or renewed their API token: it uses that request's token, then drops it.
	 * A caller that needs the answer twice keeps it.
	 */
	memberOf(userId: string, groupExternalIds: readonly string[]): Promise<DirectoryResult<string[]>>;

	/** Creates (or returns) the Selva user linked to `externalId`. */
	provisionUser(
		actorId: string,
		externalId: string
	): Promise<DirectoryResult<{ user: AuthUser; created: boolean }>>;

	getLink(userId: string): Promise<DirectoryLink | null>;
	findUserId(externalId: string): Promise<string | null>;
	updateLink(
		userId: string,
		patch: Partial<Pick<DirectoryLink, 'managed' | 'disabledByDirectory'>>
	): Promise<void>;
	listLinks(): Promise<DirectoryLink[]>;

	listLinkedGroups(): Promise<LinkedDirectoryGroup[]>;
	/** Groups by name for the link picker; an empty query lists them all. Paged by `cursor`. */
	searchGroups(
		actorId: string,
		query: string,
		cursor?: string
	): Promise<DirectoryResult<DirectoryPage<DirectoryGroup>>>;
	/**
	 * Reads the group from the directory and stores the link; refuses a hidden-membership group
	 * (`forbidden`) and one whose members can't be read. On a group already linked it re-reads
	 * the name and overwrites the stored one, keeping `linkedAt` and `linkedBy`: that is how a
	 * refresh syncs names. A failure stores nothing.
	 */
	linkGroup(actorId: string, externalId: string): Promise<DirectoryResult<LinkedDirectoryGroup>>;
	unlinkGroup(externalId: string): Promise<void>;

	/** True when the user can sign in without the directory (has a password). */
	hasLocalCredential(userId: string): Promise<boolean>;

	/**
	 * `undefined` until an admin (or the single-tenancy fill) saves a value; `null` is a saved
	 * "no defaults". The difference keeps an admin's "none" from being filled in again.
	 */
	getNewUserDefaults(): Promise<NewUserDefaults | null | undefined>;
	setNewUserDefaults(defaults: NewUserDefaults | null): Promise<void>;

	/** Whether `actorId` holds a delegated directory token right now. */
	hasDirectoryToken(actorId: string): boolean;

	/**
	 * Copies the directory's sign-in name to the user's address, for members only (a guest's
	 * sign-in name is not an address). `conflict`: another account holds it; the old one stays.
	 */
	followAddress(userId: string, username: string): Promise<'unchanged' | 'changed' | 'conflict'>;

	lastRefresh(): Promise<DirectoryRefreshSummary | null>;
	setLastRefresh(summary: DirectoryRefreshSummary): Promise<void>;
	lastImport(): Promise<DirectoryImportSummary | null>;
}
