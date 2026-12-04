# Entra provider

Selva instances inside a Microsoft tenant want two things the current providers don't give them:

- **Sign in with the company account** without trusting identity headers from a proxy:
  oauth2-proxy ([header-auth-entra](../../docs/self-hosting/providers/header-auth-entra.md)) or
  Entra Application Proxy in header-based SSO mode.
- **Put Entra users on Selva projects without typing them in.** Today every org member, project
  member and platform permission targets a user someone created by hand, by email.

A new auth provider, `entra`, in `packages/providers/entra` (`@selvajs/entra-provider`, `"private": true`
like `header-auth`). It pairs with `local` data and storage, the same way `header-auth` does.

## Decisions

### One auth provider, two ways in

- **Email and password come from `local`, unchanged.** `EntraAuthProvider` wraps a
  `LocalAuthProvider` and passes through `passwordAuth`, `verifyToken`, `getUser`, `listUsers`,
  `disableUser`, `deleteUser`. The login page shows both: the password form and "Sign in with
  Microsoft".
- **Every instance keeps a local password admin who also owns the org.** It is the way in when an
  Entra setting is wrong, and it means a directory-driven disable can never remove the last
  `instance_admin` or the last org owner. Setup and the directory page warn while it's missing.
- **Entra users live in the same `auth-users.json`,** created through `userStore.createUser(email, null)`:
  no password, so the password form can't reach them. The provider keeps the Entra side next to it.
- **Identity is `tid` + `oid`, never email.** Email, UPN and `preferred_username` change in Entra,
  and Microsoft says not to authorize on them. A link table `(tid, oid) → userId` decides who a
  callback is.
- **Sign-in goes against the tenant authority,** not `/common` or `/organizations`. A guest (B2B)
  then signs in as the guest object in this tenant, with an `oid` of its own, and the enterprise
  app's assignment rules apply to them as to members.

### Who gets in is decided in Entra

- **The enterprise app's "Assignment required = Yes" is the access gate.** IT assigns groups to
  the app; Entra refuses everyone else before Selva sees a callback. One place answers "who may
  sign in", and it is the place IT already manages. Global Administrators are exempt from the
  assignment rule in Entra, so one of them can always sign in and land with the new-user defaults.
- **Assign groups, not individual users.** Selva learns who has access by reading the members of
  the Entra groups linked on `/admin/directory` (below), not the app's assignment list. Reading
  that list needs an Entra directory role on the admin's account; reading group members doesn't. A user assigned
  directly signs in fine but is invisible to the directory refresh, so Selva never disables them
  on its own. Once such a user has been seen in a linked group, the refresh treats them like any
  other member of it and disables them when they are in none.
- **First sign-in creates the Selva user** with the new-user defaults (below). An assigned user
  never needs an admin to pre-create them.

### Losing access disables, never deletes

- **Entra keeps a removed user out within 8 hours.** Every Selva session ends after 8 hours and
  the next one starts with an Entra sign-in, which Entra refuses for an unassigned, disabled or
  deleted account. That refusal is documented behaviour. A refresh-token redemption after
  unassignment fails as well (AADSTS50105, tested on the test instance 2026-12-02), though Microsoft
  doesn't document it. API clients, which do hold a refresh token, are checked against the linked
  groups at every renewal instead ([entra-tokens](entra-tokens.md)).
- **The directory refresh disables in Selva.** A user Selva created or linked through a linked
  group, who is in none of the linked groups any more, is disabled. One who is back is re-enabled.
  A refused sign-in disables nobody: Microsoft tells apps not to branch on `AADSTS` numbers, and a
  misread one would disable people during an Entra incident.
- **A disable by an admin in Selva wins.** The provider records which disables it did. A refresh
  re-enables only those; an admin's disable stays until an admin lifts it.
- **One disable path.** A directory disable does everything the admin disable route does today:
  it revokes the user's API tokens, removes `instance_admin` (a disabled admin still counts as one
  in the local permission store), and emits `user.disabled`. That logic moves out of
  `/api/admin/users/[id]/disable` into `@selvajs/server`, and both callers use it. Neither copy can
  then forget the token revoke.
