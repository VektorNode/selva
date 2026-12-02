# MCP and Grasshopper under Entra

What MCP clients (Claude) and the Grasshopper "Selva Upload" use to authenticate when the auth
provider is `entra` ([entra-provider](entra-provider.md)). The spec
[entra-and-groups](../specs/entra-and-groups.md) leaves this out on purpose; this plan closes it.

On an Entra instance:

- **No Selva API tokens.** Team → API tokens is gone, existing `selva_` keys are refused, and
  Selva's OAuth no longer mints them.
- **MCP clients and the plugin carry an Entra access token,** issued by Microsoft for Selva's own
  app registration, and checked by Selva on every request.
- **Two new per-person options,** "MCP allowed" and "Grasshopper allowed". Without the matching
  one, a signed-in Entra user still gets nothing.

## Decisions

### Selva brokers the sign-in, Microsoft issues the token

MCP clients and the plugin keep talking OAuth to Selva, exactly as today. Selva's authorization
server stays the one in discovery. Under Entra, Selva does a Microsoft round trip of its own between
consent and the code it hands the client. The access token the client finally gets is Microsoft's,
not Selva's.

Why a broker rather than clients talking to Entra directly:

- **Clients stay almost unchanged.** Claude registers itself by DCR at `/oauth/register`. Entra has
  no DCR, so going direct would mean a fixed client registration per client and configuration on
  every Claude install. The plugin deliberately refuses authorization endpoints that aren't on the
  Selva origin (`Plugin/Selva.GH/Features/SelvaUpload/Services/AuthServerMetadata.cs:52-56`).
  With a broker that check keeps holding.
- **MCP clients send `resource`** (RFC 8707). Microsoft's v2 endpoint is reported to reject it
  (AADSTS901002). Behind the broker only Selva talks to Microsoft, and Selva asks for scopes.
- **One app registration.** Selva already holds the client secret of the test app registration for
  browser sign-in. The broker uses the same registration; no second app, no second secret.

The flow:

1. The client opens `/oauth/authorize`. As today, that page needs a Selva session
   (`packages/selva/src/routes/oauth/authorize/+page.server.ts:50-51`); under Entra a missing one
   goes through the Entra sign-in.
2. The consent page checks the option (see below) and that the account has an Entra identity
   behind it, which the password admin has not. It shows what the client asks for. Client names
   from DCR are unverified, so the person still confirms.
3. On approve, Selva sends the browser to Microsoft with its own state and PKCE, asking for
   `openid offline_access` plus the client's Selva scope (`Selva.Mcp` or `Selva.Grasshopper`). The
   user already has an Entra session and the scopes are admin-consented, so this is a redirect
   with no prompt.
4. The callback is the provider's `/auth/oauth/callback`, told apart by its state cookie.
   Selva redeems Microsoft's code and checks that the token's `(tid, oid)` links to the user who
   gave consent. If it doesn't, someone signed in to Microsoft as another person, and Selva refuses.
5. Selva seals Microsoft's access and refresh token into its own authorization code, the way it
   seals a grant today (`packages/server/src/oauth/index.ts:375-383`), and redirects to the client.
6. The client redeems the code at `/oauth/token` and gets Microsoft's access token as is, plus the
   refresh token in a sealed envelope. Selva notes which kind of client it handed that token to
   (see below).

The authorization code stays sealed and stateless, as today. Nothing in this flow is written to
disk.

### The access token goes out raw, the refresh token sealed

- **Access token: raw.** It is Microsoft's, about an hour long, audience Selva's app. Sent raw, it
  can also pass Application Proxy pre-authentication (see below), which only accepts Entra tokens.
- **Refresh token: sealed** with a key derived from `SELVA_HMAC_KEY`, bound to the Selva client id
  it was issued for (`selva-grasshopper` or a `dcr_` id). Microsoft issued it to Selva's
  confidential client, so it is useless without Selva's secret anyway. The seal also stops one
  client's blob being redeemed as another's.
