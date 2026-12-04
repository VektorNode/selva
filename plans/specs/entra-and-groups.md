# Entra provider and groups: technical spec

The contracts behind [entra-provider](../features/entra-provider.md) and [groups](../features/groups.md).
The plans say why; this file says what the code looks like: signatures, file formats, routes,
the reconcile rules and the tests. Where a plan already states a rule, this spec names the
function that enforces it and does not repeat the reasoning.

Line references point at the Entra branch as of 2026-12-02. When one stops resolving, the code
moved; the contract here still holds.

## Out of scope: API tokens and MCP under Entra

How personal API tokens, Selva's own OAuth for MCP clients (`packages/server/src/oauth`) and the
Grasshopper "Selva Upload" behave on an Entra instance is a separate design. This spec neither
turns them off nor changes them. Nothing below may depend on an API-token request: every new
route here is session-only (`requireSession`), like the org member routes
(`packages/server/src/handlers/orgMembers.ts:89`).

That design is specified in [entra-tokens](entra-tokens.md).

## Where the code goes

| Package                                  | New or changed                                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@selvajs/platform`                      | `auth/interface.ts`: `IOAuthAuth` options, `enableUser`, `IDirectory`, `IProvisioning`. New `groups/` and `provenance/` folders. Event types. Conformance suites.                          |
| `@selvajs/local-provider`                | `importUser` and `setEmail` on the user store, `enableUser`, `LocalGroupStore`, `LocalProvenanceStore`, export of `CachedJsonFile`, erasure and org-delete cascade into both new files.    |
| `@selvajs/header-auth-provider`          | `enableUser`.                                                                                                                                                                              |
| `@selvajs/entra-provider` (new, private) | `packages/providers/entra`: `EntraAuthProvider`, its link and config stores, the Graph client, `./config` settings export.                                                                 |
| `@selvajs/server`                        | New `users/` (disable and enable core), new `provisioning/` (reconcile, membership core, sign-in completion, directory refresh, header-auth import, password admin). Changes listed below. |
| `@selvajs/selva`                         | `/auth/oauth/*`, `/api/admin/directory/*`, group routes, enable route, hook change, UI.                                                                                                    |
| `@selvajs/cli`                           | `selva entra import-header-auth` and `selva entra add-password-admin` (§6.8).                                                                                                              |

`@selvajs/server` gets two subpath exports, `./users` and `./provisioning`, next to the existing
ones (`packages/server/package.json` exports `./handlers`, `./projects`, …).

---

## 1. Auth interface (`@selvajs/platform/auth`)

### 1.1 `IOAuthAuth`: state, nonce, PKCE and redirect URI

Today `getOAuthAuthorizationUrl(provider, redirectTo)` and `exchangeOAuthCode(code)` carry none of
them (`packages/platform/src/auth/interface.ts:28-38`), which is why the Supabase routes keep their
own nonce on the callback URL (`packages/selva/src/routes/auth/supabase/start/+server.ts:54`).
Every addition is optional, so Supabase keeps compiling unchanged.

```ts
export interface OAuthAuthorizationRequest {
	/** Opaque CSRF value; the IdP echoes it to the callback. */
	state: string;
	/** Bound into the ID token; checked on exchange. */
	nonce: string;
	/** base64url(SHA-256(verifier)), method S256. */
	codeChallenge: string;
	/** Exact, registered callback URL: `<request origin>/auth/oauth/callback` (§8.1). */
	redirectUri: string;
	/** Delegated scopes beyond sign-in, for an admin's directory token. */
	extraScopes?: readonly string[];
}

export interface OAuthCodeExchange {
	codeVerifier: string;
	nonce: string;
	redirectUri: string;
	/** Same list the authorize request carried. */
	extraScopes?: readonly string[];
}

export interface OAuthExchangeResult {
	user: AuthUser;
	sessionToken: string;
	/** Absent for providers with no refresh session (Entra). */
	refreshToken?: string;
	/** True when this exchange created the Selva user. Drives the new-user defaults. */
	created?: boolean;
	/**
	 * False when `user.email` is a claim the IdP does not vouch for (an Entra guest).
	 * `bootstrapUserSession` then never matches it against BOOTSTRAP_INSTANCE_ADMIN_EMAIL.
	 * Absent means verified, which is what Supabase returns today.
	 */
	emailVerified?: boolean;
}

export interface IOAuthAuth {
	listProviders(): readonly string[];

	/**
	 * Which routes drive this provider. `'supabase'` (the default when absent) uses
	 * `/auth/supabase/*`. `'oidc'` uses `/auth/oauth/*` and requires the adapter to enforce
	 * `state`, `nonce` and PKCE from the request objects below.
	 */
	readonly flow?: 'supabase' | 'oidc';

	getOAuthAuthorizationUrl(
		provider: 'google' | 'github' | 'azure' | 'gitlab',
		redirectTo: string,
		request?: OAuthAuthorizationRequest
	): Promise<string>;

	exchangeOAuthCode(
		code: string,
		exchange?: OAuthCodeExchange
	): Promise<OAuthExchangeResult | null>;
}
```

- Entra lists `'azure'`, the id the login page already labels "Microsoft"
  (`packages/selva/src/routes/login/+page.svelte:62`), so the provider union does not grow.
- `refreshToken` becomes optional. The one caller that sets it unconditionally,
  `packages/selva/src/routes/auth/supabase/callback/+server.ts:47`, guards with `if`.
- An `'oidc'` adapter returns `null` from `exchangeOAuthCode` when `exchange` is missing. A code
  without its verifier and nonce is never redeemed.

### 1.2 `enableUser`

`disableUser` is one-way today (`interface.ts:207`, and the disable route says so at
`packages/selva/src/routes/api/admin/users/[id]/disable/+server.ts:34`).

```ts
export interface IAuthProvider {
	// ...existing members

	/**
	 * Lifts `disableUser`. Restores sign-in only: platform permissions, API tokens and
	 * memberships are the caller's business. Same result codes as `disableUser`;
	 * enabling an enabled user is `ok`.
	 */
	enableUser?(id: string): Promise<UserManagementResult>;

	/** Present when the provider can read an external directory. See §1.3. */
	readonly directory?: IDirectory;

	/** Present when the provider derives grants from IdP claims. See §1.4. */
	readonly provisioning?: IProvisioning;
}
```

`local`, `header-auth` and `entra` (by delegation) implement `enableUser`. Supabase does not yet;
the enable route answers 501 there, exactly as disable does for `not_supported`
(`disable/+server.ts:79-84`).

### 1.3 `IDirectory`

Named for what it does, so the UI asks "is there a directory?" and never names Entra.
`actorId` is the Selva user whose delegated token makes the call.

```ts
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

export interface DirectoryLink {
	userId: string;
	externalId: string;
	/** `unknown` until the first sign-in: the picker and the refresh can't read it (§5.4). */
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
	/** Entra's display name. Re-read on every refresh; Entra wins over anything stored. */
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

export interface IDirectory {
	/** Stable id used in group links and provenance: `'entra'`. */
	readonly id: string;

	searchUsers(actorId: string, query: string): Promise<DirectoryResult<DirectoryUser[]>>;

	/** Direct members that are users. Not transitive. */
	listGroupMembers(
		actorId: string,
		groupExternalId: string
	): Promise<DirectoryResult<DirectoryMember[]>>;

	/**
	 * Which of `groupExternalIds` the user is a direct member of. Valid once, in the request
	 * that signed the user in or renewed their API token: it uses that request's token, then
	 * drops it. A caller that needs the answer twice keeps it.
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
	/** Groups by name prefix, for the link picker. Hidden-membership groups come back flagged. */
	searchGroups(
		actorId: string,
		query: string
	): Promise<
		DirectoryResult<{ externalId: string; displayName: string; hiddenMembership: boolean }[]>
	>;
	/** Reads the name from the directory; refuses a hidden-membership group (`forbidden`). */
	linkGroup(actorId: string, externalId: string): Promise<DirectoryResult<LinkedDirectoryGroup>>;
	unlinkGroup(externalId: string): Promise<void>;

	/** True when the user can sign in without the directory (has a password). */
	hasLocalCredential(userId: string): Promise<boolean>;
}
```

The plan names four methods; the rest are the bookkeeping the routes need (the refresh,
the "who did this disable" record). Nothing links a user by hand: a link is made by a sign-in, the
picker, the refresh or the import, and only `deleteUser` removes one. The linked groups live with the provider because they
are an instance-level fact (who may use Selva at all, §2.1), while Selva groups are org-scoped and
point at them.

### 1.4 `IProvisioning`

```ts
export type GrantSource =
	{ kind: 'group'; groupId: string } | { kind: 'idp_role'; provider: string; role: string };

export type ProvisionedGrant =
	| { scope: 'platform'; permission: PlatformPermission; source: GrantSource }
	| { scope: 'org'; orgId: string; role: 'admin' | 'member'; source: GrantSource };

export interface IProvisioning {
	/**
	 * What the IdP's latest word on this user grants: Entra's last `roles` claim through the
	 * role mapping. Empty for an unknown or unlinked user. Never project grants, never `owner`.
	 */
	desiredGrants(userId: string): Promise<ProvisionedGrant[]>;