- **Re-enabling needs an `enableUser` on the auth provider,** which no provider has today: the
  disable route calls itself one-way. It becomes optional on `IAuthProvider`, implemented by
  `local` and `header-auth`. Re-enabling restores the user; memberships were never removed.
  Revoked API tokens and a hand-set `instance_admin` stay gone, and role-sourced grants come back
  through the reconcile. Lifting the disable of a user whose Entra role would bring back a
  platform permission needs `instance_admin`, as disabling an admin does: enabling must not be the
  cheaper way to make one.

### Sessions are Selva's own

- **After the code exchange, Selva issues its own HMAC session** (`SELVA_HMAC_KEY`, 8 h) through
  the same signer `local` uses, so `verifyToken` stays one HMAC check and a cached read per request.
- **No refresh, no stored Entra tokens.** The provider has no `sessionRefresh`, like `local`. When
  the session expires, a page load goes through `/auth/oauth/start` again with the page as
  `redirectTo`. The user still has an Entra session (from Application Proxy pre-authentication or
  the last sign-in), so Entra answers without a prompt. Browser sign-in never requests
  `offline_access`, and Selva keeps no Entra refresh token on disk.
- **A marker cookie remembers the Microsoft sign-in.** The session cookie lives exactly as long as
  the session, so the browser has dropped it by the time the session is over, and the hook can't
  tell "expired" from "never signed in". A second cookie, set at every Entra sign-in and holding
  nothing but that fact, outlives it. The hook restarts the sign-in only when it is there.
- **Fresh `roles` arrive with every sign-in,** so at least every 8 hours. A missing `roles` claim
  means "no roles": a role without a value (Default Access, a gallery app's `User`) never shows up
  in it, and Microsoft documents nothing for a Global Administrator who gets in unassigned.
- **Sign-out doesn't sign straight back in.** It deletes the marker, so the login page waits for a
  click. Opening `/login` deletes it too. That is the way out for the password admin when an Entra
  setting is wrong and Microsoft shows an error page instead of coming back.
- **Every sign-in moves `lastLoginAt`,** so `SIGN_IN_MAX_AGE_DAYS` counts from the last time Entra
  let the user in.
- **Admin Graph calls get their token on demand.** The picker and the directory refresh send the
  admin through the authorize endpoint once with the extra scope (silent, since consent is
  granted). The access token lives in server memory for that session until it expires, about an
  hour, and is never written to disk.

### Delegated permissions only

Graph calls run on behalf of the signed-in user. Selva holds no application permission. One app
registration, client secret for the code exchange.

| Purpose                                           | Delegated scopes            | Requested from          |
| ------------------------------------------------- | --------------------------- | ----------------------- |
| Sign in                                           | `openid profile`            | everyone, at sign-in    |
| Linked groups the user is in (`/me/memberOf`)     | `User.Read`                 | everyone, at sign-in    |
| Directory refresh: members of linked groups       | `GroupMember.ReadBasic.All` | Selva admins, when used |
| Picker: search users, names for new users         | `User.ReadBasic.All`        | Selva admins, when used |
| Linking groups: search by name, keep Entra's name | `Group.ReadBasic.All`       | Selva admins, when used |

- **Nothing more.** `profile` is what carries `oid`, the identity, and the UPN. No `email` scope: a
  member's email claim isn't guaranteed and the UPN does the same job. Browser sign-in asks for no
  `offline_access`, so it gets no refresh token (above). The API-client broker does
  ([entra-tokens](entra-tokens.md)).
- **Admin consent is needed for all of it, once.** An app with "Assignment required" can't rely on
  user consent, so IT grants tenant-wide consent for every scope in the table. Microsoft puts
  every consented Graph scope into each Graph token, so a plain sign-in's Graph token can read as
  much as an admin's. It stays in server memory for one call and never reaches the
  browser. Who may search or refresh is decided by Selva's permission check, not by the token.
- **No Entra directory role is needed.** Searching users and reading group members works for any
  member account. A guest can't enumerate users, so the picker and the directory refresh need a
  member account in the tenant.
- **`GroupMember.ReadBasic.All` returns members as ids only;** `User.ReadBasic.All` fills in name,
  mail and UPN, but not `userType`: whether an account is a guest is known from the `acct` claim
  at its first sign-in, not before. Groups with hidden membership can't be read this way and are
  refused when linked.

### Getting users into Selva before they sign in

Without a background sync, three ways in, all delegated:

- **First sign-in.** Covers everyone assigned in Entra, with no admin action.
- **Picker.** "Add from Entra" on `/admin/users` searches the directory and creates the user with
  the link already in place, so they can be put on a project before their first sign-in.
- **"Refresh from Entra" on `/admin/directory`.** Reads the members of every linked group, or of
  one, with the admin's token (direct members only: Entra app assignment doesn't nest either),
  creates missing users, and disables or re-enables as above. This is the sync, run by a person
  instead of a timer. The page shows when it last ran.