- **`/oauth/token` learns `grant_type=refresh_token`.** It accepts only `authorization_code` today
  (`packages/server/src/oauth/index.ts:400-402`). Selva opens the envelope and runs the same checks
  as a request does (linked, not disabled, option still held). Then it redeems at Microsoft with its
  secret and seals the rotated refresh token. A failed check answers `invalid_grant`, so the client
  falls back to a fresh sign-in, which lands on the same check.
- **Every renewal asks Microsoft whether the person is still in a linked group.** A browser
  session ends after 8 hours, and Entra refuses the next sign-in of a removed user. Microsoft
  refuses a renewal after unassignment too: on the test instance (2026-12-02) a refresh about a minute
  after the assignment was removed failed with `invalid_grant`, AADSTS50105. But the linked groups
  aren't necessarily the ones assigned to the app. So Selva reads the person's groups with the same
  refresh token at each renewal, about once an hour. Someone who got in through a linked group and
  is in none any more gets `invalid_grant`. The same read keeps their Selva groups current. A
  failed read refuses nobody.
- **Rotation is not reuse protection.** Microsoft keeps the old refresh token valid after it
  issues a new one. A user's own password change doesn't revoke it, and a guest's can't be revoked
  from this tenant at all. A copied envelope works until one of the checks fails: the option is
  withdrawn, the user is disabled or out of the linked groups, or `SELVA_HMAC_KEY` is rotated.

This is the one place `offline_access` appears. The browser decision in the Entra provider stands:
no `offline_access` for browser sign-in, no stored Entra tokens, an 8-hour Selva session. The
refresh token here sits with the client, never on Selva's disk. Without it the client would have to
sign in again every hour, and nobody would use it.

### Two options: "MCP allowed" and "Grasshopper allowed"

Two new platform permissions, `use_mcp` and `use_grasshopper`, next to `manage_api_tokens`
(`packages/platform/src/permissions/types.ts:13-19`).

