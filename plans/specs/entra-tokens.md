# MCP and Grasshopper under Entra: technical spec

The contracts behind [entra-tokens](../features/entra-tokens.md). The plan says why; this file says
what the code looks like: the broker and refresh flows, the sealed formats, the order of the token
checks, the routes and the hook, the plugin changes and the tests. Where the plan already states a
rule, this spec names the function that enforces it and does not repeat the reasoning.

It builds on [entra-and-groups](entra-and-groups.md) and does not repeat it: `IOAuthAuth` with its
`state`/PKCE request objects (§1.1), `IProvisioning` (§1.4), `entra-links.json` (§5.5),
`entra-config.json` and its role mappings (§5.6), the state cookie and the callback route
(§8.1), and the reconcile (§6.2, §7.3).

Line references point at the Entra branch as of 2026-12-02. When one stops resolving, the code
moved; the contract here still holds.

## Where the code goes

| Package                                | New or changed                                                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@selvajs/platform`                    | `auth/interface.ts`: `IBearerAuth` and `bearer?` on `IAuthProvider`; `IProvisioning.recordRoles`. Two platform permissions. `apiScope.source`. One event type.                            |
| `@selvajs/entra-provider`              | `EntraBearerAuth`: token verification, broker authorize URL, code redemption, refresh. Default role mappings.                                                                             |
| `@selvajs/server/oauth`                | Brokered grant in the sealed code, refresh envelope, `refresh_token` grant, async `exchange`, discovery fields. New `broker.ts`: `createOAuthBroker`, `admitUser`, the issued-token list. |
| `@selvajs/server/http`                 | `resolveProviderBearer` beside `resolveApiToken`; the cross-site form check takes a bearer test.                                                                                          |
| `@selvajs/server/handlers`             | `brokerConsentOffer`; `revokeOwnApiToken` refuses a provider token; `getMe` reports `source`.                                                                                             |
| `@selvajs/server/tokens`               | `refuseAllApiTokens`.                                                                                                                                                                     |
| `@selvajs/mcp`                         | `acceptsBearer` option on `refuseEarly` and `McpServerOptions`; `keyRequired` and `insufficientScope` exported.                                                                           |
| `@selvajs/selva`                       | Hook order; authorize page branch; callback branch; token route; host wiring; permission labels; audit page lists.                                                                        |
| `@selvajs/schemas`                     | `SelvaAccount.apiKeys` in `wire-schema.json`.                                                                                                                                             |
| `@selvajs/plugin-ui`                   | The "Use an API key" button follows `apiKeys`.                                                                                                                                            |
| `Plugin/Selva.GH/Features/SelvaUpload` | Token set and refresh, token source in `SelvaApiClient`, sign-in id, chunked Windows credentials, no key paste and no server sign-out under Entra.                                        |

---

## 1. Platform (`@selvajs/platform`)

### 1.1 `IBearerAuth`

An optional capability, like `proxyAuth` and `delegatedSession`
(`packages/platform/src/auth/interface.ts:178-182`). Its presence is the plan's generic trigger:
**an auth provider with `bearer` verifies bearer tokens itself, and Selva keys are off.**

```ts
/** Which client a token was issued for. Decides the option and the API scopes. */
export type BearerClientKind = 'mcp' | 'grasshopper';

export interface VerifiedBearer {
	userId: string;
	/**
	 * The kinds whose scope the token carries: one, or both if the IdP puts every consented
	 * scope into a token (§2.1). Which kind the token is for comes from the server's
	 * issued-token list (§3.6); this is the second lock.
	 */
	kinds: readonly BearerClientKind[];
	/** `<provider>:<the token's own id>`. Names no person; changes with every token. */
	tokenId: string;
	/** ISO time the token expires. */
	expiresAt: string;
	/** App roles the token carries. `[]` when the claim is missing. */
	roles: string[];
}

export type BearerFailure =
	/** Not a token of this provider's shape, bad signature, wrong issuer, audience or scope. */
	| 'invalid'
	| 'expired'
	/** Valid token, but its identity links to no Selva user. */
	| 'unlinked';

export type BrokerFailure =
	| BearerFailure
	/** The IdP refused the code or refresh token: revoked, user disabled or unassigned there. */
	| 'refused'
	/** Network error or 5xx at the IdP. Never a reason to forget a sign-in. */
	| 'unavailable';

export interface BrokeredTokens {
	accessToken: string;
	/** Seconds, as the IdP said. */
	expiresIn: number;
	refreshToken: string;
	/** The access token, already verified. */
	bearer: VerifiedBearer;
}

export type BearerResult<T, F> = { ok: true; value: T } | { ok: false; reason: F };

export interface IBearerAuth {
	/** Stable id, used as the `tokenId` prefix and in logs: `'entra'`. */
	readonly id: string;

	/**
	 * Cheap shape test with no I/O: is this bearer one of mine? The hook and MCP use it to
	 * tell a provider token from a `selva_` key before any verification.
	 */
	claims(token: string): boolean;

	verify(token: string): Promise<BearerResult<VerifiedBearer, BearerFailure>>;

	/** The IdP's authorize URL for the broker round trip. */
	authorizationUrl(request: {
		kind: BearerClientKind;
		state: string;
		codeChallenge: string;
		redirectUri: string;
	}): string;