### New users start in the default project

- **New-user defaults:** org role `member` plus one project with one role. Out of the box that is
  the project seeded at setup, as `viewer`. The setting stores the project id; if that project is
  gone, the default is skipped with a warning on the directory page.
- **Applied once, at creation** (first sign-in, picker, refresh). Never reconciled afterwards, or an
  admin who removes someone from the default project would see it come back. The header-auth
  import (below) brings existing users and applies no defaults.

### Instance admin by app role or by hand

- **IT defines an app role `Selva.Admin`** in the app registration and assigns it to groups in the
  enterprise app. It arrives in the ID token's `roles` claim: no Graph call, no group-overage
  problem.
- **Mapping:** app role value → platform permissions and optionally an org role (`admin` or
  `member`, never `owner`). Default mapping: `Selva.Admin` → `instance_admin`. Editable on
  `/admin/directory`.
- **Both paths coexist.** A grant from an app role is recorded with its source. Losing the role
  removes only what the role granted. A permission an admin set by hand is never touched by the
  reconcile, even if the same user also holds the role. The person page labels role-sourced
  grants ("via Entra role Selva.Admin") so nobody tries to edit them by hand and wonders why they
  return.
- **The reconcile never grants `instance_admin` to a disabled user and never removes the last
  one.** A removal it holds back stays marked as role-sourced and goes once another admin exists.
- **Why app roles reach `instance_admin` at all:** whoever maintains the tenant's assignments
  already controls the company's identity. Withholding Selva admin from that person protects
  nothing.

### Reconcile is generic, the rules are the provider's

Two optional capabilities on `IAuthProvider` in `@selvajs/platform`, named for what they do,
not for Entra, so a later Okta or Google provider can offer the same:

- **`directory`:** `searchUsers(actorId, query)`, `listGroupMembers(actorId, groupId)`,
  `memberOf(userId, groupIds)` for the signed-in user, and `provisionUser(actorId, externalId)`.
  `actorId` because the call runs on that admin's delegated token. The UI asks "does the auth
  provider have a directory?" and never names Entra.
- **`provisioning`:** `desiredGrants(userId)`, from the latest `roles` claim and the role mapping.
  Nothing else: the provider doesn't store what was applied.

The diff-and-apply step lives once in `@selvajs/server`: `reconcileProvisionedAccess(deps, userId)`.
It collects desired grants from the provider and from Selva groups ([groups](groups.md)), compares
them against the provenance record, and writes the difference through the existing permission
store and membership calls. The provenance record is one optional store on `IDataProvider`, which
`local` implements; the rules for overlapping sources are in the groups plan. `rules.ts`, both data
providers' membership tables and Supabase RLS stay unchanged. The OAuth callback and the
directory refresh call it. Route handlers only delegate.

### Linking users that already exist