- **Both grant paths, like `Selva.Admin`:** by hand on the person page, or from Entra app roles
  `Selva.McpUser` and `Selva.GrasshopperUser` through the existing role mapping
  ([entra-provider](entra-provider.md#instance-admin-by-app-role-or-by-hand)). The default mapping
  gains both. Groups don't grant them: groups are org-scoped and platform permissions are not.
- **Not operator permissions.** `OPERATOR_PLATFORM_PERMISSIONS` excludes them, the way it excludes
  `manage_api_tokens` (`packages/platform/src/permissions/types.ts:29-30`). Otherwise holding
  "MCP allowed" would admit someone to `/admin`.
- **`instance_admin` implies both,** as it implies every permission
  (`packages/platform/src/context.ts:65`). That is the existing rule, not a choice made here.
- **Checked at consent and on every request,** so withdrawing the option ends access at the next
  call, not at the next sign-in.
- **No schema change in Supabase:** platform permissions are a `text[]`
  (`packages/providers/supabase/supabase/migrations/20260425155514_selva_initial.sql:95`).

The client decides which option counts. `selva-grasshopper` is the built-in plugin client
(`packages/server/src/oauth/index.ts:53-63`) and needs `use_grasshopper`. Every other client is an
MCP client and needs `use_mcp`.

### Selva remembers which kind a token is for

Selva doesn't take the kind from the token alone. Microsoft documents that a token carries every
scope the app has consent for, whichever one was asked for; then both kinds would carry both
`Selva.Mcp` and `Selva.Grasshopper`. A test on the test instance showed the opposite: a token asked for
with `Selva.Mcp` carried that one Selva scope, next to the app's Graph scopes. A separation that
hangs on behaviour Microsoft documents differently would stop working the day Microsoft follows
its documentation. But every one of these tokens passes through Selva's token endpoint on its way
to the client, and there Selva knows the client.

- **Selva keeps a list of the token ids it handed out,** each with the client kind, the client id
  and the user. It is in memory only and holds ids, never tokens. An entry goes when its token
  expires, after about an hour.
- **A request's token must be on the list,** and it counts only as the kind noted there. A token
  handed to the plugin can't drive MCP, even for someone who holds both options.
- **The token's `scp` is a second lock,** not the only one: it must hold the scope of the kind
  noted. That works whether Microsoft puts one Selva scope into a token or both.
- **After a restart the list is empty.** Every client gets one 401, renews its token and carries
  on. Nobody signs in again.
- **One process.** A second replica wouldn't know the first one's tokens. `entra` wraps `local`,
  which is single-process already; a shared store is the step if that changes.

### What a request with an Entra token may do

Selva verifies the token itself: signature against the tenant's published keys, issuer of the
configured tenant, audience and `azp` both Selva's client id (v2 tokens), lifetime, and `scp`
holding a Selva scope. Its id must be on Selva's list, which gives the kind. Then `(tid, oid)` goes through `entra-links.json` to a
Selva user, who must exist and not be disabled, and must hold the option.

The context is built like a browser session's: acting org from the user's membership
(`packages/selva/src/hooks.server.ts:158-187`). It is then narrowed like an API token's
(`packages/platform/src/apiTokens/scope.ts:61-74`). Platform permissions are dropped, so a token
never reaches `/admin`, and `apiScope` is attached:

| Token scope         | API scopes                                      | Why                                                                                                                                     |
| ------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `Selva.Mcp`         | `read:all`, `solve:all`, `write:all`            | Everything the person may do. `write:all` covers upload and project creation at `/api/v1` (`packages/server/src/oauth/index.ts:31-38`). |
| `Selva.Grasshopper` | `read:all`, `upload:all`, `create_projects:all` | The plugin client's scopes today (`packages/server/src/oauth/index.ts:62`).                                                             |

`apiScope.tokenId` is an id derived from the user and the client, the same across renewals. The
rate limit, idempotency keys and `getMe` (`packages/server/src/handlers/me.ts:26-30`) key on it,
and a token's own id changes every hour. It names no person on its own. MCP reads its tools
from `getMe` (`packages/selva/src/lib/server/mcp/server.ts:13-24`) and needs no change there.

Under Entra the host passes `registeredClientScopes: ['read', 'solve', 'write']`. Today it passes
nothing (`packages/selva/src/lib/server/oauth/server.ts:69-76`), so registered clients get the
default `read` and `solve` (`packages/server/src/oauth/index.ts:47-51`). The narrower default stays
for every other provider: there, any DCR client may ask for the user's key, with no option gating it.

### Where the token is checked

- **`/mcp`** needs `Selva.Mcp`. Today `refuseEarly` turns away any bearer that doesn't start with
  `selva_` (`packages/mcp/src/server.ts:494`); it gets an option for which bearers to accept. The
  hook skips `/mcp` for keys (`packages/selva/src/hooks.server.ts:397-400`), because MCP forwards
  the key to `/api/v1`. For Entra tokens the hook checks `/mcp` itself, so a Grasshopper token
  can't drive MCP.
- **`/api/v1`** accepts either scope. MCP's in-process calls carry the same token and arrive here
  with `Selva.Mcp`.
- **Nothing else.** Like keys today, an Entra token works only under `/api/v1/` and on `/mcp`
  (`packages/server/src/http/api-token.ts:128-135`).
- **The cross-site form check lets a provider token through,** as it does a key. Today the
  exemption is for a `selva_` bearer only (`packages/server/src/http/csrf.ts:40`), and the plugin
  uploads multipart with no `Origin`.

The check sits beside `resolveApiToken` in `@selvajs/server/http`, with the same "a sent bearer
decides the request, never the cookie" rule
(`packages/server/src/http/api-token.ts:95-106`). The hook calls it before the key path.

### Selva API tokens are off

The trigger is generic: **an auth provider that verifies bearer tokens itself turns Selva keys
off.** Only `entra` does.

- The host sets `SelvaDeps.tokens.mayHoldApiTokens` (`packages/server/src/api/deps.ts:86`) to a
  policy that refuses everyone. That hides Team → API tokens
  (`packages/selva/src/routes/+layout.server.ts:40`), refuses minting
  (`packages/server/src/handlers/apiTokens.ts:242`), and refuses existing keys at
  `packages/server/src/http/api-token.ts:189-200`. The hook passes no policy to `resolveApiToken`
  today (`packages/selva/src/hooks.server.ts:401-410`); it must pass the same one.
- The OAuth consent stops minting keys (`packages/server/src/handlers/oauthConsent.ts:129`) and
  takes the broker branch instead.
- **Existing keys are refused, not revoked.** Rolling back to header-auth is a supported path
  ([entra-provider](entra-provider.md#migrating-from-header-auth)), and with it the old keys come
  back. Keys from Selva's OAuth expire after 30 days anyway
  (`packages/selva/src/routes/oauth/authorize/+page.server.ts:17`). One older rule does revoke,
  under any provider: with `SIGN_IN_MAX_AGE_DAYS` set, a key whose owner hasn't signed in for that
  long is revoked on its next use (`packages/server/src/http/api-token.ts:167-178`), and
  header-auth's own `lastLoginAt` stops moving at the switch.

### The plugin

Discovery, consent and the loopback redirect stay as they are. The plugin changes in three places:

- **It accepts a token that isn't a Selva key.** It throws on anything not shaped like `selva_…`
  (`Plugin/Selva.GH/Features/SelvaUpload/Services/SelvaApiClient.cs:183-188`).
- **It stores the refresh token** in the same OS credential store and refreshes on expiry or 401.
  Today it has no refresh: an expired key means signing in again.
- **No key paste on an Entra instance.** The "Use an API key" button
  (`packages/plugin-ui/src/lib/components/selva-upload/SelvaAccountSection.svelte:157-164`) is
  hidden when discovery says keys are off, and `UseApiKeyAsync` (`SelvaAccountManager.cs:323-357`)
  refuses.

An older plugin against an Entra instance fails at the token step with "Selva's token endpoint
didn't return a Selva key". That is a clear enough message to update the plugin. There is no
param change on any Grasshopper component, so no OBSOLETE procedure.

### Behind Entra Application Proxy

With Entra pre-authentication on, Application Proxy answers every request without an Entra token
with a 302 to `login.microsoftonline.com`. A browser follows it; an API client can't. Native clients
can send an Entra token for the published app in `Authorization`, and Application Proxy lets those
through.

So the browser steps work behind pre-authentication: `/oauth/authorize`, `/login`,
`/auth/oauth/callback`. The steps before a client has a token don't:

- the first `POST /mcp`, which must answer 401 with the resource-metadata challenge, not a 302
- `GET /.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server`
- `POST /oauth/register` and `POST /oauth/token`

The way out is to publish `/mcp`, `/oauth/` and `/.well-known/` as separate Application Proxy apps
with passthrough. Application Proxy can publish a path of a server as its own app. Selva checks
everything on those paths itself. The rest of the instance keeps pre-authentication.

`/oauth/` as a path app takes the consent page `/oauth/authorize` out of pre-authentication too.
That costs nothing: the page needs a Selva session anyway.

A test on the test instance showed that pre-authentication lets a request through that carries a v2
token with the scope `Selva.Mcp`, though Microsoft documents only `user_impersonation`. It also
showed that a refresh token from the broker's sign-in redeems for Graph `User.Read`, which the
group check at renewal needs.

What only a further test there settles:

- whether path apps on the same external host route `/mcp` (no trailing slash) correctly
- whether Application Proxy forwards the `Authorization` header to Selva. Microsoft's own guide
  says an internal API can't use that header under pre-authentication. This decides whether
  `/api/v1` can stay behind pre-authentication for the plugin from outside, or needs passthrough
  too
- whether a long MCP call survives: Application Proxy ends a request after 85 seconds, 180 at
  most

An instance reached only on the LAN or VPN, like Claude Code against the internal URL, has none
of this.

### Order

1. **MCP for clients on the LAN or VPN** (Claude Code against the internal URL): broker, token
   check, `use_mcp`, keys off.
2. **The plugin:** `use_grasshopper`, refresh, the C# changes above.
3. **claude.ai and Claude Desktop from outside,** after the Application Proxy test on the test instance.

Until step 1 ships, an Entra instance has no MCP and no plugin upload; uploads go through the
browser. Until step 2, the plugin doesn't work there either.

### Entra app registration

What `Set-SelvaEntraApp.ps1` gains. The user runs it; nothing here is written to Azure by an agent.

- **Expose an API** on the existing registration: delegated scopes `Selva.Mcp` and
  `Selva.Grasshopper`, admin-consented. The Application ID URI stays the external URL that
  Application Proxy set.
- **Token version 2** (`api.requestedAccessTokenVersion`, `accessTokenAcceptedVersion` in the
  older manifest format), so the tokens carry the v2 issuer and `azp`
  that Selva checks.
- **`offline_access`** as a requested delegated permission, admin-consented.
- **App roles `Selva.McpUser` and `Selva.GrasshopperUser`,** assigned to groups in the enterprise
  app.

### Logging and personal data

No new file and nothing on disk. The list of issued token ids is in memory and holds token ids,
client ids and user ids for about an hour. Logs carry `userId`, the client kind, `entra:<uti>` and Entra's
`error` and `error_codes`. They never carry a token, a claim set or `error_description`, the same
rule as the provider's sign-in. The data-privacy inventory gains nothing.

### Existing code this touches

| Where                                  | Change                                                                                                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@selvajs/platform`                    | `use_mcp`, `use_grasshopper` in `PlatformPermissionSchema`, excluded from `OPERATOR_PLATFORM_PERMISSIONS`; optional bearer verifier and broker on the auth interface              |
| `@selvajs/server/oauth`                | Broker branch between consent and code; `refresh_token` grant; sealed refresh envelope; the list of issued token ids                                                              |
| `@selvajs/server/http`                 | Entra bearer check beside `resolveApiToken`; the cross-site form check exempts a provider token                                                                                   |
| `@selvajs/server/handlers`             | `oauthConsent` checks the option and skips minting under the broker                                                                                                               |
| `@selvajs/mcp`                         | `refuseEarly` takes the bearers to accept                                                                                                                                         |
| `@selvajs/entra-provider`              | Token verification (keys from the tenant's JWKS, cached), broker redemption and refresh, the group read at renewal, role mapping defaults                                         |
| `packages/selva`                       | Hook order and `/mcp` check; refusing `mayHoldApiTokens` policy; `registeredClientScopes`; callback branch; option labels in `permission-labels.ts`; the audit page's event lists |
| `Plugin/Selva.GH/Features/SelvaUpload` | Token shape, refresh, no paste under Entra                                                                                                                                        |
| `docs/self-hosting/providers/entra.md` | Exposed API, app roles, `offline_access`, Application Proxy paths                                                                                                                 |

## Rejected

- **Clients get Entra tokens straight from Microsoft.** Needs a fixed client registration per client
  and configuration in every Claude install, since Entra has no DCR. MCP's `resource` parameter is
  reported to fail at Microsoft's v2 endpoint. The plugin would need to accept off-origin
  authorization endpoints, a check it has for a reason.
- **Short-lived Selva keys minted from an Entra session.** Still a Selva token, which is what an
  Entra instance must not have. They also can't pass Application Proxy pre-authentication.
- **Refresh tokens held by Selva.** Selva would store encrypted Entra tokens, the thing the provider
  plan rejected. The client holding a sealed one gets the same result with nothing on Selva's disk.
- **Gating MCP by Entra assignment alone.** Being assigned to the app means "may sign in to Selva",
  not "may let an agent act as me". A separate, withdrawable option keeps those apart.
- **One option for both clients.** An upload from Grasshopper puts code on the org's Compute
  server; an agent reads, solves and edits. Different people need different ones.
- **Revoking existing `selva_` keys on the switch.** It would break the header-auth rollback for
  nothing: the policy refuses them while Entra is active.
- **Telling the client kind from the token's `scp` alone.** It worked in the test on the test instance,
  where a token carried only the Selva scope asked for. Microsoft documents that a token carries
  every consented scope of the app. If it ever does, both kinds carry both scopes and the
  separation is gone, or with a strict check, every token is refused.
- **A second app registration, one per kind.** The tokens would differ in `azp`, at the price of a
  second app, secret and consent to keep in step.
- **A Selva envelope around Microsoft's access token,** with the kind inside. Needs no list and
  survives restarts, but the client no longer holds a token Application Proxy can recognise.
