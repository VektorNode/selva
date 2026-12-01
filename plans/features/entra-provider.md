# Entra provider

Selva instances inside a Microsoft tenant want two things the current providers don't give them:

- **Sign in with the company account,** without running oauth2-proxy in front of Selva
  ([header-auth-entra](../../docs/self-hosting/providers/header-auth-entra.md)).
- **Assign Entra users to Selva projects without typing them in.** Today every org member, project
  member and platform permission targets a user someone created by hand, by email.

A new auth provider, `entra`, in `packages/providers/entra` (`@selvajs/entra-provider`, `"private": true`
like its siblings). It pairs with `local` data and storage, the same way `header-auth` does.

## Decisions

### One auth provider, two ways in

- **Email and password come from `local`, unchanged.** `EntraAuthProvider` wraps a
  `LocalAuthProvider` and passes through `passwordAuth`, `verifyToken`, `getUser`, `listUsers`,
  `disableUser`, `deleteUser`. A break-glass admin and externals without an Entra account keep
  working, and the login page shows both: the password form and "Sign in with Microsoft".
- **Entra users live in the same `auth-users.json`,** created through `userStore.createUser(email, null)`:
  no password, so the password form can't reach them. The provider keeps the Entra side next to it.
- **Identity is `tid` + `oid`, never email.** Email and UPN change in Entra, and Microsoft advises
  against authorizing on them. A link table `(tid, oid) → userId` decides who a callback is.
- **Sign-in goes against the tenant authority,** not `/common` or `/organizations`. Guests (B2B)
  then sign in through the home tenant's guest object, get a stable `oid` there, and the
  enterprise app's assignment rules apply to them like to members.

### Who gets in is decided in Entra

- **The enterprise app's "Assignment required = Yes" is the access gate.** IT assigns users and
  groups to the app; Entra refuses everyone else before Selva sees a callback. Selva keeps no
  access-group setting of its own. One place answers "who may sign in", and it is the place IT
  already manages.
- **First sign-in creates the Selva user** with the new-user defaults (below). An assigned user
  never needs an admin to pre-create them.
- **Losing access disables, never deletes.** When the Entra refresh at Selva's session refresh
  fails because the user is no longer assigned, disabled or deleted in Entra, the provider
  disables the Selva user and the session ends. Memberships stay, so re-assigning the user in
  Entra restores exactly what they had. Deleting stays a manual action on `/admin/users`.
- **A disable Selva did is marked as such** in the provider store. Re-enabling on a later sign-in
  or directory refresh only undoes a directory disable. An admin's manual disable sticks.
- Errors that just need the user present again (MFA re-prompt, Conditional Access, expired refresh
  token) end the session without disabling anyone.

### Sessions are Selva's own

- **After the code exchange, Selva issues its own HMAC session** (`SELVA_HMAC_KEY`, 8 h) through
  the same signer `local` uses, so `verifyToken` stays one HMAC check and a cached read per request.
- **The provider implements `sessionRefresh`** (`local` has none): opaque refresh tokens, stored
  hashed, 30 days, matching the existing `admin_refresh` cookie. Password users get refresh too.
- **The Entra refresh token stays on the server,** encrypted (AES-GCM, key from `ENTRA_TOKEN_KEY`,
  separate from `SELVA_HMAC_KEY` so rotating one doesn't break the other). Entra tokens never go
  into a browser cookie.
- **Every Selva refresh redeems the Entra refresh token.** That is where access loss is noticed
  (previous section) and where fresh `roles` claims arrive. A removed user is out within 8 hours
  without any background job.

### Delegated permissions only

Graph calls run on behalf of the signed-in user. Selva holds no application permission and has
no tenant-wide read of its own. One app registration, client secret for the code exchange.

| Purpose | Delegated scopes | Requested from |
| --- | --- | --- |
| Sign in, refresh | `openid profile email offline_access User.Read` | everyone, at sign-in |
| Picker: search users | `User.ReadBasic.All` | Selva admins, on first picker use |
| Directory refresh: read the app's assignments and expand assigned groups | `Application.Read.All`, `GroupMember.Read.All` | Selva admins, on first use; IT grants admin consent once |

The admin scopes are requested incrementally with the admin's Entra refresh token, so ordinary
users' tokens never carry them. Least privilege for reading `appRoleAssignedTo` is to be confirmed
against the tenant before release.

### Getting users into Selva before they sign in

Without a background sync, three ways in, all delegated:

- **First sign-in.** Covers everyone assigned in Entra, with no admin action.
- **Picker.** "Add from Entra" on `/admin/users` searches the directory and creates the user with
  the link already in place, so they can be put on a project before their first sign-in.
- **"Refresh from Entra" on `/admin/directory`.** Reads the enterprise app's assignments with the
  admin's token, expands assigned groups (direct members: Entra app assignment doesn't nest),
  creates missing users, disables users no longer assigned, re-enables directory-disabled users
  who are back. This is the sync, run by a person instead of a timer.