Current users were created by email, or imported from header-auth with their UPN. On first Entra
sign-in with no link yet:

- **Auto-link** to an existing Selva user only if that user has **no password and no link yet**,
  the UPN matches case-insensitively, and the `acct` claim says tenant member, not guest.
  That is the "created by an admin by email" and the "imported from header-auth" case.
- **There is no link by hand.** A password account is never taken over by a match: its owner keeps
  signing in with the password, and an Entra sign-in with the same address is refused until an
  admin deletes the old account. A guest with an older Selva account gets a new one. An invite
  accepted with a password makes such a password account, so invites are for people without an
  Entra account.
- **The address follows Entra.** A member's UPN is copied to the Selva user at every sign-in, and
  for every member a directory refresh reads, unless another account holds it. A renamed user
  keeps their account, and a reused address frees up once its old holder is read again.

### Login and callback routes

`IOAuthAuth` as it stands cannot drive Entra: `exchangeOAuthCode(code)` has no PKCE verifier,
`state`, `nonce` or `redirect_uri`, and Entra demands an exact redirect URI match, while the current
callback adds a dynamic `redirectTo` and `selva_state`.

- **`IOAuthAuth` gains optional parameters,** backward compatible: `getOAuthAuthorizationUrl` takes
  `{ state, nonce, codeChallenge, redirectUri }`, `exchangeOAuthCode` takes
  `{ codeVerifier, nonce, redirectUri }`. Supabase ignores them.
- **New provider-neutral routes `/auth/oauth/start` and `/auth/oauth/callback`.** The PKCE verifier,
  `state`, `nonce` and the post-login `redirectTo` travel in an httpOnly state cookie (today's
  `oauth_state` holds only the nonce), so the redirect URI carries no query:
  `<origin>/auth/oauth/callback`, built from the origin the request came in on, for every origin
  in `ENTRA_ORIGINS` (default: `ORIGIN`). That lets one instance sign in on two URLs. The
  callback runs the same tail as today: `bootstrapUserSession`, then `reconcileProvisionedAccess`, then cookies.
- **The Supabase routes stay** for Supabase deployments. Login and setup pages point the
  "Sign in with Microsoft" button at the new start route when the provider says so.
- **First admin** works through the existing bootstrap: the setup link, or
  `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` matched only for a member account (`acct`), since a guest's
  `email` claim is not an identity.

### Behind Entra Application Proxy

An internal-only instance is often published through Application Proxy with Entra
pre-authentication. That stays: it keeps unauthenticated traffic away from Selva.

- **Single sign-on mode is "none" (Disabled) or Linked,** never header-based. Header-based SSO
  would bring back the header trust this provider replaces. Selva signs the user in itself; the
  user already has an Entra session from pre-authentication, so there is normally no second prompt.
- **The Application Proxy app registration doubles as the OIDC client.** Add the redirect URI
  `<external URL>/auth/oauth/callback` and a client secret. Microsoft warns that altering the API
  permissions Application Proxy set on that registration breaks pre-authentication: add to them,
  never edit or remove them.
- **`ORIGIN` is the external URL,** for an instance that answers on one URL. Application Proxy
  rewrites the `Host` header to the internal URL by default, and the redirect URI must match the
  registered one exactly.
- **A second, internal URL that skips pre-authentication** is possible. Leave `ORIGIN` unset and
  have the reverse proxy send `X-Forwarded-Host` and `X-Forwarded-Proto` (the external name for
  the connector, the internal name for everyone else), with `PROTOCOL_HEADER`/`HOST_HEADER`
  pointing at them. List both URLs in `ENTRA_ORIGINS` and register both callbacks. The
  internal URL needs https: Entra accepts http redirect URIs only for localhost.
- **Each instance is its own Application Proxy app,** with its own external URL, registration,
  assignments and roles. A test instance never shares the live one's registration.

### Migrating from header-auth

header-auth keeps its users in its own `header-allowlist.json` (UUID, UPN, optional email, display
name, disabled), and every Selva row (memberships, permissions, projects) points at that UUID.