	/** User ids whose stored claims carry `role`, for a reconcile after the mapping changes. */
	usersWithRole(role: string): Promise<string[]>;
}
```

Group grants are not here: the server computes them from `IGroupStore` (§6.2).

---

## 2. Data interface (`@selvajs/platform/data`)

Two optional members on `IDataProvider`, like `apiTokens?` and `auditQuery?`
(`packages/platform/src/data/interface.ts:69-81`):

```ts
export interface IDataProvider {
	// ...existing members
	/** Absent: the group UI is hidden and group sources never appear. */
	groups?: IGroupStore;
	/** Absent: reconcile is off, member lists show no sources, hand edits behave as today. */
	provenance?: IProvenanceStore;
}
```

Both or neither: a provider with `groups` and no `provenance` fails a boot check with a message
naming the missing store.

`entra` pairs with `local` data only, as the plan says: its link and config files, the import and
the password admin all sit next to `local`'s files, and a boot check refuses any other data
provider.

### 2.1 `IGroupStore` (`platform/src/groups/`)

```ts
export type GroupProjectRole = 'editor' | 'viewer';
export type GroupOrgRole = 'admin' | 'member';

export interface GroupGrants {
	/** Null: the group grants no org role of its own (project grants still imply `member`). */
	orgRole: GroupOrgRole | null;
	projects: { projectId: string; role: GroupProjectRole }[];
}

export interface Group {
	id: string;
	orgId: string;
	name: string;
	/** Null for a manual group. */
	directory: { provider: string; externalId: string } | null;
	grants: GroupGrants;
	createdAt: string;
	createdBy: string;
	updatedAt: string;
	updatedBy: string;
}

export interface IGroupStore {
	listGroups(ctx: RequestContext, orgId: string, opts?: ListOptions): Promise<Page<Group>>;
	getGroup(ctx: RequestContext, id: string): Promise<Group | null>;
	/** 409 ProviderError on a duplicate name (case-insensitive) within the org. */
	createGroup(ctx: RequestContext, group: Group): Promise<void>;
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
	eraseUser(ctx: RequestContext, userId: string): Promise<void>;
}
```

Group deletion is hard, like platform-project grants (`docs/contributing/permissions.md` §4a): a
group carries no history worth keeping, and its audit events carry `groupId`.

### 2.2 `IProvenanceStore` (`platform/src/provenance/`)

One record per managed (user, target). A row without a record is a plain hand row, exactly as today.

```ts
export type ManagedTarget =
	| { kind: 'org'; orgId: string }
	| { kind: 'project'; projectId: string; orgId: string }
	| { kind: 'platform'; permission: PlatformPermission };

export interface ProvenanceSource {
	source: GrantSource;
	/** The role this source grants. Absent for `platform` targets. */
	role?: GroupOrgRole | GroupProjectRole;
}

export interface ProvenanceRecord {
	userId: string;
	target: ManagedTarget;
	/**
	 * What the row would be by hand. Null: no row by hand. Always null for `platform`:
	 * a permission held by hand is never recorded, so it never becomes provider-owned.
	 */
	baseline: OrgRole | ProjectRole | null;
	sources: ProvenanceSource[];
	/** `platform` only: removal was held back because it would remove the last instance admin. */
	pendingRemoval?: boolean;
	updatedAt: string;
}

export interface IProvenanceStore {
	listForUser(ctx: RequestContext, userId: string): Promise<ProvenanceRecord[]>;
	get(ctx: RequestContext, userId: string, target: ManagedTarget): Promise<ProvenanceRecord | null>;
	listForOrg(ctx: RequestContext, orgId: string): Promise<ProvenanceRecord[]>;
	listForProject(ctx: RequestContext, projectId: string): Promise<ProvenanceRecord[]>;
	/** Upsert by (userId, target). */
	put(ctx: RequestContext, record: ProvenanceRecord): Promise<void>;
	delete(ctx: RequestContext, userId: string, target: ManagedTarget): Promise<void>;
	/** Users whose records name `source`; for a reconcile after a group is deleted. */
	usersWithSource(ctx: RequestContext, source: GrantSource): Promise<string[]>;
	deleteForProject(ctx: RequestContext, projectId: string): Promise<void>;
	deleteForOrg(ctx: RequestContext, orgId: string): Promise<void>;
	eraseUser(ctx: RequestContext, userId: string): Promise<void>;
}
```

Both stores are written only with `SYSTEM_CONTEXT` after a gate has passed, the same rule the
Supabase stores follow (`permissions.md` §9). Reads for member lists also run as system and are
filtered by the route.

### 2.3 Event types

Added to the `DomainEvent` union (`packages/platform/src/events/interface.ts`), next to
`user.disabled` (line 95). Identifiers only, never member lists or grant payloads.

```ts
| { type: 'user.enabled'; userId: string; actorId: string }
| { type: 'user.disabled_by_directory'; userId: string; actorId: string }
| { type: 'group.created'; groupId: string; orgId: string; actorId: string }
| { type: 'group.updated'; groupId: string; orgId: string; actorId: string; changed: ('name' | 'grants' | 'directory')[] }
| { type: 'group.deleted'; groupId: string; orgId: string; actorId: string }
| { type: 'group.members_changed'; groupId: string; orgId: string; actorId: string; added: string[]; removed: string[] }
| {
		type: 'provisioned_access.changed';
		userId: string;
		target: 'org' | 'project' | 'platform';
		targetId: string;
		from: string | null;
		to: string | null;
		/** Source ids only: `group:<id>` or `idp_role:<provider>:<role>`. */
		sources: string[];
		actorId: string;
  }
| { type: 'directory.refreshed'; actorId: string; scope: 'all' | 'group'; created: number; disabled: number; enabled: number; heldBack: number }
| { type: 'directory.group_linked' | 'directory.group_unlinked'; externalId: string; actorId: string }
| { type: 'directory.role_mappings_changed'; roles: string[]; actorId: string }
| { type: 'directory.defaults_changed'; actorId: string }
```

`user.disabled_by_directory` is emitted in addition to `user.disabled`, so existing consumers keep
seeing every disable. A reconcile's actor is `'system'` (`actorFrom` returns it for an empty
`userId`, `events/interface.ts:184`); the human who triggered it is in the event that started it.
The header-auth import runs from the command line with no event sink; its record is `lastImport`
(§5.6).

The audit page lists event types exhaustively in three places, and each needs the new ones:
`EVENT_TYPE_ALLOWLIST` and the `targetFor` switch
(`packages/selva/src/routes/admin/audit/+page.server.ts:28`, `:309`), and `TYPE_LABELS`
(`+page.svelte:15`). The membership stores emit their own `org_member.*` and `project_member.*`
events on every write, so a reconcile write shows up twice: once as the row change, once as
`provisioned_access.changed` with its sources.

---

## 3. Local provider

### 3.1 User store: `importUser`, `enableUser`

`createUser` always mints a fresh UUID (`packages/providers/local/src/auth/users.ts:126`), so the
header-auth import needs its own entry point:

```ts
export interface LocalAuthUserStore {
	// ...existing
	/**
	 * Inserts a user with a given id and no password. 409 when the id or the email exists.
	 * Never overwrites: the import reports conflicts instead.
	 */
	importUser(user: {
		id: string;
		email: string;
		createdAt: string;
		lastLoginAt?: string;
		disabled?: boolean;
	}): Promise<StoredAuthUser>;

	/** Changes a user's address. 409 when another user holds it (case-insensitive). */
	setEmail(id: string, email: string): Promise<void>;
}
```

`LocalAuthProvider.enableUser(id)` mirrors `disableUser` (`LocalAuthProvider.ts:206-218`) with
`setDisabled(id, false)`. `CachedJsonFile` (`data/fsJson.ts:83`) is exported from the package
index so the Entra stores use the same load-once, serialized-write cache instead of a copy.

### 3.2 `groups.json`

Under `DATA_PATH`, one file, written through `CachedJsonFile`:

```json
{
	"version": 1,
	"groups": [
		{
			"id": "5d0c…",
			"orgId": "a81e…",
			"name": "F&E",
			"directory": { "provider": "entra", "externalId": "00000000-0000-4000-8000-000000000001" },
			"grants": {
				"orgRole": "member",
				"projects": [{ "projectId": "77c1…", "role": "editor" }]
			},
			"members": ["0b6e…", "c4d2…"],
			"membersSyncedAt": "2026-12-02T08:15:00.000Z",
			"createdAt": "…",
			"createdBy": "0b6e…",
			"updatedAt": "…",
			"updatedBy": "0b6e…"
		}
	]
}
```

`membersSyncedAt` is set only for directory groups, by a refresh or a sign-in update.

### 3.3 `provenance.json`

```json
{
	"version": 1,
	"records": [
		{
			"userId": "c4d2…",
			"target": { "kind": "project", "projectId": "77c1…", "orgId": "a81e…" },
			"baseline": "viewer",
			"sources": [{ "source": { "kind": "group", "groupId": "5d0c…" }, "role": "editor" }],
			"updatedAt": "…"
		},
		{
			"userId": "0b6e…",
			"target": { "kind": "platform", "permission": "instance_admin" },
			"baseline": null,
			"sources": [{ "source": { "kind": "idp_role", "provider": "entra", "role": "Selva.Admin" } }],
			"pendingRemoval": false,
			"updatedAt": "…"
		}
	]
}
```

### 3.4 Cascades

- `LocalDataProvider.onUserDeleted` (`LocalDataProvider.ts:111-127`) adds
  `groups.eraseUser` and `provenance.eraseUser`. `groups.eraseUser` also writes `deleted` over the
  user's id in `createdBy` and `updatedBy`, as the local stores do for owner and creator fields.
- `LocalOrgStore.deleteOrg` already cascades into invites, tokens, compute and grants through
  constructor deps (`LocalDataProvider.ts:148-155`); groups and provenance join that list, so an org
  deleted by any path loses its groups and records.
- Project deletion: see §6.6. The local project store does not cascade into groups, because the
  reconcile that follows needs the list of affected groups.

---

## 4. Header-auth provider

`HeaderAuthProvider.enableUser(id)` mirrors `disableUser` (`HeaderAuthProvider.ts:435-445`) with
`setDisabled(id, false)`. Nothing else changes; the allowlist stays readable for the import (§6.8)
and for a rollback.

---

## 5. Entra provider (`packages/providers/entra`)

### 5.1 Shape

```ts
export interface EntraAuthProviderConfig {
	tenantId: string;
	clientId: string;
	clientSecret: string;
	/**
	 * `<origin>/auth/oauth/callback` for each origin the instance answers on, e.g. the Application
	 * Proxy URL and an internal URL. The provider refuses any other redirect URI.
	 */
	redirectUris: readonly string[];
	hmacSecret: string;
	/** DATA_PATH: entra-links.json, entra-config.json, and the wrapped local auth-users.json. */
	dataPath: string;
	logger?: ILogger;
	/** Test seam; defaults to global fetch. */
	fetch?: typeof fetch;
}

export class EntraAuthProvider implements IAuthProvider {
	readonly name = 'Microsoft Entra ID';
	readonly passwordAuth: IPasswordAuth; // the wrapped LocalAuthProvider's
	readonly oauth: IOAuthAuth; // flow: 'oidc', listProviders(): ['azure']
	readonly directory: IDirectory;
	readonly provisioning: IProvisioning;
	// no sessionRefresh, no proxyAuth, no delegatedSession