### New users start in the default project

- **New-user defaults:** org role `member` plus one project with one role. Out of the box that is
  the `Default` project seeded at setup, as `viewer`. Admins change project and role on
  `/admin/directory`.
- **Applied once, at creation** (first sign-in, picker, refresh). Never reconciled afterwards, or an
  admin who removes someone from the default project would see it come back.

### Instance admin by app role or by hand

- **IT defines an app role `Selva.Admin`** in the app registration and assigns it to users or
  groups in the enterprise app. It arrives in the ID token's `roles` claim: no Graph call, no
  group-overage problem, works for guests.
- **Mapping:** app role value → platform permissions and optionally an org role. Default mapping:
  `Selva.Admin` → `instance_admin`. Editable on `/admin/directory`.
- **Both paths coexist.** A grant from an app role is recorded with its source. Losing the role
  removes only what the role granted. A permission an admin set by hand is never touched by the
  reconcile, even if the same user also holds the role. The person page labels role-sourced
  grants ("via Entra role Selva.Admin") so nobody tries to edit them by hand and wonders why they
  return.
- **The reconcile never removes the last `instance_admin`.** It logs a warning instead. The
  break-glass password admin is the other half of that guarantee.
- **Why app roles reach `instance_admin` at all:** whoever maintains the tenant's assignments
  already controls the company's identity. Withholding Selva admin from that person protects
  nothing.

### Reconcile is generic, the rules are the provider's

Two new optional capabilities on `IAuthProvider` in `@selvajs/platform`, named for what they do,
not for Entra, so a later Okta or Google provider can offer the same:

- **`directory`:** `searchUsers(actorId, query)`, `listAssignedUsers(actorId)`,
  `provisionUser(actorId, externalId)`. `actorId` because the call runs on that admin's delegated
  token. The UI asks "does the auth provider have a directory?" and never names Entra.
- **`provisioning`:** `desiredGrants(userId)` (from the latest `roles` claim and the role mapping),
  plus read/write of the grants previously applied by the provider (the provenance record).

The diff-and-apply step lives once in `@selvajs/server`: `reconcileProvisionedAccess(deps, userId)`.
It compares desired against previously applied grants, adds what's missing unless the user already
holds it by hand (then it isn't recorded as provider-owned), removes provider-owned grants no
longer desired, and enforces the last-admin rule. Selva groups ([groups](groups.md)) feed the
same engine as a second source of desired grants. It writes through the existing permission store
and `addOrgMember` / membership calls, so `rules.ts`, both data providers and Supabase RLS stay
unchanged. The OAuth callback and the session refresher call it. Route handlers only delegate.

### Linking users that already exist

Current users were created by email (and, behind oauth2-proxy, keyed by UPN). On first Entra
sign-in with no link yet:

- **Auto-link** to an existing Selva user only if that user has **no password and no link yet**,
  the email matches case-insensitively, and the token says the account is a tenant member (`acct`
  claim), not a guest. That is the "created by an admin by email" case, the one that needs linking.
- **Everything else is linked by an admin** on the person page ("Link to Entra user", picker).
  A password account is never taken over by an email match.

### Login and callback routes

`IOAuthAuth` as it stands cannot drive Entra: `exchangeOAuthCode(code)` has no PKCE verifier,
`state` or `redirect_uri`, and Entra demands an exact redirect URI match, while the current
callback adds a dynamic `redirectTo` and `selva_state`.

- **`IOAuthAuth` gains optional parameters,** backward compatible: `getOAuthAuthorizationUrl` takes
  `{ state, codeChallenge, redirectUri }`, `exchangeOAuthCode` takes `{ codeVerifier, redirectUri }`.
  Supabase ignores them.
- **New provider-neutral routes `/auth/oauth/start` and `/auth/oauth/callback`.** The PKCE verifier,
  `state` and the post-login `redirectTo` travel in the existing httpOnly `oauth_state` cookie, so
  the registered redirect URI is fixed: `https://<host>/auth/oauth/callback`. The callback runs the
  same tail as today: `bootstrapUserSession`, then `reconcileProvisionedAccess`, then cookies.
- **The Supabase routes stay** for Supabase deployments. Login and setup pages point the
  "Sign in with Microsoft" button at the new start route when the provider says so.
- **First admin** works through the existing bootstrap: `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` or the
  setup link, plus `Selva.Admin` once the role mapping exists.
- **The enterprise app's single sign-on mode stays Disabled** (or Linked, for a My Apps tile
  pointing at `/auth/oauth/start`). OIDC is configured on the app registration, not there.
  Header-based SSO through Entra Application Proxy would bring back the header trust this
  provider replaces.