- **The import is a command, run before the switch.** After the switch nobody could start it from
  the UI: `auth-users.json` is empty, `/setup` is closed because the old `instance_admin` row is
  still there, and whoever signs in with Microsoft gets a fresh id with no rights.
  `selva entra import-header-auth` runs with the instance stopped. It copies each allowlist entry
  into `auth-users.json` with the **same UUID**, no password, its `createdAt` and `lastLoginAt`.
  `createUser` always mints a fresh id, so the local user store gains an `importUser` for exactly
  this. The UPN goes into the link table as a pending match. All memberships and permissions carry
  over untouched, including the existing `instance_admin`.
- **A disabled allowlist entry is imported as an admin disable,** so no refresh re-enables it.
- **First Entra sign-in links the imported user** by the auto-link rule above.
- **Conflicts are reported, never overwritten.** An email already present under a different UUID,
  or an entry without email or UPN, is listed by the command and on `/admin/directory`. The admin
  fixes the address or deletes the stale account, then runs the command again.
- **`header-allowlist.json` is left as it is,** so switching `SELVA_AUTH_PROVIDER` back to `header`
  (and Application Proxy back to header-based SSO) is a working rollback. Only users who first
  arrived through Entra are missing from it. Their rows stay in the data files under ids
  header-auth doesn't know, until an admin adds them to the allowlist or removes the rows. Rights
  an Entra role granted stay as they were at the switch back: with no directory provider the
  reconcile leaves them alone.
- **A password admin is created by a second command,** `selva entra add-password-admin`, in the
  same stopped window. header-auth has no passwords, so there is none to start from. The command
  creates the account, grants `instance_admin` and makes it an owner of the org. Without that
  second way in, a wrong Entra setting locks everyone out.
- **Try it on a parallel instance first:** its own build, port, `DATA_PATH` (a copy of the live
  data), keys and Application Proxy app, then run the import there before touching the live
  instance.

### What the provider stores

JSON under `DATA_PATH`, written through a queue like the header-auth allowlist:

- `entra-links.json`: `(tid, oid) → userId`, kind (member/guest), pending UPN matches from the
  import, and whether a disable was the directory's.
- `entra-config.json`: linked groups, role mapping, new-user defaults.

No tokens. All of it is personal data. `deleteUser` cascades into every
file. The inventory in [data-privacy](../../docs/self-hosting/concepts/data-privacy.md) gets these
files. Logs carry `userId`, `tid`/`oid`, event names and Entra's `error` and `error_codes`, never
tokens, claims, Graph payloads or `error_description`, which can contain the UPN.

### Existing code this touches