	static fromEnv(env: Record<string, string | undefined>, logger?: ILogger): EntraAuthProvider;

	verifyToken(token: string): Promise<AuthUser | null>; // delegates to LocalAuthProvider
	getUser(id: string): Promise<AuthUser | null>; // delegates
	listUsers(opts?: ListOptions): Promise<Page<AuthUser> | null>; // delegates
	createUser(email: string): Promise<AuthUser>; // passwordless local user, no link
	disableUser(id: string): Promise<UserManagementResult>; // delegates
	enableUser(id: string): Promise<UserManagementResult>; // delegates
	deleteUser(id: string): Promise<UserManagementResult>; // delegates, then erases the provider's own files (§5.5)
	touchLastLogin(id: string): Promise<void>; // delegates
}
```

`fromEnv` reads `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_ORIGINS`
(comma-separated, falls back to `ORIGIN`), `DATA_PATH` and `SELVA_HMAC_KEY` (with the same
placeholder and length checks as `LocalAuthProvider.fromEnv`, `LocalAuthProvider.ts:122-146`, by constructing one). Sessions are
minted with the exported `signHmacToken` (`packages/providers/local/src/index.ts:4`) and the
8-hour lifetime local uses (`LocalAuthProvider.ts:18`), so `verifyToken` stays the local HMAC check.

ID-token validation uses `jose` (`createRemoteJWKSet`, `jwtVerify`), added to the `pnpm-workspace.yaml`
catalog and referenced as `catalog:`. Checks: signature against
`https://login.microsoftonline.com/<tid>/discovery/v2.0/keys`, `iss` =
`https://login.microsoftonline.com/<tid>/v2.0`, `aud` = client id, `tid` = configured tenant,
`nonce` = the cookie's nonce, `exp`/`nbf` with 5 minutes of skew.

### 5.2 Claims it reads

| Claim                | Use                                                                   |
| -------------------- | --------------------------------------------------------------------- |
| `tid`, `oid`         | Identity: the link key                                                |
| `acct`               | `0` member, `1` guest. Missing: treated as guest (never auto-linked). |
| `preferred_username` | UPN: auto-link match, email of a new member user                      |
| `email`              | Email of a new guest user, if present; never an identity              |
| `name`               | Display name for a new user (`AuthUser.metadata.displayName`)         |
| `roles`              | Stored on the link; missing means "no roles"                          |

### 5.3 Exchange, step by step

`exchangeOAuthCode(code, exchange)`:

1. No `exchange`: return `null`.
2. Redeem the code at `/<tid>/oauth2/v2.0/token` with client secret, `code_verifier` and
   `redirect_uri`. Error: log `error` and `error_codes`, return `null`.
3. Validate the ID token (§5.1). Failure: return `null`.
4. Resolve the user, one exchange at a time per `(tid, oid)`, so two first sign-ins of one person
   don't both create:
   - a link for `(tid, oid)` exists: that user;
   - else, member only (`acct` = 0): a pending import entry whose UPN equals
     `preferred_username`: link to it;
   - else, member only: a local user with no password and no link whose email equals the UPN
     case-insensitively: link to it;
   - else create a passwordless local user (`createUser(email, null)`, `users.ts:117`), email =
     UPN for members, `email` claim or UPN for guests, and link it. `created: true`.
   - `createUser` 409 (the address belongs to a password account or an already linked user):
     return `null` and log `{ tid, oid, reason: 'email_taken' }`. Nothing links by hand: the
     sign-in works once the address is free, which the address sync (step 5, §6.7) or deleting
     the stale account brings about.
5. Store `roles` and `rolesAt` on the link, and `kind` from `acct`. For a member whose UPN differs
   from the stored address: `setEmail(userId, upn)`. A 409 keeps the old address and logs
   `{ userId, reason: 'address_conflict' }`.
6. Keep the access token in memory, keyed by user id:
   - plain sign-in: for one `directory.memberOf` call within 2 minutes;
   - `extraScopes` present: as the admin's directory token, until its `exp` (about an hour).
7. `touchLastLogin` (debounced 60 s, `users.ts:29`), mint the session, return
   `{ user, sessionToken, created, emailVerified: kind === 'member' }`.

A disabled user is returned like any other: `user.disabled` is set and the session token is
useless (`verifyToken` refuses it, `LocalAuthProvider.ts:168`). The callback decides (§8.1).

### 5.4 Graph calls

| Method             | Request                                                                                                                                                                        | Scope (delegated)                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `memberOf`         | `GET /me/memberOf/microsoft.graph.group?$select=id&$count=true`, paged, intersected with the input                                                                             | `User.Read`                                        |
| `listGroupMembers` | `GET /groups/{id}/members/microsoft.graph.user?$select=id,userPrincipalName&$count=true`, paged                                                                                | `GroupMember.ReadBasic.All`                        |
| `searchUsers`      | `GET /users?$search="displayName:q" OR "userPrincipalName:q"`, `ConsistencyLevel: eventual`, top 25                                                                            | `User.ReadBasic.All`                               |
| `provisionUser`    | `GET /users/{id}?$select=id,displayName,mail,userPrincipalName`                                                                                                                | `User.ReadBasic.All`                               |
| `searchGroups`     | `GET /groups?$search="displayName:q"&$select=id,displayName,visibility`, `ConsistencyLevel: eventual`, top 25                                                                  | `Group.ReadBasic.All`                              |
| `linkGroup`        | `GET /groups/{id}?$select=id,displayName,visibility`; `visibility` = `HiddenMembership` → `forbidden`; then the first page of `listGroupMembers`, any failure refuses the link | `Group.ReadBasic.All`, `GroupMember.ReadBasic.All` |
| name sync          | the same `GET /groups/{id}` for every linked group, at the start of each refresh                                                                                               | `Group.ReadBasic.All`                              |

Both casts (`/microsoft.graph.group`, `/microsoft.graph.user`) are advanced queries: they need
`ConsistencyLevel: eventual` and `$count=true`, like the `$search` calls. The members read asks for
`userPrincipalName` as well, which `User.ReadBasic.All` covers, for the address sync (§6.7).

`userType` is outside what `User.ReadBasic.All` can read, so `provisionUser` doesn't ask for it. A
UPN containing `#EXT#` is a guest's, and that user's address is `mail`; everyone else gets the UPN.
The link's `kind` stays `unknown` until the `acct` claim of the first sign-in. In `searchUsers`
only the `displayName` clause is a real search; the `userPrincipalName` clause matches from the
start of the name.

`memberOf` uses `/me/memberOf` (direct) rather than `/me/checkMemberGroups`, which is transitive:
the refresh reads direct members only, and a sign-in that counted nested membership would grant
what the next refresh takes back. Same scope. See "Deviations" at the end.

Graph 401/403 → `forbidden`; 404 → `not_found`; network or 5xx → `unavailable`; no token in
memory → `token_required`. Retries: one, on 429 and 503, honouring `Retry-After` up to 10 s.

### 5.5 `entra-links.json`

```json
{
	"version": 1,
	"tenantId": "c0ffee00-…",
	"links": [
		{
			"oid": "00000000-0000-4000-8000-000000000002",
			"userId": "0b6e…",
			"kind": "member",
			"linkedAt": "2026-12-02T08:00:00.000Z",
			"linkedVia": "signin",
			"managed": true,
			"disabledByDirectory": false,
			"roles": ["Selva.Admin"],
			"rolesAt": "2026-12-02T08:00:00.000Z"
		}
	],
	"pending": [{ "userId": "c4d2…", "upn": "hans.dampf@example.com", "createdAt": "…" }]
}
```

- `linkedVia`: `signin` | `auto` | `picker` | `refresh` | `import`.
- `kind`: `member` | `guest` | `unknown` (§1.3).
- `deleteUser` removes the user's link and pending entry here, and in `entra-config.json` writes
  `deleted` over their id in `linkedBy` and `lastRefresh.by` and drops their conflict rows.
- `pending` holds header-auth imports not yet signed in; the UPN is lower-cased. A pending entry
  goes once it is linked.
- A file whose `tenantId` differs from `ENTRA_TENANT_ID` fails startup: links from another tenant
  name other people.

### 5.6 `entra-config.json`

```json
{
	"version": 1,
	"linkedGroups": [
		{
			"externalId": "00000000-…",
			"displayName": "Selva users",
			"nameSyncedAt": "…",
			"linkedAt": "…",
			"linkedBy": "0b6e…"
		}
	],
	"roleMappings": [
		{ "appRole": "Selva.Admin", "platformPermissions": ["instance_admin"], "org": null }
	],
	"newUserDefaults": { "orgId": "a81e…", "projectId": "f00d…", "projectRole": "viewer" },
	"lastRefresh": {
		"at": "…",
		"by": "0b6e…",
		"scope": "all",
		"created": 2,
		"disabled": 1,
		"enabled": 0,
		"heldBack": 0,
		"failed": 0,
		"addressConflicts": 0
	},
	"lastImport": {
		"at": "…",
		"imported": 14,
		"conflicts": [{ "userId": "9a1c…", "reason": "email_taken" }]
	}
}
```

- `roleMappings[].org`: `null` or `{ "orgId": "…", "role": "admin" | "member" }`. Never `owner`.
- `roleMappings` absent (no file, or no admin has saved the mapping): the default is the one row
  above. A read never writes it back, so a changed default applies until an admin saves.
  `newUserDefaults` absent is `null`.
- `newUserDefaults: null` under single tenancy is filled on first read with the only org and its
  project whose slug is `default` (the project the setup bootstrap seeds,
  `packages/selva/src/lib/server/auth-bootstrap.server.ts:157-171`), as `viewer`, and written back.
  If no project has that slug any more (deleted, or renamed: a rename re-derives the slug), it
  stays `null` and `/admin/directory` warns.
- Conflicts carry user ids and a reason, no addresses.

Both files are written through `CachedJsonFile`. No tokens, no claims beyond `roles`. The cache
loads a file once, so the provider is for one process, like `local`: a second replica would work
on its own copy.

### 5.7 Registration

| File                                                      | Change                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| `packages/selva/src/lib/server/providers.server.ts:51-59` | `entra: (e) => entra.EntraAuthProvider.fromEnv(e, lazyLogger)` |
| `packages/selva/src/lib/server/config/settings.ts:15`     | import `ENTRA_SETTINGS` from `@selvajs/entra-provider/config`  |
| `packages/server/src/config/settings.ts:153`              | description of `SELVA_AUTH_PROVIDER` names `entra`             |
| `packages/config/vite.config.js:32`                       | `@selvajs/entra-provider` in `noExternal`                      |
| `package.json:79`, `packages/selva/package.json:78`       | workspace dependency                                           |
| CLI `prompts`, `create`, `doctor`, generated `config.js`  | as listed in the plan, plus `commands/entra.js` (§6.8)         |
| `packages/selva/.env.example`                             | the three `ENTRA_*` variables                                  |

`ENTRA_SETTINGS` requires `ENTRA_ORIGINS` or `ORIGIN` when `SELVA_AUTH_PROVIDER=entra`, and
`PROTOCOL_HEADER` plus `HOST_HEADER` when `ORIGIN` is unset: without them every request looks
like `https://<Host>`, and behind Application Proxy that is the internal name. It marks the client
secret as a secret (never printed by `doctor`). `ENTRA_ORIGINS` goes into
`packages/selva/.env.example` with the other `ENTRA_*` variables.

---

## 6. Server cores

### 6.1 Disable and enable (`@selvajs/server/users`)

The disable route today holds the whole sequence (`disable/+server.ts:37-99`) and the sole-owner
guard lives in the app (`packages/selva/src/lib/server/admin/instanceAdmins.server.ts:82-118`).
Both move into one core; the route, the directory refresh and DELETE call it.

```ts
export interface UserStatusDeps {
	auth: IAuthProvider;
	permissions: IPlatformPermissionStore;
	orgs: IOrgStore;
	apiTokens?: IApiTokenStore;
	events: IEventSink;
	tokenCache?: ApiTokenResolutionCache;
	log: ILogger;
	/** Wired only when the provider has a directory, to record who disabled. */
	directory?: IDirectory;
	reconcile?: (userId: string) => Promise<unknown>;
}

export type DisableOutcome =
	| { kind: 'ok' }
	| { kind: 'not_found' | 'not_supported' }
	/** Target holds instance_admin and the actor doesn't. */
	| { kind: 'admin_target' }
	| { kind: 'last_admin' }
	| { kind: 'sole_owner'; orgId: string; orgName: string };

export function disableUser(
	deps: UserStatusDeps,
	ctx: RequestContext,
	userId: string,
	opts: { origin: 'admin' | 'directory' }
): Promise<DisableOutcome>;

export type EnableOutcome =
	| { kind: 'ok' }
	| { kind: 'not_found' | 'not_supported' }
	/** The reconcile would grant a platform permission and the actor lacks instance_admin. */
	| { kind: 'admin_target' };

export function enableUser(
	deps: UserStatusDeps,
	ctx: RequestContext,
	userId: string,
	opts: { origin: 'admin' | 'directory' }
): Promise<EnableOutcome>;

/** Moved from instanceAdmins.server.ts; DELETE keeps using it. */
export function withSoleOwnerGuard<T>(
	deps: Pick<UserStatusDeps, 'orgs' | 'auth'>,
	userId: string,
	run: () => Promise<T>
): Promise<{ ok: true; value: T } | { ok: false; orgId: string; orgName: string }>;
```

`disableUser`, in this order (the order of today's route, plus the directory record):

1. Admin target check (`instanceAdmins.server.ts:24-47`): target holds `instance_admin` and the
   actor doesn't → `admin_target`; no other enabled admin → `last_admin`. For a directory disable
   the actor is the admin who pressed Refresh, so a `manage_instance_users` holder without
   `instance_admin` never disables an admin this way.
2. Under `withSoleOwnerGuard`: revoke all platform permissions if the target is an admin
   (`disable/+server.ts:55-65`), call `auth.disableUser`, restore on failure (lines 66-77).
3. `directory?.updateLink(userId, { disabledByDirectory: origin === 'directory' })`. An admin
   disable of a user the directory had disabled clears the flag, so no refresh lifts it.
4. Emit `user.disabled`; for a directory disable also `user.disabled_by_directory`.
5. `revokeUserApiTokens(..., { reason: 'user_disabled' })` (`handlers/apiTokens.ts:337`).

`enableUser` starts with the admin check: `auth.provisioning?.desiredGrants(userId)` holds a
platform grant and the actor lacks `instance_admin` → `admin_target`. Disabling an admin needs
`instance_admin`, and enabling must not be the cheaper way to make one. A sign-in's re-enable
(§6.5) runs as system and passes. Then `auth.enableUser` (`not_supported` when absent), clear
`disabledByDirectory`, emit `user.enabled`, then `reconcile(userId)` so role- and group-sourced
grants come back. Revoked API tokens and a hand-set `instance_admin` stay gone, as the plan says.

The routes map outcomes to today's responses: `admin_target` 403, `last_admin` and `sole_owner`
409 with today's messages, `not_found` 404, `not_supported` 501.

### 6.2 Reconcile (`@selvajs/server/provisioning`)

```ts
export interface ReconcileDeps {
	auth: IAuthProvider;
	orgs: IOrgStore;
	projects: IProjectStore;
	permissions: IPlatformPermissionStore;
	groups?: IGroupStore;
	provenance?: IProvenanceStore;
	events: IEventSink;
	log: ILogger;
}

export interface ReconcileChange {
	target: ManagedTarget;
	from: string | null;
	to: string | null;
}

export interface ReconcileResult {
	changes: ReconcileChange[];
	/** Changes the invariants held back: last instance admin, disabled user. */
	heldBack: (ReconcileChange & { reason: 'last_admin' | 'user_disabled' })[];
}

export function reconcileProvisionedAccess(
	deps: ReconcileDeps,
	userId: string
): Promise<ReconcileResult>;

/** One org or project grant a source asks for. */
export type DesiredMembership =
	| { scope: 'org'; orgId: string; role: GroupOrgRole; source: GrantSource }
	| {
			scope: 'project';
			orgId: string;
			projectId: string;
			role: GroupProjectRole;
			source: GrantSource;
	  };

/** Desired grants from the user's groups, after dropping grants to deleted projects. */
export function groupGrantsFor(deps: ReconcileDeps, userId: string): Promise<DesiredMembership[]>;
```

With no `provenance` store it returns an empty result and writes nothing. Calls for one user run one
at a time (a per-user queue built like `serializeOwnerChanges`,
`packages/server/src/handlers/ownerChanges.ts:11-20`), and each org or project write runs inside
`serializeOwnerChanges(orgId | projectId)`, so a reconcile and a hand edit of the same roster never
interleave. All writes use `SYSTEM_CONTEXT`.

The rules are in §7.

### 6.3 Membership core: hand edits of managed rows

```ts
export type HandEdit =
	| { kind: 'set_role'; target: ManagedTarget; role: OrgRole | ProjectRole }
	| { kind: 'remove'; target: ManagedTarget };

export type HandEditOutcome =
	/** No record: the caller writes the row as it does today. */
	| { kind: 'unmanaged' }
	/** Baseline updated and the effective role written; the caller writes nothing. */
	| { kind: 'applied'; effective: OrgRole | ProjectRole }
	/** Removal refused: the sources that keep the row. */
	| { kind: 'managed'; sources: ProvenanceSource[] };

export function applyHandEdit(
	deps: ReconcileDeps,
	userId: string,
	edit: HandEdit
): Promise<HandEditOutcome>;
```

Called after the existing gates, inside `serializeOwnerChanges` and before the store write, by:

| Caller                                                                 | Edit                                                                          |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `addProjectMember` (`handlers/projectMembers.ts:52-78`)                | `set_role` (the store upserts, so an add on an existing row is a role change) |
| `updateProjectMemberRole` (`projectMembers.ts:117-138`)                | `set_role`                                                                    |
| `removeProjectMember` (`projectMembers.ts:140-157`)                    | `remove`                                                                      |
| `updateOrgMember`, role branch (`orgMembers.ts:110-131`, write at 160) | `set_role`                                                                    |
| `removeOrgMember` (`orgMembers.ts:173-256`)                            | `remove`                                                                      |
| `reclaimProject` (`handlers/reclaim.ts:13-43`)                         | `set_role` to `owner`                                                         |

`addProjectMember` and `reclaimProject` have no `serializeOwnerChanges` block today
(`projectMembers.ts:76`, `reclaim.ts:28`). Both gain one, keyed by the project, around the hand
edit and the write.

`managed` becomes a 409 with code `MANAGED_MEMBERSHIP` and a message naming the sources
("Granted by group F&E. Change the group to remove it."). `details` is `Record<string, string>`
(`packages/server/src/api/errors.ts:40`), so the sources travel as one string:
`details: { sources: 'group:<id>,idp_role:entra:Selva.Admin' }`.

`ApiErrorCode` is a closed, append-only list (`errors.ts:12-30`). This spec appends
`MANAGED_MEMBERSHIP`, `MANAGED_PERMISSION`, `DIRECTORY_CONSENT_REQUIRED`,
`GROUP_HIDDEN_MEMBERSHIP`, `GROUP_UNREADABLE` and `DIRECTORY_GROUP`.

`applied` can leave the row where it was: an admin sets `viewer` on a row a group holds at
`editor`. The handler answers 200 with the effective role, and the UI names the source that holds
it up.

Callers that never touch a managed row stay as they are: invite acceptance skips an existing member
(`packages/selva/src/routes/accept-invite/+page.server.ts:214`), and admin user creation adds a new
row (`packages/selva/src/routes/api/admin/users/+server.ts:113`).

The permissions branch of the org PATCH (`orgMembers.ts:133-163`) is not a hand edit of the role
and goes through unchanged. A reconcile that changes the role later resets permissions to the
role's defaults, as every role change does (`permissions.md` §3).

`removeOrgMember` additionally calls `groups.removeUserFromOrgManualGroups(orgId, userId)` after a
successful removal, so a manual group does not keep a non-member who would be re-added the moment
the group gains a grant.

### 6.4 Platform permission edits

`PATCH /api/admin/users/[id]` (`packages/selva/src/routes/api/admin/users/[id]/+server.ts:33-65`)
refuses with `409 MANAGED_PERMISSION` a new set that drops a permission recorded as role-sourced,
naming the app role. Adding permissions by hand is unaffected; a permission already recorded stays
recorded.

### 6.5 Sign-in completion

```ts
export interface SignInDeps extends ReconcileDeps, UserStatusDeps {
	data: IDataProvider;
	userProfile: IUserProfileStore;
	directoryConfig: {
		newUserDefaults(): Promise<NewUserDefaults | null>;
		linkedGroupIds(): Promise<string[]>;
	};
}

export type SignInOutcome = { kind: 'ok' } | { kind: 'disabled' };

export function completeOidcSignIn(
	deps: SignInDeps,
	result: OAuthExchangeResult,
	opts: { setupProven: boolean }
): Promise<SignInOutcome>;
```

1. `memberOf(userId, linkedGroupIds)`, once. The sign-in's token is good for one call (§5.3), and
   steps 2 and 5 both need the answer.
2. `user.disabled`:
   - directory has `disabledByDirectory` for the user, and step 1 returned at least one group:
     `enableUser(..., { origin: 'directory' })` as system, and continue;
   - otherwise return `disabled`.
3. `bootstrapUserSession(user, setupProven)`
   (`packages/selva/src/lib/server/auth-bootstrap.server.ts:85`), with `user.email` cleared first
   when `emailVerified === false`, so a guest's address never satisfies
   `shouldBootstrapAdmin` (line 187). With the variable unset the setup link decides, whoever
   holds it.
4. `created`: apply new-user defaults (§7.5) and set the display name from
   `metadata.displayName` through `userProfile.updateProfile` when the profile has none.
5. Directory groups, `syncDirectoryGroups(deps, userId, groups)` with step 1's answer. On `ok`,
   for each Selva group linked to one of the linked Entra groups, add or remove this user
   (`setMembers` with the one-user difference) and mark the link `managed` when the user is in at
   least one. On a failure: log and skip; a sign-in never removes anyone on a failed read.
6. `reconcileProvisionedAccess(userId)`.

`syncDirectoryGroups` is exported: the API-token broker runs the same step at every renewal
(entra-tokens §4.2). `NewUserDefaults` is the `newUserDefaults` object of §5.6.

`bootstrapUserSession` itself stays in the app: it is shared with the Supabase and email-link
callbacks. The core receives it as a function in `deps`.

### 6.6 Group lifecycle hooks

| Event                    | Who calls                                                                                                                 | Then                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Group members changed    | group routes, refresh, sign-in                                                                                            | reconcile `added ∪ removed`                                                                                                                                        |
| Group grants changed     | group PATCH                                                                                                               | reconcile all members                                                                                                                                              |
| Group linked or unlinked | group PATCH (`directory`)                                                                                                 | members replaced by the directory's (on link) or kept frozen as manual (on unlink); reconcile the difference                                                       |
| Group deleted            | group DELETE                                                                                                              | `provenance.usersWithSource(group)`, delete the group, reconcile those users                                                                                       |
| Project deleted          | `deleteProjectWithBlobs` (`packages/server/src/projects/delete-with-blobs.ts:41`) with optional `groups` and `provenance` | after the delete: `provenance.deleteForProject`, `groups.removeProjectGrants`, reconcile members of the returned groups (their implied org membership may be gone) |
| Org deleted              | `LocalOrgStore.deleteOrg` cascade (§3.4)                                                                                  | nothing to reconcile: every row of the org is gone                                                                                                                 |
| User deleted             | `onUserDeleted` (§3.4) and `EntraAuthProvider.deleteUser`                                                                 | records, group memberships and the link are gone                                                                                                                   |
| User enabled             | `enableUser` core                                                                                                         | reconcile                                                                                                                                                          |

`deleteProjectWithBlobs` has two callers (`handlers/projects.ts:243`,
`routes/api/admin/projects/[id]/+server.ts:74`); both pass the new deps.

### 6.7 Directory refresh

```ts
export interface RefreshResult {
	scope: 'all' | 'group';
	created: string[];
	disabled: string[];
	enabled: string[];
	heldBack: { userId: string; reason: 'last_admin' | 'sole_owner' | 'admin_target' }[];
	failedGroups: { externalId: string; reason: DirectoryFailure }[];
	/** Users whose address in the directory is held by another account. */
	addressConflicts: string[];
}

export function refreshFromDirectory(
	deps: SignInDeps,
	ctx: RequestContext,
	opts: { groupExternalId?: string }
): Promise<RefreshResult>;
```

1. Re-read each linked group's name from Entra and overwrite `displayName`: Entra wins. A group
   that no longer exists (`not_found`) or has turned hidden-membership counts as a failed group
   (step 6). Then read the members of every linked group (or the one) with the actor's token.
   `token_required` on the first call ends the run with that failure, before any write.
2. For each external id not linked yet: `provisionUser` (applies new-user defaults when created).
3. Mark every user seen `managed: true`. For a seen member whose UPN differs from the stored
   address: `setEmail`. A 409 is tried once more after the loop, which settles a reused address
   whichever order the two users were read in. What still conflicts goes to `addressConflicts`.
4. Update the members of every Selva group linked to a read group; reconcile the differences.
5. Re-enable: a seen user with `disabledByDirectory` → `enableUser(origin: 'directory')`;
   `admin_target` lands in `heldBack`.
6. Disable, **full refresh only, and only if every linked group was read**: a `managed` link whose
   user was in none of the groups and is not disabled → `disableUser(origin: 'directory')`.
   `admin_target`, `last_admin`, `sole_owner` land in `heldBack`. A refresh of one group, or one
   with a failed group, disables nobody: a user missing from one group may sit in another.
7. Write `lastRefresh`, emit `directory.refreshed`.

One refresh at a time per process; a second request gets 409.

`managed` is never cleared. A directly assigned user who was in a linked group once is disabled by
the next full refresh after leaving it, and again after an admin enables them. Entra still lets
them sign in; Selva doesn't. Putting them back in a linked group keeps them in.

### 6.8 Header-auth import and the password admin

Both run from the command line, with the instance stopped, before `SELVA_AUTH_PROVIDER` changes to
`entra`. They can't be routes. After the switch `auth-users.json` is empty, so the hook sends every
page to `/setup` (`packages/selva/src/hooks.server.ts:118-129`). `/setup` sends it on to `/login`,
because the old `instance_admin` row still exists
(`packages/selva/src/routes/setup/+page.server.ts:33-35`). And a Microsoft sign-in creates a user
with a fresh id and no rights. Nobody could reach an admin page to press Import. Stopped, because
the running process loads these files once and writes its own copy back.

| Command                                  | Does                                                            |
| ---------------------------------------- | --------------------------------------------------------------- |
| `selva entra import-header-auth`         | `importHeaderAllowlist`, prints the result, writes `lastImport` |
| `selva entra add-password-admin <email>` | asks for a password twice, then `createPasswordAdmin`           |

The commands live in `packages/cli/src/commands/entra.js`. Their cores are exported from
`packages/selva/src/lib/server/config/cli-entry.ts`, so `generate:cli-config` carries them into
`packages/cli/src/generated/config.js`, like `setupUrl` today. Both refuse a deployment whose data
provider isn't `local`.

```ts
export interface HeaderImportResult {
	imported: string[];
	alreadyPresent: string[];
	conflicts: { userId: string; reason: 'email_taken' | 'no_identifier' }[];
}

export function importHeaderAllowlist(
	deps: { users: LocalAuthUserStore; links: EntraLinkStore; config: EntraConfigStore },
	allowlistPath: string
): Promise<HeaderImportResult>;

export function createPasswordAdmin(
	deps: { users: LocalAuthUserStore; data: IDataProvider },
	input: { email: string; password: string; orgId?: string }
): Promise<{ userId: string; orgId: string }>;
```

For each `AllowlistEntry` (`packages/providers/header-auth/src/users.ts:16-32`):

- same id already in `auth-users.json` → `alreadyPresent` (makes the import repeatable);
- an empty `upn` and no `email` → `no_identifier` (the type requires `upn`; a hand-edited file may
  lack it);
- `importUser({ id, email: email ?? upn, createdAt, lastLoginAt, disabled })`; 409 →
  `email_taken`;
- add a pending UPN entry (`claimedByUpn ?? upn`, lower-cased);
- `disabled` → the user is imported disabled with `disabledByDirectory: false`: an admin disable,
  which no refresh lifts.

No defaults are applied and no memberships or permissions are touched: they already point at the
same UUID. The file is read, never written.

`EntraLinkStore` and `EntraConfigStore` are the provider's stores behind §5.5 and §5.6. The
allowlist is `header-allowlist.json` in `HEADER_AUTH_DATA_DIR`, else `DATA_PATH`
(`packages/providers/header-auth/src/HeaderAuthProvider.ts:370-378`). The result goes to
`lastImport` in `entra-config.json`, which `/admin/directory` shows with its conflicts. A conflict
is fixed in the allowlist or by deleting the stale account; then the command runs again.

`createPasswordAdmin`: `createUser(email, password)` (409 when the address exists), `ensureUser`,
`instance_admin` through `permissions.set` as system, and `addOrgMember` as `owner` with the
owner's default permissions in `orgId`, or in the only org under single tenancy. With several orgs
and no `orgId` it refuses. This is the account the plan requires before the switch. header-auth has
no passwords, so it can't exist earlier.

---

## 7. Reconcile rules

### 7.1 Inputs

For user U:

- `idp` = `auth.provisioning?.desiredGrants(U)` (platform permissions, org roles). An auth provider
  with no `provisioning` leaves `idp` unknown, not empty: records whose source is an IdP role, and
  the grants they hold, stay as they are. An instance switched back to header-auth keeps what the
  Entra roles had granted.
- `grp` = for each group G with U as member:
  - `G.grants.orgRole` → org target `G.orgId`, that role, source `group:G`;
  - each project grant whose project still exists in `G.orgId` → project target, that role,
    source `group:G`, plus org target `G.orgId` with role `member`, source `group:G`.
- `disabled` = `auth.getUser(U)?.disabled`.

Desired sources per target are merged: one source per (target, source id), highest role if a source
grants twice.

### 7.2 Membership targets (org and project)

Order: project targets first, org targets after, so the org rule sees the final project rows.

For each target T in (desired targets ∪ targets of U's records):

1. `row` = the current row; `rec` = the record.
2. No `rec` and desired sources exist: create `rec` with `baseline = row?.role ?? null`.
3. `rec.sources` = desired sources for T.
4. `effective` = highest of `rec.baseline` and the source roles; order `member < admin < owner`,
   `viewer < editor < owner`. A hand `owner` stays `owner`; sources never reach it.
5. Org target only: `effective` is null but U still has a live project row in that org → keep the
   row as it is and delete `rec`; the row is now a plain hand row. This is the plan's "never run the
   org-removal cascade".
6. `disabled` and `effective` ranks above `row?.role` → hold back (`user_disabled`): leave the row,
   keep the sources in `rec` so the enable reconcile applies them.
7. Write the difference: add (`addOrgMember` with `DEFAULT_ORG_PERMISSIONS[role]`,
   `packages/platform/src/organizations/schemas.ts:114`, or `addProjectMember`), change role
   (`updateOrgMemberRole` / `updateProjectMemberRole`), or remove. An org removal reaches
   `removeOrgMember` only when step 5 found no project row, so its cascade
   (`organizations/interface.ts:63-74`) has nothing left to take. It is followed by
   `groups.removeUserFromOrgManualGroups`, as a removal by hand is (§6.3): a manual group never
   keeps a non-member.
8. `rec.sources` empty → delete `rec`; else `put`.
9. Emit `provisioned_access.changed` for every written difference.

A project grant to a project in another org than the group's is ignored and logged. The group
routes refuse it (§8.4); this catches a project moved between orgs later.

### 7.3 Platform targets

1. `held` = `permissions.getFor(U)`; `want` = permissions from `idp`.
2. P in `want`, not in `held`: add, record `{ baseline: null, sources }`. Skip and hold back
   (`user_disabled`) when U is disabled; `instance_admin` is never granted to a disabled user, as
   today (`instanceAdmins.server.ts:57-67`).
3. P in `want` and in `held` without a record: held by hand. No record, no write.
4. P in `want` and recorded: update sources; clear `pendingRemoval`.
5. P recorded, not in `want`: remove it.
6. One `permissions.set` with the result, through the same seam that emits
   `platform_permissions.changed` (`packages/selva/src/lib/server/permissions.server.ts:12-30`;
   the seam moves to `@selvajs/server` with the core so both sides emit).
7. `last_admin`: retry without removing `instance_admin`, keep its record with `sources: []` and
   `pendingRemoval: true`, report it in `heldBack`. Every later reconcile of any user whose
   `instance_admin` changes also retries the pending ones, so the grant goes as soon as another
   admin exists.

### 7.4 Overlap, in one table

| Before                                                   | Source change               | After                               |
| -------------------------------------------------------- | --------------------------- | ----------------------------------- |
| no row                                                   | group A grants `viewer`     | `viewer`, baseline null, {A}        |
| `viewer` by hand                                         | group A grants `editor`     | `editor`, baseline `viewer`, {A}    |
| `editor`, baseline `viewer`, {A}                         | A goes                      | `viewer`, no record                 |
| `editor`, baseline null, {A, B:`viewer`}                 | A goes                      | `viewer`, {B}                       |
| `viewer`, baseline null, {A}                             | admin sets `editor` by hand | `editor`, baseline `editor`, {A}    |
| `editor`, baseline null, {A:`editor`}                    | admin sets `viewer` by hand | `editor` (still), baseline `viewer` |
| `viewer`, baseline null, {A}                             | admin removes the row       | 409 `MANAGED_MEMBERSHIP`            |
| `owner` by hand                                          | group A grants `editor`     | `owner`, baseline `owner`, {A}      |
| org `member`, {A via project grant}, project row by hand | A goes                      | org row kept, record deleted        |
| `instance_admin` by hand                                 | role grants it              | unchanged, no record                |
| `instance_admin`, {role}, only admin                     | role goes                   | kept, `pendingRemoval`              |

### 7.5 New-user defaults

Applied once, by `completeOidcSignIn` (created), `provisionUser` routes and the refresh (created):
`addOrgMember(member)` in `defaults.orgId` unless a row exists, then `addProjectMember(projectRole)`
unless a row exists. Hand rows, no record: the reconcile never sees them. Project or org gone →
skipped, logged, and `/admin/directory` shows the warning. Never applied by the header-auth import.

### 7.6 Lifecycle

| Case                                    | Result                                                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Group deleted                           | its sources leave every record; rows fall to baseline or other sources (§6.6)                                                                   |
| Group grant to a project removed        | same, for that project and the implied org source                                                                                               |
| Project deleted                         | its rows go with the project; records and grants are dropped; implied org sources re-evaluated                                                  |
| Org deleted                             | groups and records of the org deleted with it                                                                                                   |
| User deleted                            | records, group memberships, link deleted (§3.4, §5.5). Their next Entra sign-in creates a fresh user: disable keeps someone out, delete doesn't |
| User removed from org by hand           | refused while a source manages the org row; else removed, and dropped from the org's manual groups                                              |
| User leaves a directory group           | next sign-in or refresh removes them from the Selva group; reconcile drops the grants                                                           |
| User in no linked group (full refresh)  | `managed` users disabled through the core; direct assignees never `managed`, never disabled                                                     |
| Last instance admin                     | removal held back as `pendingRemoval`                                                                                                           |
| Last org owner                          | out of reach: groups never grant or take `owner`; directory disable refuses (`sole_owner`)                                                      |
| Disabled user                           | no increases (rows or permissions), decreases apply; enable reconciles the rest                                                                 |
| Admin disables a directory-managed user | `disabledByDirectory: false`; refresh never re-enables                                                                                          |
| Address changed in Entra                | copied at the user's next sign-in or the next refresh that reads them; the old one stays while another account holds the new one                |
| Auth provider without `provisioning`    | IdP-role records and the grants they hold stay untouched                                                                                        |
| Admin enables a user not in any group   | allowed; the next full refresh disables them again                                                                                              |

---

## 8. Routes

Every new handler: parse, guard, delegate to the cores above, serialize. Admin routes deny with 403;
`/api/admin/directory/*` answers 404 when `auth.directory` is absent; group routes answer 404 when
`data.groups` is absent.

The `/api/v1` routes are declared in `V1_ENDPOINTS`
(`packages/selva/src/lib/server/api/v1/registry.ts`), each with a scope; the OpenAPI document is
built from that. The admin routes go into the `REQUIRED` map of
`packages/selva/src/routes/api/admin/__tests__/admin-guards.test.ts`, which fails on any admin
route it doesn't list. All of them go into the route matrix of `docs/contributing/permissions.md`
§8 when implemented.

### 8.1 `/auth/oauth/start` and `/auth/oauth/callback`

`/auth/` is a public prefix, and the hook attaches no session there
(`packages/selva/src/hooks.server.ts:233`, `:535-536`). Where a rule below needs the signed-in user,
the route resolves `admin_session` itself, through the same `verifyToken` and row reads the hook
uses.

`GET /auth/oauth/start?provider=azure&redirectTo=/library[&purpose=directory]`

- 404 unless `auth.oauth?.flow === 'oidc'`; 400 for a provider not in `listProviders()`.
- `purpose=directory`: needs a session with `manage_instance_users`, else 403. Adds
  `extraScopes: ['https://graph.microsoft.com/GroupMember.ReadBasic.All', 'https://graph.microsoft.com/User.ReadBasic.All', 'https://graph.microsoft.com/Group.ReadBasic.All']`.
- Mints `state`, `nonce`, `codeVerifier` (32 random bytes each, base64url), challenge S256. `state`
  starts with the purpose and a dot (`signin.`, `directory.`), which tells the callback which
  cookie to read.
- Sets `oauth_state_<purpose>`, one cookie per purpose, so a sign-in in one tab and a directory or
  broker round trip in another don't overwrite each other (httpOnly, `SameSite=Lax`, `Secure` per `cookiesAreSecure`, 10 minutes, the
  same attributes as `packages/selva/src/lib/server/auth/oauthState.server.ts:31-41`) to
  `base64url(JSON)` plus an HMAC-SHA256 under a key derived from `SELVA_HMAC_KEY`:

  ```json
  { "s": "<state>", "n": "<nonce>", "v": "<verifier>", "r": "/library", "p": "signin" }
  ```

  `p`: `signin` | `directory`. `r` passes `safeRedirectTarget` before it is stored.

- 303 to `getOAuthAuthorizationUrl('azure', r, { state, nonce, codeChallenge, redirectUri })`,
  `redirectUri` = `publicUrl(url).origin + '/auth/oauth/callback'`, so a user who came in on the
  internal URL returns there, and one from Application Proxy returns to the external URL. An
  origin outside `redirectUris` (§5.1): 400, before anything goes to Entra; a spoofed `Host` must
  not pick the callback. The callback computes the same value for the exchange: the state cookie
  is host-bound, so it only arrives on the host that started. No `prompt` parameter: Entra
  answers silently when it has a session and asks when it hasn't.

`GET /auth/oauth/callback?code=…&state=…` or `?error=…&error_description=…`

| Condition                                  | Response                                                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| cookie missing, bad HMAC, `state` mismatch | 400 "Sign-in session expired. Please try again." (cookie cleared either way)                                                                                          |
| `error` present                            | log `error`; `p=directory`: 303 `r` with `?directory=refused`, session untouched; else clear the marker (§8.2) and `admin_session`; 303 `/login?error=signin_refused` |
| exchange `null`                            | the same split, with `directory=failed` and `signin_failed`                                                                                                           |
| `p=directory`, user ≠ session user         | 403; no session change                                                                                                                                                |
| `p=directory`                              | 303 `r` (session unchanged; the token sits in provider memory)                                                                                                        |
| `completeOidcSignIn` → `disabled`          | clear the marker and `admin_session`; 303 `/login?error=account_disabled`                                                                                             |
| ok                                         | `setSessionCookie`, set the marker; 303 `r`                                                                                                                           |

Clearing the marker on every failed sign-in is what stops a redirect loop: the hook restarts the
sign-in only while the marker is there (§8.2), and without it the next request lands on `/login`.
`error_description` is never logged: it can carry the UPN.

The login and setup pages build the button href from a new `oauthFlow` field in their loaders
(`routes/login/+page.server.ts:77`, `routes/setup/+page.server.ts:41`): `'oidc'` →
`/auth/oauth/start?…`, else today's `/auth/supabase/start?…` (`login/+page.svelte:55`,
`setup/+page.svelte:45`).

### 8.2 Hook: expired session

The session cookie can't signal an expired session: its `maxAge` is the session's own 8 hours
(`packages/selva/src/lib/server/admin-auth.server.ts:11`, `:94`), so the browser has dropped it by
then. A marker cookie does: `selva_idp`, value `oidc`, httpOnly, `SameSite=Lax`, `Secure` per
`cookiesAreSecure`, 30 days. The callback sets it on a completed sign-in.

At `packages/selva/src/hooks.server.ts:523`, before the redirect to `/login`: when
`providers.auth.oauth?.flow === 'oidc'`, the request is a `GET` page route, and it carried the
marker, redirect to `/auth/oauth/start?provider=<first listed>&redirectTo=<same value>` instead.
Other methods keep the redirect to `/login`, JSON routes their 401 (lines 505-521).

The marker is deleted by sign-out (`destroySession`, `routes/logout/+page.server.ts:16`), by every
failed sign-in callback (§8.1), and by the `/login` loader. The last one is the way out when Entra
is set up wrong: Microsoft then shows its own error page and never calls back, so nothing else
would clear the marker, and the password admin opens `/login` by hand.

### 8.3 Admin directory API

| Route                                      | Method | Gate                    | Body / response                                                                                                                                                               |
| ------------------------------------------ | ------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/admin/directory`                     | GET    | `manage_instance_users` | `{ provider, linkedGroups, roleMappings, newUserDefaults, lastRefresh, lastImport, hasDirectoryToken, warnings }`                                                             |
| `/api/admin/directory/groups`              | POST   | `manage_instance_users` | `{ externalId }` → 201 group (name read from Entra). 401 `DIRECTORY_CONSENT_REQUIRED` `{ startUrl }`; 422 `GROUP_HIDDEN_MEMBERSHIP` or `GROUP_UNREADABLE`; 409 already linked |
| `/api/admin/directory/groups/search`       | GET    | `manage_instance_users` | `?q=` (min 2 chars) → `[{ externalId, displayName, hiddenMembership, linked }]`                                                                                               |
| `/api/admin/directory/groups/[externalId]` | DELETE | `manage_instance_users` | 204; 409 while a Selva group points at it (names the count, not the groups' members)                                                                                          |
| `/api/admin/directory/role-mappings`       | PUT    | `instance_admin`        | `[{ appRole, platformPermissions, org }]` → 200; reconciles `usersWithRole` of every changed role                                                                             |
| `/api/admin/directory/defaults`            | PUT    | `instance_admin`        | `{ orgId, projectId, projectRole: 'viewer' \| 'editor' } \| null`; 422 when the project isn't in the org                                                                      |
| `/api/admin/directory/refresh`             | POST   | `manage_instance_users` | `{ groupExternalId? }` → `RefreshResult`; 401 `DIRECTORY_CONSENT_REQUIRED`; 409 refresh running                                                                               |
| `/api/admin/directory/users`               | GET    | `manage_instance_users` | `?q=` (min 2 chars) → `DirectoryUser[]`                                                                                                                                       |
| `/api/admin/directory/users`               | POST   | `manage_instance_users` | `{ externalId }` → 201 `{ user, created }`; emits `user.created` when created; applies defaults                                                                               |
| `/api/admin/users/[id]/enable`             | POST   | `manage_instance_users` | 204; 404, 501 as disable; 403 when enabling would bring back a platform permission and the caller lacks `instance_admin` (§6.1)                                               |

- `role-mappings`: `platformPermissions` must be a subset of `ALL_PLATFORM_PERMISSIONS`; `org.role`
  `admin` or `member` (400 otherwise); `org.orgId` must exist.
- `defaults` takes `instance_admin`, not `manage_instance_users`: the default hands every new user
  a role in a project, and only `instance_admin` passes the management bypass for project members
  (`permissions.md` §5). With the lower gate, someone who can't manage a private project could put
  new users on it.
- No route links a user to a directory account by hand, and none imports the header-auth
  allowlist: the first doesn't exist (§1.3), the second is a command (§6.8).
- Linking or unlinking a group, saving the role mappings and saving the defaults emit the
  `directory.*` events of §2.3.
- `warnings`: `no_password_admin` (no enabled user who has a local credential, holds
  `instance_admin` and owns an org), `defaults_missing`, `import_conflicts` (the last import left
  some), `address_conflicts` (the last refresh left some), `group_referenced_by_none` (a linked Entra
  group that no Selva group uses: it still counts for access, but grants nothing).
- `/api/admin/users/[id]/access` (`routes/api/admin/users/[id]/access/+server.ts`) gains
  `groups: { id, name, orgId }[]`, `directoryLink: DirectoryLink | null`, a `managed` field on each
  org and project entry it already returns, and `platformPermissions: { permission, sources }[]`
  for the role-sourced ones. `UserAccess` has no platform-permission entries today
  (`packages/server/src/organizations/user-access.ts:122-125`): its `platformGrants` are
  platform-project grants. Same visibility rules as today.

### 8.4 Group API (team shell)

Base `/api/v1/orgs/[orgId]/groups`. Every handler: `requireSession`, `requireManageOrgMembers`,
`requireActingOrg` (`packages/server/src/access/guards.ts:160`, `:208`), the same pair the member
handlers run (`orgMembers.ts:89-95`).

**Grant check.** `requireCanGrant(req, orgId, grants)`, a new guard in `@selvajs/server/access`:

- each project in `grants.projects`: `requireCanManage(req, projectId, 'members')`
  (`guards.ts:540`), and the project's `orgId` equals the group's (422 otherwise);
- `grants.orgRole === 'admin'`: `canChangeOrgRole({ actorMember, role: 'admin' })`
  (`packages/platform/src/access/rules.ts:270`), 403 otherwise.

A change runs the check over the grants **before and after**, so taking away an admin grant is
owner-only too.

| Route                       | Method | Extra check                                                                                                                   | Body / response                                                                                     |
| --------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `/groups`                   | GET    | —                                                                                                                             | `{ items: [{ id, name, directory: { externalId, displayName } \| null, grants, memberCount }] }`    |
| `/groups`                   | POST   | `requireCanGrant(grants)`; a `directory` link counts as a member change                                                       | `{ name, grants?, directory?: { externalId } }` → 201; 409 duplicate name; 422 unknown linked group |
| `/groups/[groupId]`         | GET    | —                                                                                                                             | group + `members: [{ userId, displayName }]` (names, never emails, as `projectMembers.ts:40`)       |
| `/groups/[groupId]`         | PATCH  | name only: none; `grants` or `directory`: `requireCanGrant(before ∪ after)`                                                   | `{ name?, grants?, directory?: { externalId } \| null }` → 200                                      |
| `/groups/[groupId]`         | DELETE | `requireCanGrant(grants)`                                                                                                     | 204                                                                                                 |
| `/groups/[groupId]/members` | PUT    | `requireCanGrant(grants)`; manual groups only (409 `DIRECTORY_GROUP`); each user `requireTargetIsOrgMember` (`guards.ts:364`) | `{ userIds }` → `{ added, removed }`                                                                |

- Schemas refuse `owner` for both roles (400). A group from another org is 404.
- `directory.externalId` must be one of `directory.listLinkedGroups()`: an org admin links to what
  an instance admin linked, and needs no Graph token.
- Linking replaces the members with the directory's last known set (from the sign-ins and refreshes
  of other Selva groups linked to the same Entra group), else empty until the next refresh.

**Member lists.** `listOrgMembers` (`handlers/orgs.ts:31`) and `listProjectMembers`
(`projectMembers.ts:34`) add to each item, when a record exists:

```ts
managed?: { baseline: string | null; sources: { kind: 'group' | 'idp_role'; id: string; label: string; role?: string }[] };
```

Additive; clients that ignore it see today's shape.

---

## 9. Logging and personal data

- Logged: `userId`, `tid`, `oid`, `groupId`, group external ids, event names, Entra `error` and
  `error_codes`, counts. Never: tokens, codes, claims other than `tid`/`oid`, Graph payloads,
  `error_description`, UPNs, emails, display names, member lists.
- `entra-links.json` (UPNs in `pending`), `entra-config.json` (user ids), `groups.json` (members)
  and `provenance.json` are personal data. Erasure reaches all four (§3.4, §5.5). The inventory in
  `docs/self-hosting/concepts/data-privacy.md` gets them when the code lands.
- Directory tokens and sign-in tokens live in process memory only, per user, until expiry or first
  use; a restart drops them.

---

## 10. Tests

Conformance suites live in `packages/platform/src/testing/suites/` and are exported from
`testing/index.ts`, like the existing ones (`testing/index.ts:1-71`). Server cores are tested with
the harness in `packages/server/src/testing/`. Route tests follow the existing `__tests__` folders.

### 10.1 `runOAuthAuthConformance` (extended)

Its options take `sessionRefresh` as required today (`oauthAuthSuite.ts:12-16`); it becomes
optional and the refresh case runs only when given.

- `flow: 'oidc'`: `getOAuthAuthorizationUrl` with a request puts `state`, `nonce`,
  `code_challenge`, `code_challenge_method=S256` and the exact `redirect_uri` in the URL.
- `flow: 'oidc'`: `exchangeOAuthCode(code)` without `exchange` returns `null`.
- `exchangeOAuthCode` returns `null` for a code nobody issued (existing).

### 10.2 `runEnableUserConformance` (new, in `authProviderSuite.ts`)

- disable, then enable: `getUser().disabled` is false and `verifyLogin`/`verifyToken` accept again.
- enabling an enabled user returns `ok`.
- `not_found` for an unknown id.
- enable does not touch platform permissions.

Run by local, header-auth and entra.

### 10.3 `runDirectoryConformance` (new)

Against a fake directory (the provider's `fetch` seam serving canned Graph responses):

- `searchUsers` without a token → `token_required`.
- `listGroupMembers` returns users only, direct only, each with its sign-in name.
- `provisionUser` twice for one external id: one user, `created` true then false; the link's `kind`
  is `unknown`; a `#EXT#` UPN takes `mail` as the address.
- `updateLink` round-trips `managed` and `disabledByDirectory`.
- `memberOf` after the sign-in token was used once → `token_required`.
- `linkGroup` on a group whose member read fails → failure, nothing stored.
- `linkGroup` on a group with `visibility: HiddenMembership` → `forbidden`, nothing stored.
- `linkGroup` stores Entra's `displayName`; a later refresh after a rename in Entra overwrites it.
- `searchGroups` without a token → `token_required`.
- `deleteUser` removes the link and the pending entry: `findUserId` returns `null`, and no file of
  the provider holds the user's id or UPN afterwards.

### 10.4 `runProvisioningConformance` (new)

- unknown user → `[]`.
- stored roles with the default mapping → `instance_admin` from `idp_role:entra:Selva.Admin`.
- a mapping with `org` → an org grant, never `owner`.
- `usersWithRole` lists exactly the users whose last roles carried it.

### 10.5 `runGroupStoreConformance` (new)

- create, get, list by org; duplicate name in one org → 409, same name in two orgs → ok.
- `setMembers` returns the exact difference; idempotent on a second call.
- `listGroupsForUser` and `listGroupsByDirectory`.
- `removeProjectGrants` returns the affected group ids and leaves other grants.
- `removeUserFromOrgManualGroups` leaves directory groups alone.
- `deleteForOrg` and `eraseUser`.

### 10.6 `runProvenanceStoreConformance` (new)

- `put` upserts by (user, target); targets of different kinds never collide.
- `listForOrg` and `listForProject` return only their targets.
- `usersWithSource`, `deleteForProject`, `deleteForOrg`, `eraseUser`.

### 10.7 `runUserErasureConformance` (existing `userErasureSuite.ts`)

- a deleted user is gone from group members and provenance.

### 10.8 Server cores

`users/` (disable and enable):

- admin disable revokes tokens, emits `user.disabled`, clears `disabledByDirectory`.
- directory disable sets `disabledByDirectory`, emits both events.
- `admin_target` when a `manage_instance_users` actor targets an admin.
- `last_admin` and `sole_owner` refuse without a write; a failed provider disable restores the
  permissions (today's `sole-admin-sequencing.test.ts` moves to the core).
- enable reconciles: a role-sourced `instance_admin` comes back, a hand-set one does not.
- enable by a `manage_instance_users` actor of a user whose roles map to a platform permission →
  `admin_target`, nothing written; the same enable as system (a sign-in) passes.

`provisioning/` reconcile, one test per row of §7.4, plus:

- project rows processed before org rows: removing a group's last project grant with a hand
  project row elsewhere in the org keeps the org row and drops the record.
- org removal never runs while a project row exists (assert `removeOrgMember` not called).
- disabled user: increases held back, decreases applied; enable applies the held-back ones.
- `pendingRemoval` goes once a second admin exists.
- a project grant to another org's project is ignored and logged.
- no provenance store → no writes.
- auth provider without `provisioning`: an `idp_role` record and its permission stay.
- an org removal by the reconcile drops the user from the org's manual groups.
- two reconciles of one user in parallel produce the result of running them in sequence.

`applyHandEdit`:

- unmanaged row → `unmanaged`, the handler writes as before.
- each caller of §6.3: managed removal → 409 `MANAGED_MEMBERSHIP` with sources; managed role change
  → baseline updated, effective written; reclaim on a managed row → `owner`.
- `addProjectMember` and `reclaimProject` racing a reconcile of the same project: the result is one
  of the two orders, never a mix.

`completeOidcSignIn`:

- new user gets the defaults once; second sign-in adds nothing.
- guest with an email equal to `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` does not become admin; a member does.
- `memberOf` failure removes no one.
- `memberOf` is called once per sign-in, for a directory-disabled user too.
- directory-disabled user back in a linked group is re-enabled; admin-disabled user is refused.

`refreshFromDirectory`:

- creates missing users with defaults; marks seen users `managed`.
- full refresh disables a `managed` user in no group; a never-`managed` direct assignee stays.
- one-group refresh and a refresh with a failed group disable nobody.
- `token_required` before any write.
- last admin and sole owner end in `heldBack`.
- a member renamed in Entra gets the new address; a reused address settles in either read order;
  a real conflict lands in `addressConflicts` and changes nothing.
- a user once `managed` and now in no group is disabled again after an admin enabled them.

`importHeaderAllowlist`:

- same UUID, no password, `createdAt` and `lastLoginAt` kept; memberships untouched.
- second run: everything `alreadyPresent`.
- email taken → conflict; no identifier → conflict; disabled entry imported disabled with
  `disabledByDirectory: false`.
- first Entra sign-in of an imported user links through the pending UPN; a guest with the same
  sign-in name does not.

`createPasswordAdmin`:

- the user has a password, holds `instance_admin` and is `owner` of the org.
- an address that exists → 409, nothing written; several orgs and no `orgId` → refused.

### 10.9 Entra provider

- auto-link: member, no password, no link, UPN matches → linked; password account → new user is
  not created and exchange returns `null` (email taken); guest → never auto-linked.
- ID token with wrong `tid`, `aud`, `nonce` or an expired `exp` → `null`.
- `roles` missing → stored as `[]`.
- a member whose UPN changed: the address follows; held by another account: it stays, and the
  sign-in still succeeds.
- two exchanges for one new `(tid, oid)` at once: one user, one link.
- `entra-links.json` with another `tenantId` fails startup; so does a data provider other than
  `local`.
- nothing written to either file contains a token (scan the files after a full flow).

### 10.10 Routes

- `/auth/oauth/callback`: state mismatch 400; `error` and failed exchange clear `admin_session`;
  `p=directory` with another user's account 403; open redirect in `redirectTo` falls back to
  `/library`.
- hook: no session and the marker on a page GET under `oidc` → start route; without the marker →
  `/login`; a POST → `/login`; a JSON route → 401. Sign-out and the `/login` loader delete the
  marker; a failed callback does too.
- two origins in `ENTRA_ORIGINS`: a start on each sends its own callback URL; a start whose
  origin is not listed → 400 and no redirect to Entra.
- `/auth/oauth/start?purpose=directory` and the callback resolve the session from the cookie
  themselves: without one, 403.
- a sign-in and a directory round trip started in two tabs both complete.
- `PUT /api/admin/directory/defaults` by a `manage_instance_users` holder → 403.
- every directory and group route: the gate in the tables of §8, 404 without the capability.
- group PATCH by an org admin removing an `admin` grant → 403; adding a project grant for a private
  project the actor can't manage → 403.
- admin user PATCH dropping a role-sourced permission → 409 `MANAGED_PERMISSION`.

---

## Where the spec goes beyond the plans

Each point below was agreed with the owner on 2026-12-02. The plans carry the decisions; this list
keeps the reasons.

1. **Direct members only, on both sides: `/me/memberOf` instead of `/me/checkMemberGroups`.**
   Same scope, `User.Read`. `checkMemberGroups` counts nested
   groups, and so would `transitiveMembers` on the refresh side, but Entra's app assignment does
   not nest: someone only in a sub-group of an assigned group is refused at sign-in. Counting
   nesting would show people with grants who can never get in.
2. **One more admin scope, `Group.ReadBasic.All`.** Without it no agreed scope can read a group's
   name (`GET /groups/{id}` and `GET /groups` need `Group.ReadBasic.All` or more). With it the
   admin searches groups by name, Selva stores Entra's name and overwrites it on every refresh,
   and a hidden-membership group is refused by its `visibility` instead of by a failed member
   read. Requested only with the other admin scopes, never at ordinary sign-in. The plan's scope
   table lists it since 2026-12-02.
3. **Linked Entra groups (instance) and Selva groups (org) are two lists.** `/admin/directory`
   links an Entra group to the instance, which makes it count for access and disables. Team →
   Groups attaches a Selva group to one of those for grants. The entra plan's "linked groups" are
   the first list, the groups plan's "directory-linked groups" the second.
4. **Deleting a group needs the rights for its grants,** not only `manage_org_members`. The groups
   plan lists delete with create and rename, but deleting a group that grants `admin` demotes its
   members, which the same plan makes owner-only.
5. **A manual group's members must already be org members.** The plan doesn't say. Without it, an
   org admin could pull any instance user into their org through a group, skipping the invite.
6. **No link by hand.** The first draft let an admin hang an Entra account on any Selva user. That
   is an account takeover for whoever holds the gate: unlink yourself, link your own account to
   someone else, sign in as them. The cases it was for are covered by the pending match of the
   import and by the address sync.
7. **The import and the password admin are commands,** not buttons. After the switch nobody is
   signed in as an admin who could press one (§6.8).
8. **A marker cookie drives the silent re-sign-in.** The session cookie expires together with the
   session, so the hook never sees an expired one (§8.2).
9. **The address follows the UPN,** at sign-in and on refresh. Without it a renamed user keeps the
   old address for good, and a reused address locks its new holder out.
10. **Enabling a user whose Entra role maps to a platform permission, and setting the new-user
    defaults, need `instance_admin`.** Both would otherwise hand out more than
    `manage_instance_users` can hand out directly.
11. **Sign-in on two URLs** (agreed 2026-12-02). The test instance answers on the Application
    Proxy URL and on an internal URL that skips pre-authentication. The plans fixed one redirect
    URI, `<ORIGIN>/auth/oauth/callback`; `ORIGIN` holds only one. The redirect URI now follows the
    request origin, checked against `ENTRA_ORIGINS` (§5.1, §8.1). The app registration carries
    both callback URLs since 2026-12-02. Skipping pre-authentication is safe only because Selva
    signs in against Entra itself; under `SELVA_AUTH_PROVIDER=header` the internal URL stays shut.