	redeemCode(
		code: string,
		exchange: { kind: BearerClientKind; codeVerifier: string; redirectUri: string }
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>>;

	/**
	 * With `forDirectory`, also leaves a token for one `directory.memberOf(userId)` call
	 * (§2.4 step 5). The caller decides whether the group read is due (§4.2).
	 */
	refresh(
		refreshToken: string,
		kind: BearerClientKind,
		opts?: { forDirectory?: boolean }
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>>;
}

export interface IAuthProvider {
	// ...existing members
	/** Present when the provider issues and verifies bearer tokens for API clients. */
	readonly bearer?: IBearerAuth;
}
```

The provider resolves the token's identity to a user id itself (Entra through `entra-links.json`),
so nothing outside the provider knows what a `tid` or `oid` is.

### 1.2 `IProvisioning.recordRoles`

The broker and the refresh hand fresh roles to the reconcile, so an app role changed in Entra
applies within one token lifetime, not at the next browser sign-in.

```ts
export interface IProvisioning {
	// ...desiredGrants, usersWithRole (entra-and-groups §1.4)
	/**
	 * Stores `roles` as the user's latest word from the IdP (`roles` and `rolesAt` on the link).
	 * True when they differ from what was stored, so the caller reconciles only then.
	 */
	recordRoles(userId: string, roles: readonly string[]): Promise<boolean>;
}
```

Entra's sign-in exchange (entra-and-groups §5.3 step 5) calls the same method.

### 1.3 Platform permissions

`packages/platform/src/permissions/types.ts:13-19`:

```ts
export const PlatformPermissionSchema = z.enum([
	'instance_admin',
	'manage_compute',
	'manage_instance_users',
	'manage_updates',
	'manage_api_tokens',
	'use_mcp',
	'use_grasshopper'
]);

/** Held by ordinary users; none of them admits anyone to `/admin`. */
const USER_PLATFORM_PERMISSIONS: readonly PlatformPermission[] = [
	'manage_api_tokens',
	'use_mcp',
	'use_grasshopper'
];

export const OPERATOR_PLATFORM_PERMISSIONS: readonly PlatformPermission[] =
	ALL_PLATFORM_PERMISSIONS.filter((p) => !USER_PLATFORM_PERMISSIONS.includes(p));

/** The option a client kind needs. `instance_admin` implies both (`hasPermission`). */
export const CLIENT_OPTION_PERMISSION = {
	mcp: 'use_mcp',
	grasshopper: 'use_grasshopper'
} as const satisfies Record<BearerClientKind, PlatformPermission>;
```

The doc comment above the enum gains the two lines. `hasPermission`
(`packages/platform/src/context.ts:59-71`) needs no change.

`packages/selva/src/lib/permission-labels.ts:14-36` gains:

| Key               | Label                 | Description                                         |
| ----------------- | --------------------- | --------------------------------------------------- |
| `use_mcp`         | `MCP allowed`         | `Let MCP clients such as Claude act as this user.`  |
| `use_grasshopper` | `Grasshopper allowed` | `Upload definitions from Grasshopper as this user.` |

Granting either by hand goes through `PATCH /api/admin/users/[id]`
(`packages/selva/src/routes/api/admin/users/[id]/+server.ts:33-65`) unchanged. That takes
`instance_admin`: `assertCanGrantPlatformPermissions` refuses every change to platform permissions
from anyone else (`packages/server/src/access/guards.ts:182-200`), `manage_api_tokens` included.

### 1.4 `apiScope.source`

`RequestContext.apiScope` (`packages/platform/src/context.ts:41`) gains one optional field:

```ts
apiScope?: {
	tokenId: string;
	scopes: readonly ApiScope[];
	expiresAt: string;
	/** `'provider'`: a token the auth provider issued, not a Selva key. Absent for keys. */
	source?: 'provider';
};
```

`narrowApiTokenContext` (`packages/platform/src/apiTokens/scope.ts:61-74`) takes it through: its
token argument becomes `Pick<ApiToken, 'id' | 'orgId' | 'scopes' | 'expiresAt'> & { source?: 'provider' }`.

For a provider token, `tokenId` is the connection id of §3.6, not the token's own id. The rate
limit (`packages/server/src/api/rate-limit.ts:118-119`), idempotency keys
(`packages/server/src/api/idempotency.ts:69`) and the compute-client cache key on it, and a
Microsoft token's id changes every hour: keyed on that, each renewal would start a fresh bucket.

### 1.5 Event type

Added to the `DomainEvent` union next to `api_token.created`
(`packages/platform/src/events/interface.ts:76-82`). Ids and the kind only: a DCR client name is
free text from an unknown registrant.

```ts
| {
		type: 'oauth.client_authorized';
		userId: string;
		clientKind: BearerClientKind;
		/** False for a DCR or CIMD client, whose name nobody verified. */
		builtIn: boolean;
		actorId: string;
  }
```

Emitted once per completed broker consent (§5.3). The audit page lists event types exhaustively in
three places, and each gets the new one: `EVENT_TYPE_ALLOWLIST` and the `targetFor` switch
(`packages/selva/src/routes/admin/audit/+page.server.ts:28`, `:309`), and `TYPE_LABELS`
(`+page.svelte:15`), where it reads "Connected an MCP client" or "Connected Grasshopper".

---

## 2. Entra provider

### 2.1 Shape

`EntraAuthProvider` (entra-and-groups §5.1) gains `readonly bearer: IBearerAuth`, an
`EntraBearerAuth` built from the same config, links store, JWKS and `fetch` seam.

```ts
export class EntraBearerAuth implements IBearerAuth {
	readonly id = 'entra';
	constructor(deps: {
		tenantId: string;
		clientId: string;
		clientSecret: string;
		/** Resource prefix of the scopes. Default: `clientId`. */
		apiIdentifier: string;
		links: EntraLinkStore;
		jwks: JWTVerifyGetKey;
		fetch: typeof fetch;
		log?: ILogger;
		now?: () => number;
	});
}
```

The scopes Selva asks Microsoft for:

| Kind          | `scope` at authorize and token                     |
| ------------- | -------------------------------------------------- |
| `mcp`         | `offline_access <apiIdentifier>/Selva.Mcp`         |
| `grasshopper` | `offline_access <apiIdentifier>/Selva.Grasshopper` |

`apiIdentifier` defaults to the client id: Entra accepts the application id in place of the
Application ID URI as a scope's resource, and a v2 token's `aud` is the client id either way.
`ENTRA_API_IDENTIFIER` overrides it (for the test app registration that would be
`https://selva.example.com`), so an instance whose tenant refuses the id form needs no code
change. No `openid` or `profile`: the identity is in the access token.

A token request names one resource, so the token endpoint gets exactly the row above. The authorize
request adds `https://graph.microsoft.com/User.Read`, which an authorize request may: it can cover
several resources. The refresh token then covers Graph too, for the group read of §2.4.

What `scp` holds afterwards is not something to build on. Microsoft documents that a token carries
every scope the client has consent for on that resource, whichever was asked for. Both scopes are
consented for all users, in one grant, so by the documentation every token holds both. A test on
the test instance on 2026-12-02 showed otherwise: a token asked for with `Selva.Mcp` had

```
scp: Group.ReadBasic.All GroupMember.ReadBasic.All User.Read User.ReadBasic.All Selva.Mcp
```

That is the one Selva scope asked for, no `Selva.Grasshopper`, and the app's consented Graph scopes
beside it, in a token whose `aud` is Selva. The same refresh token redeemed for `Selva.Grasshopper`
as well, and that token carried `Selva.Grasshopper` and not `Selva.Mcp`. So `verify` accepts one Selva scope or both and ignores every other entry (§2.2), and the
client kind comes from the issued-token list (§3.6), which is right under either behaviour.

### 2.2 Verification, in order

`verify(token)` stops at the first failure. Every failure before step 9 is `invalid`, except step 6.

1. `claims(token)`: at most 8 KiB, three dot-separated base64url segments, does not start with
   `selva_`. No I/O.
2. Header: `alg` is `RS256`, `kid` is present, there is no `nonce` header (Microsoft puts one on
   tokens for Graph, which no third party can verify).
3. Signature against the tenant's keys (`https://login.microsoftonline.com/<tid>/discovery/v2.0/keys`),
   through the same `createRemoteJWKSet` instance the ID-token check uses (entra-and-groups §5.1),
   so the key set is fetched and cached once per process.
4. `ver` = `2.0`; `iss` = `https://login.microsoftonline.com/<tid>/v2.0`; `tid` = the configured tenant.
5. `aud` = client id; `azp` = client id; `azpacr` ≠ `0`. Only Selva's confidential client, with
   its secret, can have asked for the token: a public client gets `azpacr` 0.
6. `exp` and `nbf`, with 5 minutes of skew → `expired`.
7. `scp`, split on spaces, holds at least one of `Selva.Mcp`, `Selva.Grasshopper` → `kinds`. No
   `scp` (an app-only token) or neither → `invalid`. One and both are both fine, and other entries
   (Graph scopes) are ignored (§2.1).
8. `oid` and `uti` are non-empty strings.
9. `entra-links.json` maps `(tid, oid)` to a user id → else `unlinked`.

Value: `{ userId, kinds, tokenId: 'entra:' + uti, expiresAt: exp as ISO, roles: roles ?? [] }`.

Nothing is cached per token: steps 1-8 are local once the key set is warm, and step 9 reads the
in-memory `CachedJsonFile`.

### 2.3 Authorize URL

`authorizationUrl` returns
`https://login.microsoftonline.com/<tid>/oauth2/v2.0/authorize` with `client_id`,
`response_type=code`, `response_mode=query`, `redirect_uri`, `scope` (§2.1), `state`,
`code_challenge` and `code_challenge_method=S256`. No `prompt` and no `login_hint`: Entra answers
silently when the browser has a session and the scopes are admin-consented, and asks otherwise.

`redirectUri` must equal the provider's configured `<ORIGIN>/auth/oauth/callback`, the one
registered redirect; anything else throws, as for sign-in (entra-and-groups §5.1).

### 2.4 Redemption and refresh

Both post to `/<tid>/oauth2/v2.0/token` with `client_id`, `client_secret` and the kind's `scope`:

- `redeemCode`: `grant_type=authorization_code`, `code`, `code_verifier`, `redirect_uri`.
- `refresh`: `grant_type=refresh_token`, `refresh_token`.

Then:

1. Network error or 5xx → `unavailable`. One retry on 429 and 503, honouring `Retry-After` up to
   10 s, as the Graph client does (entra-and-groups §5.4).
2. `error` in the body → log `error` and `error_codes`, return `refused`.
3. No `refresh_token` in the answer → `refused`, logged as `no_refresh_token` (the app lost
   `offline_access`).
4. `verify(access_token)`; its failure is the result. `kinds` without the requested one → `invalid`:
   the app lost that scope.
5. `refresh` with `forDirectory` only: post once more with `grant_type=refresh_token`, the refresh
   token just received and `scope=https://graph.microsoft.com/User.Read`. Keep that Graph token in
   memory for one `directory.memberOf(userId)` call within 2 minutes, as the sign-in exchange does
   (entra-and-groups §5.3). A refresh token in this second answer is dropped: the request names no
   `offline_access`, so Microsoft may send none. A failure here is logged; `memberOf` then answers
   `token_required`.
6. Value: `{ accessToken, expiresIn, refreshToken, bearer }`, all from the first answer.

`redeemCode` never makes the second post. Its caller, the broker callback (§5.3), skips the group
read: the token endpoint redeems the code's refresh token seconds later and reads the groups then.

Neither touches `lastLoginAt` or a session: the caller decides (§5.3).

### 2.5 Default role mappings

The default `roleMappings` of `entra-config.json` (entra-and-groups §5.6, used when the file is
missing) becomes:

```json
[
	{ "appRole": "Selva.Admin", "platformPermissions": ["instance_admin"], "org": null },
	{ "appRole": "Selva.McpUser", "platformPermissions": ["use_mcp"], "org": null },
	{ "appRole": "Selva.GrasshopperUser", "platformPermissions": ["use_grasshopper"], "org": null }
]
```

A file an admin has already saved keeps its rows; `/admin/directory` shows the mapping, and the
admin adds the two rows there. Role-sourced options follow the reconcile's platform rules
(entra-and-groups §7.3): recorded with their source, removed when the role goes, a hand grant never
recorded and never removed. `pendingRemoval` concerns `instance_admin` only.

### 2.6 Registration

| File                                                  | Change                                                    |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `packages/providers/entra` `./config` settings export | `ENTRA_API_IDENTIFIER`, optional, not a secret            |
| `packages/selva/.env.example`                         | the variable, with the default and when to set it         |
| `docs/self-hosting/providers/entra.md`                | exposed API, app roles, `offline_access`, token version 2 |

The Azure side is already in place for the test app (2026-12-02): Application ID URI
`https://selva.example.com`, `api.requestedAccessTokenVersion: 2`, delegated scopes `Selva.Mcp` and
`Selva.Grasshopper` (admin, consented), app roles `Selva.McpUser` and `Selva.GrasshopperUser`,
`offline_access` requested and consented.

---

## 3. OAuth server (`@selvajs/server/oauth`)

### 3.1 Client kinds

```ts
export type ClientKind = BearerClientKind;

/** The built-in plugin client is Grasshopper; every DCR and CIMD client is MCP. */
export function clientKind(clientId: string): ClientKind {
	return clientId === GRASSHOPPER_CLIENT_ID ? 'grasshopper' : 'mcp';
}

/** What a brokered token may do, per kind. */
export const CLIENT_KIND_SCOPES: Record<ClientKind, readonly OAuthScope[]> = {
	mcp: ['read', 'solve', 'write'],
	grasshopper: GRASSHOPPER_CLIENT.scopes // read, upload, create_projects
};
```

`apiScopesFor(CLIENT_KIND_SCOPES[kind])` gives the API scopes of the plan's table. That table lives
here and nowhere else; the resolver (§4.1) and the token response both read it.

### 3.2 Options and grant

```ts
export interface KeyGrant {
	kind: 'key';
	tokenId: string;
	secret: string;
	scopes: OAuthScope[];
	expiresAt: string;
}

export interface BrokeredGrant {
	kind: 'broker';
	userId: string;
	/** The IdP's refresh token. Only ever inside a sealed code or envelope. */
	refreshToken: string;
}

export type Grant = KeyGrant | BrokeredGrant;

export type BrokerRedeemResult =
	| { ok: true; accessToken: string; expiresIn: number; refreshToken: string }
	| { ok: false; error: 'invalid_grant' | 'temporarily_unavailable'; description: string };

export interface OAuthBroker {
	/** Trades the IdP refresh token for a fresh pair, after every access check (§4.2). */
	redeem(input: {
		clientId: string;
		kind: ClientKind;
		userId: string;
		refreshToken: string;
	}): Promise<BrokerRedeemResult>;
}

export interface OAuthServerOptions {
	// ...existing members
	/** Present on a host whose auth provider brokers sign-in (`auth.bearer`). */
	broker?: OAuthBroker;
}
```

`Grant` is today's interface (`packages/server/src/oauth/index.ts:115-120`) with `kind: 'key'`
added; `approve` (`:375-384`) takes either. `onRedeemed` fires for key grants only.

`deny(request, description?)` (`:386-392`) gains an optional `error_description`, for the broker
callback's refusals (§5.3). It is a fixed sentence from Selva, never IdP text.

### 3.3 Sealed formats

Both use the existing `seal`/`open` (`:632-652`): AES-256-GCM, `iv(12) | tag(16) | ciphertext`,
base64url, the plaintext JSON.

**Authorization code**, key `HKDF(secret, 'selva-oauth-code:<origin>')` as today (`:239`):

```json
{
	"c": "dcr_eyJu…",
	"r": "https://claude.ai/api/mcp/auth_callback",
	"p": "<client's S256 code_challenge>",
	"x": 1764670060000,
	"g": { "kind": "broker", "userId": "0b6e…", "refreshToken": "<Microsoft refresh token>" }
}
```

A key grant's `g` is today's `Grant` plus `"kind": "key"`. The code carries the refresh token
only, never the access token, which keeps it near 2 KB; the token endpoint gets a fresh access
token through `broker.redeem` (§3.4). A code still lives `CODE_TTL_MS` (60 s) and is redeemed once.

**Refresh envelope**, the `refresh_token` a client holds, key
`HKDF(secret, 'selva-oauth-refresh:<origin>')`:

```json
{ "v": 1, "c": "dcr_eyJu…", "u": "0b6e…", "rt": "<Microsoft refresh token>", "i": 1764670060000 }
```

- `c`: the client id it was issued to. Redeemed by any other client id → `invalid_grant`.
- `u`: the user who consented. A refresh that comes back as someone else → `invalid_grant`.
- `i`: when the person consented. Every rotation carries it over unchanged, so a later lifetime cap
  has something to compare. No expiry of its own: Microsoft's refresh token lapses after 90 days,
  and every redeem runs the access checks.
- Rotated on every redeem: the answer carries a new envelope around Microsoft's new refresh token.
  This is not reuse protection. Microsoft "doesn't revoke old refresh tokens when used to fetch new
  access tokens", so an older envelope still redeems. What ends a copied envelope is a failed check
  in `admitUser` (§4.2) or a rotated `SELVA_HMAC_KEY`.
- `previousSecret` opens envelopes sealed before a key rotation, as it does codes (`:242`).

The envelope has no `selva_` prefix, so nothing mistakes it for a key.

### 3.4 Token endpoint

`exchange(form)` (`:398-444`) becomes `async` and returns `Promise<HttpResult>`. Its one caller,
`packages/selva/src/routes/oauth/token/+server.ts`, awaits it; the tests in
`packages/server/src/oauth/__tests__/oauth.test.ts` and
`packages/server/src/handlers/__tests__/oauth-write-flow.test.ts` do the same.

`grant_type=authorization_code`, after today's checks up to `markRedeemed` (`:404-428`):

- `g.kind === 'key'`: today's answer.
- `g.kind === 'broker'` and no `broker` option → `invalid_grant`.
- `g.kind === 'broker'`: `broker.redeem({ clientId: c, kind: clientKind(c), userId: g.userId, refreshToken: g.refreshToken })`, then the brokered answer below.

`markRedeemed` has run by then, so a `temporarily_unavailable` from `broker.redeem` costs the code:
the client starts the sign-in again. Marking after the redeem would let two requests race one code
to Microsoft.

`grant_type=refresh_token` (only with `broker`; else today's `unsupported_grant_type`):

1. `open` the envelope with the refresh key, then the previous one. Fails → `invalid_grant`.
2. `v` = 1 and `c` = the form's `client_id` → else `invalid_grant`.
3. `resolveClient(c)`, which `exchange` doesn't call today. It throws `invalid_client` for a DCR id
   whose signing key has rotated out, and for a URL client id it reads the cached metadata document
   or fetches it (`:284-326`). Any `OAuthError` here answers `invalid_grant`.
4. A `scope` parameter is ignored: a brokered token can't be narrowed.
5. `broker.redeem({ clientId: c, kind: clientKind(c), userId: u, refreshToken: rt })`.

The brokered answer:

| `redeem`                  | Status | Body                                                                                                 |
| ------------------------- | ------ | ---------------------------------------------------------------------------------------------------- |
| `ok`                      | 200    | `{ access_token, token_type: 'Bearer', expires_in, scope, refresh_token: <new envelope> }`           |
| `invalid_grant`           | 400    | `{ error: 'invalid_grant', error_description }`: the client drops its envelope and signs in again    |
| `temporarily_unavailable` | 503    | `{ error: 'temporarily_unavailable', error_description }`: the client keeps its envelope and retries |

`scope` is `CLIENT_KIND_SCOPES[kind].join(' ')`. `Cache-Control: no-store` stays (route, line 14).
The per-IP limit (`packages/selva/src/lib/server/oauth/server.ts:103`) covers refreshes too: 30 a
minute is far above one client's hourly refresh.

### 3.5 Discovery

With `broker`, `authorizationServerMetadata` (`:191-212`) answers two things differently:

- `grant_types_supported: ['authorization_code', 'refresh_token']`
- `selva_api_keys_supported: false`, an RFC 8414 extension field. Absent means keys work, which
  is what every older Selva says by saying nothing.

`scopes_supported` is unchanged and still lists `upload`, which the plugin checks
(`Plugin/Selva.GH/Features/SelvaUpload/Services/AuthServerMetadata.cs:64-68`). The protected
resource metadata is unchanged.

### 3.6 Issued-token list

Whether a token says which client kind it is for depends on behaviour Microsoft documents one way
and shows another (§2.1). But every token reaches its client through `broker.redeem`, which knows
the client. The broker notes it there, and the resolver (§4.1) reads
the note.

```ts
export interface IssuedToken {
	kind: ClientKind;
	clientId: string;
	userId: string;
	/** Stable across renewals: becomes `apiScope.tokenId` (§1.4). */
	connectionId: string;
	/** Epoch ms: the token's own expiry. */
	expiresAt: number;
}

export interface IssuedTokenList {
	remember(tokenId: string, token: IssuedToken): void;
	/** Null for an id never noted, or one whose token has expired. */
	lookup(tokenId: string): IssuedToken | null;
}

export function createIssuedTokenList(options?: {
	max?: number;
	now?: () => number;
}): IssuedTokenList;

/** A UUID made from SHA-256 over provider id, user id and client id. */
export function connectionIdFor(providerId: string, userId: string, clientId: string): string;
```

- In memory, one per process, built by the host next to `redeemedCodes`
  (`packages/selva/src/lib/server/oauth/server.ts:24-25`) and handed to both the broker and the
  hook. It holds ids, never a token.
- Keyed by `VerifiedBearer.tokenId`. Expired entries are dropped on every `remember`; at `max`
  (default 50,000) the oldest goes.
- `connectionId` is UUID-shaped on purpose. `actorOf` copies `apiScope.tokenId` onto every event
  (`packages/platform/src/events/interface.ts:188-196`), and the Supabase sink writes it to
  `audit_events.token_id`, a `uuid` column. It names no person on its own, and it is the same for
  every renewal of one user's connection to one client.
- After a restart the list is empty. The next request of every client is a 401 `invalid_token`
  (§4.1), which makes the client renew (§7.3 for the plugin), and the renewal notes the new token.
  Nobody signs in again.
- One process only. On several replicas a token is known to the one that issued it, and the others
  would answer 401 to every request. `entra` wraps `local`, which is single-process already; a
  shared store behind the same interface is the step if that changes.

---

## 4. Server cores

### 4.1 `resolveProviderBearer` (`@selvajs/server/http`)

In `packages/server/src/http/provider-bearer.ts`, beside `resolveApiToken`, with the same rule
(`api-token.ts:95-106`): once a provider token is sent, the outcome is final and never falls back
to the cookie.

```ts
export type ProviderBearerResolution =
	| { kind: 'none' }
	| { kind: 'ok'; user: AuthUser; ctx: RequestContext; bearer: VerifiedBearer; issued: IssuedToken }
	| {
			kind: 'rejected';
			status: 401 | 403;
			code: ApiErrorCode;
			message: string;
			/** For the `WWW-Authenticate` challenge. */
			challenge?: 'invalid_token' | 'insufficient_scope';
	  };

export interface ResolveProviderBearerDeps {
	bearer: IBearerAuth;
	/** The process's issued-token list (§3.6). */
	issued: IssuedTokenList;
	auth: Pick<IAuthProvider, 'getUser'>;
	data: Pick<IDataProvider, 'orgs' | 'permissions'>;
	log?: ILogger;
}

export function resolveProviderBearer(
	request: Request,
	deps: ResolveProviderBearerDeps,
	/** The kinds this path accepts. Empty: the path takes no provider token. */
	opts: { kinds: readonly BearerClientKind[] }
): Promise<ProviderBearerResolution>;
```

In this order:

1. `bearerOf(request)` (`api-token.ts:336`), and `bearer.claims(raw)` → else `none`.
2. `kinds` empty → 403 `FORBIDDEN`, "Microsoft Entra tokens only work under /api/v1/ and on /mcp."
   Same place in the order as the key path's prefix check (`api-token.ts:128-135`): before any
   verification.
3. `bearer.verify(raw)`. Any failure → 401 `UNAUTHORIZED`, `challenge: 'invalid_token'`, one message
   for every reason ("This access token is invalid or expired."). The reason goes to the log.
4. `issued.lookup(tokenId)`: null, or an entry for another `userId`, or `bearer.kinds` without the
   entry's kind → 401 as step 3, logged as `unknown_token`. A client answers that by renewing,
   which is all a restart costs (§3.6). `kind` and `connectionId` are the entry's from here on.
5. `kind` not in `opts.kinds` → 403 `FORBIDDEN`, `challenge: 'insufficient_scope'`.
6. `auth.getUser(userId)`: missing or `disabled` → 401 as step 3, logged as `user_disabled` or
   `user_missing`.
7. `permissions.getFor` and `orgs.findUserMembership`, both as `SYSTEM_CONTEXT`, then
   `buildRequestContext({ user, platformPermissions, membership })` without `pinOrg`: the acting org
   a browser session would get (`packages/selva/src/hooks.server.ts:158-187`). Which org that is
   for a user in several is the adapter's choice
   (`packages/platform/src/organizations/interface.ts:46-55`).
8. `hasPermission(live, CLIENT_OPTION_PERMISSION[kind])` → else 403 `BEARER_NOT_ALLOWED`, "MCP isn't
   allowed for your account. Ask an admin." (or "Grasshopper uploads aren't allowed …").
9. No `actingOrgId` → 403 `FORBIDDEN`, "Your account isn't in an organization yet."
10. `narrowApiTokenContext(live, { id: connectionId, orgId: live.actingOrgId, scopes: apiScopesFor(CLIENT_KIND_SCOPES[kind]), expiresAt, source: 'provider' })`.
    Platform permissions are dropped, so a token never reaches `/admin`.

`BEARER_NOT_ALLOWED` joins `ApiErrorCode` (`packages/server/src/api/errors.ts:12`). It is distinct
from `FORBIDDEN` so the plugin can say "ask an admin" rather than "sign in again".

No sign-in age check (`resolveSignInMaxAgeMs`): it retires keys, which never pass the IdP. A
provider token is at most an hour old, and Microsoft refused it at refresh if the person is gone.
No `holderVerdicts`, no resolution cache: the session path reads the same rows per request.

### 4.2 Broker core (`packages/server/src/oauth/broker.ts`)

```ts
export interface BrokerDeps {
	bearer: IBearerAuth;
	/** The process's issued-token list (§3.6). */
	issued: IssuedTokenList;
	auth: Pick<IAuthProvider, 'getUser' | 'touchLastLogin'>;
	permissions: IPlatformPermissionStore;
	provisioning?: IProvisioning;
	/** With `linkedGroupIds` and `syncDirectoryGroups`: the group read of step 3. */
	directory?: IDirectory;
	linkedGroupIds: () => Promise<string[]>;
	/** `syncDirectoryGroups` bound to its deps (entra-and-groups §6.5). */
	syncDirectoryGroups: (userId: string, groups: DirectoryResult<string[]>) => Promise<void>;
	/** `reconcileProvisionedAccess` bound to its deps (entra-and-groups §6.2). */
	reconcile: (userId: string) => Promise<unknown>;
	log: ILogger;
}

export type AdmitOutcome =
	| { ok: true }
	| {
			ok: false;
			reason: 'user_missing' | 'user_disabled' | 'not_in_directory' | 'not_allowed';
	  };

/** Roles in, reconcile if they changed, the group read, then the user checks a request runs. */
export function admitUser(
	deps: BrokerDeps,
	bearer: VerifiedBearer,
	kind: ClientKind,
	opts: { readGroups: boolean }
): Promise<AdmitOutcome>;

/**
 * The one place that decides whether a renewal reads the user's groups: their link is
 * `managed` and `linkedGroupIds()` is not empty.
 */
export function groupReadDue(deps: BrokerDeps, userId: string): Promise<boolean>;

export function createOAuthBroker(deps: BrokerDeps): OAuthBroker;
```

`admitUser`, in order:

1. `provisioning?.recordRoles(userId, roles)`; on `true`, `reconcile(userId)`. A failed reconcile is
   logged and does not stop the admit: the stored permissions still decide below.
2. `auth.getUser`: missing → `user_missing`; `disabled` → `user_disabled`.
3. The group read, when `opts.readGroups`: `directory.memberOf(userId, linkedGroupIds())`, with
   the token step 5 of §2.4 left.
   - `ok` and empty → `not_in_directory`. The person got in through a linked group and is in none
     any more. Nobody is disabled here: that stays with the refresh, which has an admin as actor.
   - `ok` and not empty → `syncDirectoryGroups(userId, groups)`, the step a browser sign-in runs,
     so someone who only uses Claude or Grasshopper still has current Selva groups.
   - a failure → logged, and the admit carries on. A Graph outage ends nobody's connection.

   A user who was never `managed` (directly assigned, never seen in a linked group) is not read,
   as the refresh doesn't disable them either.

4. `permissions.getFor(SYSTEM_CONTEXT, userId)` holds `instance_admin` or
   `CLIENT_OPTION_PERMISSION[kind]` → else `not_allowed`.

`createOAuthBroker(...).redeem`:

1. `due = groupReadDue(deps, userId)`, then
   `bearer.refresh(refreshToken, kind, { forDirectory: due })`. `refused`, `invalid`, `unlinked`,
   `expired` → `invalid_grant`, "Sign in again."; `unavailable` → `temporarily_unavailable`.
2. `value.bearer.userId` ≠ `userId` → `invalid_grant`, logged as `user_mismatch`.
3. `admitUser(deps, value.bearer, kind, { readGroups: due })` → refusal → `invalid_grant`, the
   reason logged.
4. `issued.remember(value.bearer.tokenId, { kind, clientId, userId, connectionId: connectionIdFor(bearer.id, userId, clientId), expiresAt })`.
5. `ok` with Microsoft's access token, `expiresIn`, and the new refresh token.

No `touchLastLogin` here: a refresh is not a sign-in. The broker callback touches it (§5.3).

### 4.3 Consent (`@selvajs/server/handlers`)

In `oauthConsent.ts`, next to `consentOffer` (`:90-104`), which keeps serving the key path:

```ts
export type BrokerConsentOffer =
	| { ok: true; kind: ClientKind; org: ConsentOrg; scopes: readonly OAuthScope[] }
	| { ok: false; reason: 'no_org' | 'not_linked' | 'not_allowed' };

export function brokerConsentOffer(
	req: ApiRequest,
	client: OAuthClient
): Promise<BrokerConsentOffer>;
```

`actingOrg(req)` (`:46-58`, which already refuses an `apiScope` caller) → `no_org` when null. Then
`auth.directory?.getLink(userId)` → `not_linked` when null: an account that only has a password,
like the password admin, has no Entra identity for Microsoft to issue a token to, and would
otherwise fail after the round trip with no explanation. Then
`hasPermission(acting.ctx, CLIENT_OPTION_PERMISSION[clientKind(client.clientId)])` → `not_allowed`.
One level only: `CLIENT_KIND_SCOPES[kind]`, what the person may do. The client's requested scopes
are not narrowed: the token Microsoft issues can't carry a narrower grant.

### 4.4 API keys off

- `refuseAllApiTokens: ApiTokenHolderPolicy = () => false`, exported from `@selvajs/server/tokens`.
- `revokeOwnApiToken` (`packages/server/src/handlers/apiTokens.ts:314-326`): `ctx.apiScope.source === 'provider'`
  → 400 `VALIDATION_FAILED`, "This token comes from Microsoft Entra ID and can't be revoked here.
  Sign out in the app." Before the store call, which would look up `entra:…` as a key id.
- `getMe` (`packages/server/src/handlers/me.ts:26-30`) adds `source: 'provider'` to `apiToken` when
  set. Additive; the `apiToken` text in `packages/selva/src/lib/server/api/v1/registry.ts:56`
  documents it.

---

## 5. The broker flow

### 5.1 Host wiring

`#lib/server/oauth/server.ts` builds the server (`:60-80`) with, when `providers.auth.bearer` exists:

```ts
registeredClientScopes: ['read', 'solve', 'write'],
broker: createOAuthBroker({
	bearer: providers.auth.bearer,
	issued: issuedTokens,
	auth: providers.auth,
	permissions: providers.data.permissions,
	provisioning: providers.auth.provisioning,
	directory: providers.auth.directory,
	linkedGroupIds: linkedGroupIdsFor(providers),
	syncDirectoryGroups: syncDirectoryGroupsFor(providers),
	reconcile: reconcileFor(providers),
	log: getLogger()
})
```

`issuedTokens` is one `createIssuedTokenList()` per process, a module-level value beside
`redeemedCodes` (`:24-25`). The hook hands the same one to `resolveProviderBearer` (§6.1).

The cache key (`:64`) gains whether a broker is wired, so a provider switch in tests rebuilds it.
Other providers get neither, and keep the narrower default (`index.ts:47-51`).

`buildDeps` (`packages/selva/src/lib/server/api/sveltekit.ts:91-98`) sets
`tokens.mayHoldApiTokens: providers.auth.bearer ? refuseAllApiTokens : undefined`; the hook passes
the same value to `resolveApiToken` (§6). That one policy hides Team → API tokens
(`routes/+layout.server.ts:40`), refuses minting (`handlers/apiTokens.ts:242`) and refuses existing
keys with 403 `API_TOKEN_HOLDER_REFUSED` (`http/api-token.ts:189-200`). The policy revokes nothing.

One older rule does revoke, under any provider: with `SIGN_IN_MAX_AGE_DAYS` set, `resolveApiToken`
revokes a key whose owner's last sign-in is older than that, before it reaches the holder check
(`http/api-token.ts:167-178`). And the 403 is the answer only for a key that is otherwise good: an
unknown key, a disabled owner or a lost membership answer 401 first.

### 5.2 `/oauth/authorize`

`packages/selva/src/routes/oauth/authorize/+page.server.ts`. Unchanged up to `requireRecentSignIn`
(`:53`). Under a broker:

**load**: `brokerConsentOffer(api, request.client)` instead of `consentOffer` (`:55`).

| Offer         | Page                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `no_org`      | today's problem text (`:59`)                                                                                                    |
| `not_linked`  | "This account signs in with a password. Connecting an app needs a Microsoft sign-in."                                           |
| `not_allowed` | "Your account isn't allowed to connect MCP clients. Ask an admin for “MCP allowed”." (or Grasshopper)                           |
| `ok`          | one level: `write_and_solve` for MCP, `upload` for Grasshopper; no `days`; the page says access renews while the option is held |

**approve**, replacing the mint (`:94-116`):

1. `requireRecentSignIn`, `parse`, `brokerConsentOffer` again; refusal → `fail(403, …)`.
2. Mint `state` and `codeVerifier` (32 random bytes each, base64url) and the S256 challenge.
3. Set `oauth_state_broker` (attributes and HMAC as entra-and-groups §8.1; `state` starts with
   `broker.`) to:

   ```json
   { "p": "broker", "s": "<state>", "v": "<verifier>", "u": "<userId>", "q": "<authorize query>" }
   ```

   `q` is `authorizeQuery(url)` (`:27-31`), so the callback re-parses and re-validates the client
   request instead of trusting stored fields. A cookie over 3,800 bytes (a DCR id carrying many
   long redirect URIs) → `fail(400, 'This app's registration is too large to connect.')`.

4. 303 to `bearer.authorizationUrl({ kind, state, codeChallenge, redirectUri: publicUrl(url).origin + '/auth/oauth/callback' })`.

**deny** is unchanged.

### 5.3 `/auth/oauth/callback`, `p = broker`

Same route as sign-in (entra-and-groups §8.1); the prefix of `state` picks the cookie, and with it
the branch. The cookie is cleared on every outcome. The route reads `admin_session` itself: the
hook attaches no session under `/auth/`.

| Condition                                                        | Response                                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| cookie missing, bad HMAC, `state` mismatch                       | 400 "Sign-in session expired. Please try again."                                                              |
| no session from `admin_session`, or its user ≠ `u`               | 403 "Sign in again, then connect the app again."                                                              |
| `q` fails `parseAuthorizeRequest`                                | 400 with the `OAuthError` message, never a redirect (the target is untrusted)                                 |
| `error` present                                                  | log `error`; 303 `deny(request)`                                                                              |
| `redeemCode` fails                                               | log the reason; 303 `deny(request)`                                                                           |
| `value.bearer.userId` ≠ `u`                                      | log `user_mismatch`; 303 `deny(request, 'The Microsoft account you used is not the one signed in to Selva.')` |
| `value.bearer.kinds` lacks `clientKind(request.client.clientId)` | log `kind_mismatch`; 303 `deny(request)`                                                                      |
| `admitUser(…, { readGroups: false })` refuses                    | log the reason; 303 `deny(request, 'Your account may not connect this app.')`                                 |
| ok                                                               | below                                                                                                         |

On ok:

1. `auth.touchLastLogin?.(u)`: an interactive round trip at Microsoft.
2. Emit `oauth.client_authorized { userId: u, clientKind, builtIn: request.client.builtIn, actorId: u }`.
3. 303 `approve(request, { kind: 'broker', userId: u, refreshToken: value.refreshToken })`.
   Microsoft's first access token is dropped; the token endpoint fetches a fresh one.

`deny` sends the client `error=access_denied`, so Claude and the plugin stop waiting instead of
timing out. The plugin reads `error` only and shows `access_denied` as a cancelled sign-in
(`Plugin/Selva.GH/Features/SelvaUpload/Services/OAuthCallback.cs:106-111`); it gains the
description as the reason (§7.4). `error_description` from Microsoft is never logged or passed on: it can carry the UPN.

### 5.4 Sequence

```
client          Selva                                  Microsoft
  │ GET /oauth/authorize ──▶ session? (else Entra sign-in, entra-and-groups §8.2)
  │                          consent page: option held?
  │ POST ?/approve ────────▶ oauth_state_broker
  │                     ◀── 303 authorize?scope=offline_access …/Selva.Mcp ──▶ silent
  │ GET /auth/oauth/callback?code ◀────────────────────────────────────────── 302
  │                          redeemCode ──────────────────────────────────▶ token
  │                          verify, u matches, admitUser, touchLastLogin
  │ ◀── 303 redirect_uri?code=<sealed {g: broker, rt}>
  │ POST /oauth/token ─────▶ open code, PKCE, once
  │                          broker.redeem: refresh ──────────────────────▶ token
  │                          verify, u matches, admitUser (groups), note token id
  │ ◀── 200 access_token (Microsoft's), refresh_token (envelope)
  │ POST /mcp, /api/v1 ────▶ resolveProviderBearer
  │ POST /oauth/token (refresh_token) ─▶ broker.redeem … ◀── new pair
```

---

## 6. Hook and `/mcp`

### 6.1 Hook order

`packages/selva/src/hooks.server.ts` `gate`:

1. Locals, request id, logger, one-time wiring (`:324-361`). Unchanged.
2. Cross-site form check (`:367-381`). **Changed.** The exemption is for a `selva_` bearer only
   (`packages/server/src/http/csrf.ts:40`), and without it a provider token fails here. The plugin
   uploads multipart with no `Origin` (`SelvaUploadService.cs:398-402`, `SelvaApiClient.cs:212-217`).
   MCP's in-process form bodies (`packages/mcp/src/client.ts:167-169`) get `event.url.origin`, which
   differs from `ORIGIN` behind a proxy that rewrites the host. `CsrfOptions` gains
   `isCredentialBearer?: (bearer: string) => boolean`, tested beside the prefix, and the hook passes
   `providers.auth.bearer?.claims`. That is safe for the reason it is safe for a key: a cross-site
   form can't set the header, and step 4 never falls back to the cookie.
3. Static assets and health probes (`:384-393`). Unchanged.
4. **New, only when `providers.auth.bearer` exists:** `resolveProviderBearer` with
   `kinds` = `['mcp']` on `MCP_PATH`, `['mcp', 'grasshopper']` under `/api/v1/`, `[]` elsewhere.
   - `none`: carry on.
   - `rejected` on `MCP_PATH`: `keyRequired(challenge, 'invalid_token')` for a 401 and
     `insufficientScope(['read','solve','write'], challenge)` for an `insufficient_scope` 403, with
     `challengeFor(origin)` (`#lib/server/mcp/server.ts:41`, exported for this), so an MCP client finds the
     authorization server again. `BEARER_NOT_ALLOWED` stays a plain JSON 403: signing in again
     won't help.
   - `rejected` elsewhere: today's JSON rejection (`:411-420`), `WWW-Authenticate: Bearer
error="invalid_token"` on 401.
   - `ok` on `MCP_PATH`: resolve. MCP passes the token on to `/api/v1`, where this step runs again.
   - `ok` elsewhere: as a key today (`:421-431`), with `tokenId` in the log child.
5. Key path (`:398-431`), with `mayHoldApiTokens` added to the deps (§5.1).
6. Everything after (`:433-568`) unchanged.

Step 4 before step 5 is safe in both directions: `claims` never accepts a `selva_` value, and a
provider token reaches the key path as `none` (`api-token.ts:126`).

### 6.2 `@selvajs/mcp`

`refuseEarly` (`packages/mcp/src/server.ts:485-496`) and `McpServerOptions` (`:48-90`) gain:

```ts
/** Which bearers count as credentials. Default: a `selva_` key. */
acceptsBearer?: (bearer: string) => boolean;
```

`handle` (`:447-449`) passes the option through to its own `refuseEarly` call. `keyRequired`
(`:522`) and `insufficientScope` (`:543`) are exported for the hook, from `packages/mcp/src/index.ts`
too, which exports only `createMcpServer` and `refuseEarly` today. The 401 message becomes
"Sign in to Selva, or send a Selva API key as `Authorization: Bearer selva_…`." on every host.

`handleMcp` (`packages/selva/src/lib/server/mcp/server.ts:93`) and `serverFor` pass
`acceptsBearer: (b) => providers.auth.bearer?.claims(b) ?? b.startsWith('selva_')`. Under Entra a
`selva_` key at `/mcp` gets the 401 challenge, and the client signs in through the broker.

`visibleTools` caches tool lists by a digest of the bearer for 60 s (`:397-415`). A Microsoft token
changes hourly, so the cache works as it does for keys. `grantedActions` reads `getMe`, which
reports the kind's scopes; no change.

---

## 7. Plugin (`Plugin/Selva.GH/Features/SelvaUpload`)

No Grasshopper component changes, so no OBSOLETE step.

### 7.1 Discovery

`AuthServerMetadata` (`Services/AuthServerMetadata.cs:70`) gains two properties:

- `ApiKeysSupported`: `selva_api_keys_supported`, `true` when absent or not a boolean.
- `SupportsRefresh`: `grant_types_supported` contains `refresh_token`.

### 7.2 Token set

`SelvaApiClient.RedeemCodeAsync` (`Services/SelvaApiClient.cs:160-191`) returns

```csharp
public sealed record SelvaTokenSet(string AccessToken, string? RefreshToken, DateTimeOffset? ExpiresAt);
```

and accepts the answer when `token_type` is `Bearer` and either the access token is a Selva key
(`ApiKeyFormat.IsWellFormed`) or a `refresh_token` came with it. Then the access token must be at
most 16 KiB with no whitespace. Otherwise today's "Selva's token endpoint didn't return a Selva
key." `ExpiresAt` is now plus `expires_in`.

New, on the same client and with the same origin check as `RedeemCodeAsync`:

```csharp
public Task<SelvaTokenSet> RefreshAsync(string tokenEndpoint, string refreshToken, CancellationToken ct);
```

It posts `grant_type=refresh_token`, `client_id=selva-grasshopper`, `refresh_token`. A 400 whose
`error` is `invalid_grant` throws `SelvaApiException` with a new `GrantRevoked = true`; a 503 or a
network failure throws without it.

### 7.3 Token source

`SelvaApiClient` takes a token source instead of a fixed string (`:57-63`):

```csharp
public interface ISelvaTokenSource
{
    Task<string?> GetAsync(CancellationToken ct);
    /// <summary>A fresh token after Selva refused <paramref name="rejected" />; null when none can be had.</summary>
    Task<string?> RenewAsync(string rejected, CancellationToken ct);
}
```

A key is a `StaticTokenSource`, whose `RenewAsync` returns null. In `SendJsonAsync` (`:203-263`), a
401 with `invalid_token` and a non-null `RenewAsync` sends the request once more with the new
token. `build()` is already a factory, so multipart content is rebuilt. The public constructor
keeps a `string? token` overload for the anonymous and key paths.

### 7.4 `SelvaAccountManager`

| Member                             | Change                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SignInAsync` (`:211`)             | Hands the `SelvaTokenSet` to `CompleteAsync`; stores `ApiKeys = metadata.ApiKeysSupported` on the record.                                                                                                                                                                                                                              |
| `CompleteAsync` (`:499-551`)       | With a refresh token: the OS store gets the envelope, memory gets the access token and its expiry; the record gets `Auth = "refresh"`, `SignInId = Guid.NewGuid()`, `ExpiresAt = null`. A key is stored as today.                                                                                                                      |
| `Session` (`:120-149`)             | A refresh account is signed in while its envelope is stored; `IsExpired` (`:632`) applies to keys only. `SelvaSession` gains `Tokens: ISelvaTokenSource` and `SignInId` (the record's `SignInId`, else `TokenId`).                                                                                                                     |
| token source for a refresh account | `GetAsync`: the memory token if it has 60 s left, else refresh. Refreshes run one at a time per origin. Success: save the new envelope (OS store, else memory), keep the access token in memory. `GrantRevoked`: `Forget(origin, "Your sign-in to … ended. Sign in again.")`, return null. Any other failure: throw, keep the account. |
| `VerifyAsync` (`:364-415`)         | Goes through the token source; the `tokenId` backfill (`:397-407`) skips refresh accounts.                                                                                                                                                                                                                                             |
| `SignOutAsync` (`:421-451`)        | A refresh account sends nothing: `Forget(origin, null)`. Microsoft's refresh token can't be revoked from here, and the sealed envelope dies with the store entry.                                                                                                                                                                      |
| `UseApiKeyAsync` (`:323-357`)      | Record says `ApiKeys == false` → message "This Selva signs in with Microsoft. Use Sign in." and nothing is sent.                                                                                                                                                                                                                       |
| `Snapshot` (`:85-118`)             | `ApiKeys` from the record (true when unknown).                                                                                                                                                                                                                                                                                         |

Two more places send or read what a refresh account must not. `RevokeQuietlyAsync` (`:586-598`)
sends `DELETE /api/v1/me/token` when `CompleteAsync` fails after a sign-in; for a refresh account it
sends nothing, like `SignOutAsync`. `OAuthCallback` (`Services/OAuthCallback.cs:106-111`) keeps
treating `access_denied` as a cancelled sign-in, but shows `error_description` as the reason when
the redirect carries one (§5.3).

`SelvaAccountRecord` (`Services/SelvaAccountsFile.cs:11-29`) gains `auth`, `signInId` and
`apiKeys`; none is secret. `SelvaUploadCoordinator` (`Features/UIBuilder/Services/SelvaUploadCoordinator.cs:449-458`)
builds the client from `session.Tokens` and the service with `session.SignInId`. The wire field
stays `tokenId` (`packages/schemas/wire-schema.json:332`, `:441`): under Entra it carries the sign-in
id, which stays the same across refreshes, so `SelvaUploadService.Validate` (`:218`) and the
created-projects key (`:253`) keep working while a dialog is open.

### 7.5 Windows credential size

`CredWriteW` takes at most 2,560 bytes of blob (`CRED_MAX_CREDENTIAL_BLOB_SIZE`), and an envelope
around a Microsoft refresh token can be larger. `WindowsCredentialStore` (`Services/WindowsCredentialStore.cs:24`)
splits a secret over that size:

- up to 2,560 bytes: one entry, as today;
- larger: pieces of 2,560 bytes in `<target>#1` … `<target>#n` (n ≤ 16), written first, then the
  head entry `<target>` holding `selva-chunks:<n>`. The colon can't occur in a key or an envelope;
- `Load` reassembles; a missing piece reads as nothing stored;
- `Delete` and a smaller save remove the pieces as well.

The macOS keychain has no such limit and stays as it is. `MemoryCredentialStore` is unchanged.

### 7.6 Plugin UI

`SelvaAccount` in `packages/schemas/wire-schema.json:260` gains `apiKeys: boolean` (optional, so an
older plugin's message still validates), then `pnpm generate`.
`SelvaAccountSection.svelte` hides the "Use an API key" button (`:157-164`) when
`apiKeys === false`. The key itself is typed into a Rhino dialog
(`Features/UIBuilder/Services/SelvaUploadCoordinator.cs:181-196`), which then never opens.
`messageSchemas.ts` (a hand-written zod object, `:213-227`) and `dev/mock-grasshopper.ts` gain the
field by hand. Without an expiry, the section shows no "Signed in until" line, which is already
conditional (`:59-63`).

---

## 8. Behind Application Proxy

Nothing in Selva depends on Application Proxy. What its publication needs is operator work and goes
into `docs/self-hosting/providers/entra.md`: `/mcp`, `/oauth/` and `/.well-known/` published as
passthrough path apps, the rest pre-authenticated, and the questions the plan leaves to a test on
the test instance. A 302 from pre-authentication in front of `/api/v1` reaches the plugin as
"Selva answered with a redirect" (`SelvaApiClient.cs:240-247`), which names the problem.

Two limits from Microsoft's documentation go on the same page. Application Proxy ends a request
after 85 seconds, 180 with the long setting, so an MCP call that waits on a slow solve has to
finish inside that. And Microsoft warns that altering the API permissions Application Proxy set on
the app registration breaks pre-authentication: the exposed scopes and the Graph permissions are
added beside them, and nothing it set is edited or removed.

---

## 9. Logging and personal data

- Logged: `userId`, `clientKind`, `tokenId` (`entra:<uti>`), the failure reasons named in this
  spec, Entra's `error` and `error_codes`. Never: an access token, a refresh token, an envelope, a
  code, claims other than `tid`/`oid`, `error_description`, UPNs, client names.
- In memory: the issued-token list (§3.6), with token ids, client ids and user ids for about an
  hour, gone at a restart.
- On disk: nothing new. The refresh envelope sits with the client; the code lives 60 s in a URL and
  is sealed. `oauth.client_authorized` goes to the audit log with ids only, like the events already
  there, so the data-privacy inventory gains no new store. Its line on the audit log names the event.
- The role sync writes `roles` and `rolesAt` on the existing link (entra-and-groups §5.5), no more
  often than the roles change.

---

## 10. Tests

Same layout as entra-and-groups §10: conformance suites in `packages/platform/src/testing/suites/`,
server cores with the harness in `packages/server/src/testing/`, route tests in the existing
`__tests__` folders, plugin tests in `Plugin/Selva.Tests`.

### 10.1 `runBearerAuthConformance` (new, `bearerAuthSuite.ts`)

Against a fake IdP (the provider's `fetch` seam and a local key set):

- `claims` refuses a `selva_` key, a two-segment string and anything over 8 KiB; accepts a JWT shape.
- `verify` refuses, as `invalid`: `alg` HS256 and `none`; a `nonce` header; a bad signature;
  another tenant's `iss` or `tid`; `ver` 1.0; another `aud`; another `azp`; `azpacr` 0; no `scp`;
  a Graph-only scope.
- `verify` of a token with one Selva scope returns that kind; with both, both `kinds`. Graph scopes
  beside them change nothing.
- `verify` returns `expired` past `exp` plus skew, and accepts within the skew.
- `verify` returns `unlinked` for an unknown `oid`; `roles` missing → `[]`.
- `tokenId` is the provider id, a colon and `uti`.
- `authorizationUrl` carries `offline_access`, the kind's scope and Graph `User.Read`, PKCE S256,
  `state` and the exact redirect URI;
  a foreign redirect URI throws.
- `redeemCode` and `refresh`: IdP `invalid_grant` → `refused`; 503 twice → `unavailable`; no
  `refresh_token` in the answer → `refused`; a token without the requested kind's scope →
  `invalid`.
- `refresh` with `forDirectory`: a second redemption for Graph, one `memberOf` call afterwards, and
  the first answer's refresh token returned, whether the second answer carries one or not. Without
  it, and in `redeemCode`: no second redemption. A failed second redemption keeps the first answer.

Run by `entra`.

### 10.2 `runProvisioningConformance` (extended)

- `recordRoles` returns `true` on a change and `false` on the same set in another order.
- with the default mapping, `Selva.McpUser` yields `use_mcp` and `Selva.GrasshopperUser` yields
  `use_grasshopper`, both from `idp_role:entra:<role>`.

### 10.3 `@selvajs/server/oauth`

- Brokered code: redeemed once; the answer carries Microsoft's access token and an envelope, never
  the code's refresh token; `scope` is the kind's.
- Brokered code with no `broker` option → `invalid_grant`.
- Brokered code whose redeem answers `temporarily_unavailable`: 503, and the code is spent.
- Issued-token list: `lookup` returns what `remember` noted until the token's expiry, then null; at
  `max` the oldest entry goes; `connectionIdFor` is a UUID, equal for equal inputs.
- Refresh: an envelope from another client id → `invalid_grant`; one sealed for another origin →
  `invalid_grant`; one sealed with `previousSecret` opens; a tampered byte → `invalid_grant`.
- Refresh rotates: the new envelope differs and holds the new refresh token.
- `redeem` answering `temporarily_unavailable` → 503; `invalid_grant` → 400.
- Discovery with a broker: `refresh_token` in `grant_types_supported`,
  `selva_api_keys_supported: false`, `upload` still in `scopes_supported`; without: neither field
  changes from today.
- `deny` with a description puts `error_description` on the redirect.
- Key grants behave as today: the existing suite passes with `await` added.

### 10.4 Broker core

- `admitUser`: changed roles → one reconcile; same roles → none; disabled → `user_disabled`;
  option missing → `not_allowed`; `instance_admin` without the option → admitted.
- A role withdrawn in Entra: the next `redeem` records it, the reconcile removes the role-sourced
  `use_mcp`, and the redeem answers `invalid_grant`.
- A hand-granted option survives a refresh whose token carries no role.
- `redeem` whose refreshed token names another user → `invalid_grant`.
- `redeem` never calls `touchLastLogin`.
- `redeem` notes the token: `issued.lookup` returns the kind, the client and a `connectionId` that
  is the same after a second redeem.
- A `managed` user in no linked group → `invalid_grant`, and nobody is disabled; in one → admitted
  and `syncDirectoryGroups` called; a failed group read admits; an unmanaged user is not read.
- `groupReadDue`: false for an unmanaged link and with no linked group; `redeem` passes the same
  answer to `refresh` and `admitUser`.
- `admitUser` with `readGroups: false` never calls `memberOf`.

### 10.5 `resolveProviderBearer`

- A `selva_` key and a missing header → `none`.
- `kinds: []` → 403 before `verify` is called.
- A token the list has as `mcp`, on a path with `kinds: ['grasshopper']` → 403
  `insufficient_scope`, also when its `scp` holds both scopes.
- A token the list has as `grasshopper` whose `scp` holds only `Selva.Mcp` → 401.
- A verified token the list doesn't know (a restart) → 401 `invalid_token`; one noted for another
  user → 401.
- Disabled user → 401; option missing → 403 `BEARER_NOT_ALLOWED`; option withdrawn between two
  requests → the second is refused.
- No membership → 403; ok → `actingOrgId` = first membership, `platformPermissions` empty,
  `apiScope.source` `'provider'`, `apiScope.tokenId` the connection id, scopes from
  `CLIENT_KIND_SCOPES`.
- A rejected token with a valid session cookie on the request is still rejected (the hook test
  below asserts the cookie is never read).

### 10.6 Consent and handlers

- `brokerConsentOffer`: `no_org`, `not_linked` for a password-only account, `not_allowed`, and one
  level with the kind's scopes; never mints.
- `revokeOwnApiToken` with a provider context → 400, store untouched.
- `getMe` reports `source: 'provider'`.
- `mayHoldApiTokens` with `refuseAllApiTokens`: minting refused, the token page hidden, an
  existing key refused with 403 and not revoked.

### 10.7 Routes and hook

- `/oauth/authorize` under a broker: no option → problem text; approve sets `oauth_state_broker` with
  `p: broker` and redirects to Microsoft; a 4 KB DCR id → 400; no API key is minted.
- `/auth/oauth/callback`, `p: broker`: each row of §5.3, including another Microsoft account →
  `access_denied` with the description, and a session for another user → 403. The ok row emits
  `oauth.client_authorized` once and touches `lastLoginAt`.
- `/oauth/token`: `refresh_token` grant end to end with a fake broker.
- Cross-site check: a multipart POST with a provider token and no `Origin` reaches step 4; the same
  request with any other non-key bearer is still refused.
- After the issued-token list is cleared, a request with a valid token → 401 `invalid_token`; after
  a renewal the new token passes.
- Hook: provider token on `/api/v1` → `locals.ctx` narrowed; on `/library` → 403; on `/mcp` with a
  Grasshopper token → 403 with `insufficient_scope` and `resource_metadata`; an invalid token on
  `/mcp` → 401 with `resource_metadata`; a `selva_` key under Entra → 403 `API_TOKEN_HOLDER_REFUSED`;
  without `auth.bearer` the hook behaves as today (existing tests unchanged).
- `/mcp` `refuseEarly` with `acceptsBearer`: accepts a provider token, refuses a `selva_` key under
  Entra, and accepts only keys on other providers.
- `route-classification.test.ts`: no new public route.

### 10.8 Plugin (`Plugin/Selva.Tests`)

- `AuthServerMetadataTests`: `selva_api_keys_supported` false, absent, and not a boolean;
  `SupportsRefresh`.
- `SelvaApiClientTests`: `RedeemCodeAsync` accepts a non-key token only with a refresh token;
  `RefreshAsync` maps `invalid_grant` to `GrantRevoked`; a 401 `invalid_token` is retried once with
  the renewed token, a second 401 is not; a multipart upload is rebuilt for the retry.
- `SelvaAccountManagerTests`: refresh sign-in stores the envelope, not the access token; an expired
  access token is refreshed before the request; two concurrent requests refresh once; `GrantRevoked`
  forgets the account with the message; a network failure keeps it; sign-out sends nothing;
  `UseApiKeyAsync` refuses when `ApiKeys` is false; `SignInId` survives a refresh.
- `CredentialStoreTests` (`[WindowsFact]`; the existing OS round trip is `[OsCredentialStoreFact]`
  and runs on macOS too): a 6 KB secret round-trips; shrinking
  it deletes the old pieces; a missing piece loads as null; `Delete` removes all.
- `SelvaUploadServiceTests`: a dialog opened before a refresh still uploads.

---

## Where the spec goes beyond the plan

Each point below was agreed with the owner on 2026-12-02. The plan carries the decisions; this list
keeps the reasons.

1. **The code carries only Microsoft's refresh token.** The plan seals both tokens into it. With
   both, the redirect to the client grows to about 5 KB, which some servers in front of a client's
   callback refuse. The token endpoint fetches the access token through the same redeem a refresh
   uses, so both grants run one path and one set of checks. Cost: one more call to Microsoft per
   sign-in.
2. **No `openid`.** The plan asks Microsoft for `openid offline_access` and the Selva scope. The
   identity is in the access token, which Selva verifies anyway; an ID token would be a second
   token to check for nothing.
3. **App roles are re-read at every broker sign-in and refresh** (`IProvisioning.recordRoles`, §1.2).
   The plan has them arrive only at browser sign-in, and someone who only uses Claude or Grasshopper
   might not sign in to the browser for months. A role withdrawn in Entra now ends access at the
   next refresh, within about an hour.
4. **An audit event per connected client,** `oauth.client_authorized`, with ids and the client kind.
   The plan has logs only. Selva stores no connections, so this is the only place an admin sees who
   connected what.
5. **The plugin keeps its own sign-in id.** It compares the token id on every upload, and a
   Microsoft token's id changes hourly; an open upload dialog would fail after a refresh.
6. **Signing out of the plugin forgets locally,** with no call to Selva. Selva can't revoke a single
   Microsoft refresh token, and `DELETE /api/v1/me/token` refuses a provider token with 400.
7. **The Windows credential store splits large secrets.** An entry holds at most 2,560 bytes, and an
   envelope can be larger. The access token stays in memory only.
8. **A mismatched Microsoft account answers the client with `access_denied`,** rather than a Selva
   page, so the client stops waiting.
9. **Discovery says keys are off** with `selva_api_keys_supported: false`, which is how the plugin
   knows to hide the key button. The plan says "when discovery says keys are off" without naming
   the field.
10. **`ENTRA_API_IDENTIFIER`, optional.** Selva builds the scope from the client id by default; the
    variable takes the Application ID URI where a tenant refuses that form.
11. **The client kind comes from Selva's own list, with `scp` as the second lock.** Microsoft
    documents that a token carries every consented scope, which would put `Selva.Grasshopper` into
    a token asked for with `Selva.Mcp`. The test on the test instance showed only the scope asked for
    (§2.1). The owner kept the list anyway: it is right under either behaviour, and a check on
    `scp` alone would fail the day Microsoft follows its documentation. A second app registration
    would separate the kinds by `azp`; the owner ruled that out. Selva notes the kind when it hands
    a token out (§3.6).
12. **Every renewal reads the person's groups.** A refresh token outlives the 8-hour browser
    session. Microsoft refuses a renewal after unassignment (AADSTS50105, tested on the test instance
    2026-12-02), but the linked groups needn't be the assigned ones. Selva checks at each renewal
    instead of waiting for an admin to press Refresh.
13. **`apiScope.tokenId` is a connection id,** stable across renewals. The rate limit and
    idempotency keys hang on it, and a Microsoft token's own id changes every hour.
14. **The cross-site form check exempts a provider token.** It exempted only `selva_` keys, and
    the plugin's uploads are multipart with no `Origin`.