| Where                              | Change                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@selvajs/platform` auth interface | Optional `IOAuthAuth` parameters, optional `enableUser`, new `directory` and `provisioning` capabilities, conformance suites for each                                                                                                                                                                                                                                     |
| `@selvajs/platform` data interface | Optional provenance store, shared with [groups](groups.md); event types for directory disable, enable and grant changes                                                                                                                                                                                                                                                   |
| `@selvajs/local-provider`          | `importUser` and `setEmail` on the user store, `enableUser`, the provenance store                                                                                                                                                                                                                                                                                         |
| `@selvajs/header-auth-provider`    | `enableUser`                                                                                                                                                                                                                                                                                                                                                              |
| `@selvajs/server`                  | Shared disable/enable core, `reconcileProvisionedAccess`                                                                                                                                                                                                                                                                                                                  |
| `packages/selva` routes            | `/auth/oauth/start`, `/auth/oauth/callback`; the disable route delegates to the shared core; OAuth button href on login and setup; the state cookie carries verifier, `nonce` and `redirectTo`; a marker cookie for the Microsoft sign-in; `hooks.server.ts` sends an expired Entra session through the start route instead of the login page                             |
| `packages/selva` admin UI          | `/admin/directory` (connection status, linked groups, role mapping, new-user defaults, Refresh from Entra, import conflicts); "Add from Entra" on People; role-source labels on the person page; the audit page's event lists                                                                                                                                             |
| Registration                       | `providers.server.ts`; `settings.ts` with the provider's own `/config` export; Vite `noExternal`; CLI `prompts`, `create`, `doctor` and config checks, the two `selva entra` commands, then regenerate `packages/cli/src/generated/config.js`; `scripts/develop` provider lists; `registry.ts` for the new `/api/v1` routes and `admin-guards.test.ts` for the admin ones |
| Config checks                      | `ENTRA_ORIGINS` or `ORIGIN` required with `entra`; Entra settings present                                                                                                                                                                                                                                                                                                 |
| `packages/selva/.env.example`      | `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`                                                                                                                                                                                                                                                                                                               |
| `docs/self-hosting/providers/`     | New `entra.md`: app registration, redirect URI, scopes and admin consent, `Selva.Admin` role, `acct` optional claim, assignment by group, Application Proxy settings                                                                                                                                                                                                      |

People ([people-admin](people-admin.md)) stays the single person page. The Entra additions are
controls on it, shown only when the auth provider has a `directory`.

## Rejected

- **A full Entra `IDataProvider`.** Entra is an identity system. It cannot hold orgs, projects or
  definitions, so an Entra data provider would store them somewhere else and become a copy of
  `local`. A thin wrapper around `local`, named `entra` for symmetry, was also rejected: it buys a
  name and loses the ability to pair Entra with Supabase data.
- **Entra groups as first-class principals** in org and project membership. Every membership table,
  `rules.ts`, both data providers and RLS would learn a second grantee type. Upstream would not
  take it, and the permissions doc warns against exactly this kind of widening. Grants are
  materialized as ordinary user memberships instead.
- **Reading the enterprise app's assignments** (`appRoleAssignedTo`). Needs `Application.Read.All`
  and an Entra directory role on the admin's account. Linked groups give the same answer with
  member-level rights, as long as access is assigned by group.
- **Refresh tokens (`offline_access`) and a Selva refresh session for the browser.** Would keep users signed in
  without asking Entra, which means storing encrypted Entra refresh tokens, and Microsoft doesn't
  document that a redemption fails after unassignment (a test shows it does, but that is no
  contract). A silent sign-in every 8 hours asks Entra
  the question it does answer reliably, and stores nothing.
- **Disabling on a refused sign-in.** Error codes aren't a stable contract, and a misread one would
  disable people during an Entra incident.
- **Background sync with application permissions** (`GroupMember.Read.All`, `User.Read.All` as app
  permissions). Works on an internal-only instance, but gives Selva tenant-wide read with no user
  present. Sign-in plus the admin-triggered refresh cover the need.
- **SCIM provisioning from Entra.** No Graph permissions at all and Entra disables on unassign,
  but the Entra provisioning service must reach Selva over the internet, and the target instance
  is internal only.
- **A stored admin token driving a timer.** Breaks when that admin leaves, goes 90 days idle or
  hits Conditional Access, silently.
- **Entra tokens in browser cookies.** Larger, longer-lived and more powerful than a Selva session,
  and Graph scopes would leak to the browser.
- **Email as identity or as an automatic link for password accounts.** Lets a renamed or recycled
  address take over an account.
- **A link by hand between a Selva user and an Entra account.** Whoever may set it can hang their
  own Entra account on another user and sign in as them, past Reclaim and its audit trail. The
  cases it was for are covered by the import's pending match and the address sync.
- **Entra through Supabase's Azure OAuth.** Only for Supabase deployments, and GoTrue gives no Graph
  token, so no picker and no directory refresh.

## Open questions

- **API tokens and MCP under Entra. Decided before implementation starts.** Personal API tokens
  must not be usable on an Entra instance. Today they can't be switched off, and Selva's own OAuth
  for MCP clients mints the same kind of token. How an MCP client acts as the Entra user instead
  is a design of its own. Settled in [entra-tokens](entra-tokens.md).