### Migrating from header-auth

header-auth keeps its users in its own `header-allowlist.json` (UUID, UPN, email, display name,
disabled), and every Selva row (memberships, permissions, projects) points at that UUID. It
doesn't matter which proxy set the headers.

- **An admin-triggered import** on `/admin/directory` copies each allowlist entry into
  `auth-users.json` with the **same UUID** and no password. All memberships and permissions carry
  over untouched, including the existing `instance_admin`.
- **First Entra sign-in links the imported user** by the auto-link rule above (no password, no
  link, member account, UPN or email matches).
- **Conflicts are reported, never overwritten.** An email already present under a different UUID
  lands on a "link by hand" list.
- **`header-allowlist.json` is left as it is,** so switching `SELVA_AUTH_PROVIDER` back to `header`
  is a working rollback. Only users who first arrived through Entra are missing from it.
- **Reuse the app registration header-auth's proxy already uses.** Add the redirect URI
  `/auth/oauth/callback` next to the proxy's, and the enterprise app's existing user and group
  assignments carry over as the access gate.
- **A password admin must exist before the switch.** Without a second way in, a wrong Entra
  setting locks everyone out.
- **Try it on a parallel instance first:** its own build, port, `DATA_PATH` (a copy of the live
  data), keys and redirect URI, then run the import there before touching the live instance.

### What the provider stores

JSON under `DATA_PATH`, written through a queue like the header-auth allowlist:

- `entra-links.json`: `(tid, oid) → userId`, display name, kind (member/guest).
- `entra-tokens.json`: encrypted Entra refresh token per user, hashed Selva refresh tokens.
- `entra-config.json`: role mapping, new-user defaults.
- `entra-grants.json`: provider-owned grants per user, directory-disable flags.

All of it is personal data. `deleteUser` cascades into every file. The inventory in
[data-privacy](../../docs/self-hosting/concepts/data-privacy.md) gets these files. Logs carry
`userId`, `tid`/`oid` and event names, never tokens, claims or Graph payloads.

### Existing code this touches

| Where | Change |
| --- | --- |
| `@selvajs/platform` auth interface | Optional `IOAuthAuth` parameters, new `directory` and `provisioning` capabilities, conformance suites for both |
| `@selvajs/server` | `reconcileProvisionedAccess`; session refresher calls it after a successful refresh |
| `packages/selva` routes | `/auth/oauth/start`, `/auth/oauth/callback`; OAuth button href on login and setup |
| `packages/selva` admin UI | `/admin/directory` (connection status, role mapping, new-user defaults, Refresh from Entra); "Add from Entra" on People; link action and role-source labels on the person page |
| `providers.server.ts`, `settings.ts`, Vite `noExternal`, CLI provider lists | Register `entra` |
| `packages/selva/.env.example` | `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_TOKEN_KEY` |
| `docs/self-hosting/providers/` | New `entra.md`: app registration, redirect URI, scopes, admin consent, `Selva.Admin` role, assignment required |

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
- **Background sync with application permissions** (`GroupMember.Read.All`, `User.Read.All` as app
  permissions). Works on an internal-only instance, but gives Selva tenant-wide read with no user
  present. Session-refresh checks plus the admin-triggered refresh cover the need.
- **SCIM provisioning from Entra.** No Graph permissions at all and Entra disables on unassign,
  but the Entra provisioning service must reach Selva over the internet, and the target instance
  is internal only.
- **A stored admin token driving a timer.** Breaks when that admin leaves, goes 90 days idle or
  hits Conditional Access, silently.
- **Entra tokens in browser cookies.** Larger, longer-lived and more powerful than a Selva session,
  and Graph scopes would leak to the browser.
- **Email as identity or as an automatic link for password accounts.** Lets a renamed or recycled
  address take over an account.
- **Entra through Supabase's Azure OAuth.** Only for Supabase deployments, and GoTrue gives no Graph
  token, so no picker and no directory refresh.

## Open questions

- **Entra groups as the source of Selva groups** ([groups](groups.md)). At sign-in the provider
  reports which linked Entra groups the user is in, via `/me/checkMemberGroups` (`User.Read`
  suffices for the signed-in user). Unknown whether guests may call it.
- **Does unassignment actually fail the refresh-token redemption** with a distinguishable error,
  and which `AADSTS` codes mean "gone" versus "come back interactively"? To verify against the
  tenant; the disable rule depends on it.
- **oauth2-proxy replacement.** Parked: whether an instance behind the proxy can skip a second
  Entra prompt.
