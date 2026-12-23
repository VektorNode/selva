# No local accounts under Entra

When the auth provider is `entra`, every person comes from the directory. Two doors still create or
admit accounts that Entra doesn't govern:

- **Invites.** Entra passes local's `passwordAuth` through, so `/accept-invite` creates a password
  account. Entra's MFA, Conditional Access and offboarding never apply to it, and the directory
  refresh never disables it. An invite addressed to a real member's UPN also takes that address, so
  the member's own Microsoft sign-in fails with `email_taken`.
- **Password sign-in.** `/login` accepts any account with a password, all the time.

This plan closes both. It changes an earlier decision ([entra-provider](entra-provider.md),
"always a password admin as the way back in"). The password admin stays possible, but it signs in
only while the operator turns it on.

## Goal

With `SELVA_AUTH_PROVIDER=entra`:

1. **No invites.** Nobody can create, resend or accept one. Team → Members shows no invite form.
   Old open invites are refused when opened and can still be revoked from the list.
2. **No password sign-in by default.** `/login` shows only the Microsoft button. The login action
   refuses passwords. Sessions of accounts that aren't linked to Entra are refused, so turning
   the switch off takes effect at the next request, not 8 hours later.
3. **Break-glass by switch.** `ENTRA_PASSWORD_LOGIN=true` (also `1`, `yes`) turns password sign-in
   on for accounts that have a password and no Entra link. That is in practice the password admin
   from `selva entra add-password-admin`. Turning it on needs the host (edit `.env`, restart), which
   is the point.
4. **No new password accounts through the web.** Not through invites (1), not through `/setup` (it
   uses the Microsoft sign-in with the setup token, as it already can), not through
   `/admin/users`. Only the CLI creates them, with the instance stopped.

Out of scope: removing existing password accounts. A warning lists how many there are; deleting is
the admin's call.

## Design

The rule lives in the Entra provider, so the app keeps asking only generic questions. Upstream
code changes in four places, each small and each a capability any provider could use.

### Platform: one optional field (upstream file)

`packages/platform/src/auth/interface.ts`, `IAuthProvider`:

```ts
/**
 * False when the provider owns who has an account (a directory), so invites don't apply.
 * Undefined means true.
 */
readonly allowsInvites?: boolean;
```

### Invites: refuse when the provider says no (upstream files)

- `packages/server/src/handlers/invites.ts`, `createInvite` and `resendInvite`: refuse with
  409 `INVITES_DISABLED` when `allowsInvites === false`. `listInvites` and `revokeInvite` stay, so
  old invites can be cleaned up. How a handler reaches the provider: check the `ApiHandler` deps. If
  the provider isn't there, pass `allowsInvites` in through the handler deps, as other provider facts
  are passed.
- `packages/selva/src/routes/accept-invite/+page.server.ts`: `load` returns
  `{ ok: false, reason: 'Invitations are not used on this instance. Sign in with your organisation account.' }`.
  The action answers 410. Both check before reading the token, so nothing about the invite leaks.
- `packages/selva/src/routes/team/members/+page.server.ts` (and its page): pass `allowsInvites`
  and hide the invite form and the resend button when it is false.

### Entra provider (our files)

`packages/providers/entra/src/EntraAuthProvider.ts`:

- `fromEnv` reads `ENTRA_PASSWORD_LOGIN` (true/1/yes, else false) into
  `config.passwordLogin`.
- `readonly allowsInvites = false`.
- `passwordAuth` becomes optional:
  - off: `undefined`. The login page then hides the form (`hasPasswordAuth`), the action answers
    501, `/setup` offers only Microsoft, and Team → Members stops saying the invitee sets a password.
  - on: a narrow wrapper around local's. `verifyLogin` delegates, then refuses (as
    `invalid_credentials`) any account that has an Entra link. `createUserWithPassword` throws a
    `ProviderError` 403 ("Password accounts are created with `selva entra add-password-admin`"). No
    `registerUser`.
- `verifyToken`: when password sign-in is off, a session whose user has no Entra link returns
  `null`. Entra users are always linked once they have a session (the callback links before it
  mints), so this hits only password accounts.
- At startup with the switch on, log one warning with the number of password accounts (count only,
  no addresses).

`packages/server/src/provisioning/directory-admin.ts` (ours): replace the warning `no_password_admin` with:

- off: none. Add an info line "Password sign-in is off" in the directory page.
- on: `password_login_on` with the account count, so nobody forgets to switch it off again.

The `/admin/directory` page (`+page.svelte`, ours) renders the new codes.

`packages/cli/src/commands/entra.js`, `add-password-admin`: after creating the account, print
"Password sign-in is off on this instance; set ENTRA_PASSWORD_LOGIN=true and restart to use it."
when the env says so.

`/admin/users` "add person": Entra has `createUser(email)` (no password). With `passwordAuth` gone,
the page offers email-only accounts that link at their first Microsoft sign-in. That is what we want,
nothing to change. Check it in the hand test.

### Settings and docs

- `packages/selva/.env.example`, Entra block: `ENTRA_PASSWORD_LOGIN`. Empty or false means
  Microsoft only. True means the password admin can sign in.
- `docs/self-hosting/providers/entra.md`:
  - "Before you switch" becomes "The way back in": the password admin exists, signs in only with
    the switch on, and is created by the CLI.
  - Day-2 "Entra is broken": set `ENTRA_PASSWORD_LOGIN=true`, restart, sign in at `/login`, fix,
    unset, restart.
  - "What it does": Sign-in no longer says that opening `/login` by hand shows the password form.
- `docs/self-hosting/providers/entra-users.md`: invites don't exist; ask an admin to add you to the
  group.

## Order of work

1. Platform field + invite refusal (upstream files), with tests for a provider with
   `allowsInvites: false` and for one without the field (unchanged).
2. Entra provider: switch, wrapper, `verifyToken` gate, warning. Tests in `entra-provider.test.ts`.
3. Directory warning + page, CLI hint, `.env.example`, docs.
4. Hand test on a test instance, see below.

One commit per step.

## Tests

- `createInvite`/`resendInvite` with a provider that has `allowsInvites: false` → 409; `listInvites`,
  `revokeInvite` still work. Without the field → as today.
- `accept-invite` load and action under Entra → refused, no account created, no token lookup.
- Entra, switch off: `passwordAuth` is undefined; `verifyToken` of a password account's session is
  `null`; an Entra-linked user's session still verifies.
- Entra, switch on: password admin signs in; an Entra-linked account with a hash (constructed in the
  test) is refused; `createUserWithPassword` throws 403.
- `/login` load under Entra with the switch off → `hasPasswordAuth: false`.
- Directory warnings: off → no `password_login_on`; on → `password_login_on` with the count.

## Rollout on an existing Entra instance

1. Before deploying: make sure at least one **Entra-linked** account holds `instance_admin`. With
   the switch off, the password admin can't sign in. The startup log should say so when no linked
   instance admin exists.
2. Deploy without `ENTRA_PASSWORD_LOGIN`. The password admin's open session ends at the next request.
3. Revoke open invites under Team → Members.
4. Test the break-glass once: set the switch, restart, sign in with the password admin, unset,
   restart.

## How far it reaches into upstream code

Upstream files, each with a small additive change:

- `interface.ts`: one optional field.
- `invites.ts`: one guard in two handlers.
- `accept-invite/+page.server.ts`: one early return in `load` and in the action.
- `team/members` (`+page.server.ts`, `+page.svelte`): pass a boolean and hide the invite button.
- Admin → People shows the same invite panel: `orgPeople.server.ts`, `admin/users/+page.svelte`,
  and `InvitesPanel.svelte` (optional `allowsInvites` prop, default true, hides form and resend).

Providers that don't set the field behave exactly as before.

## As built

Deviations from the design above:

- The invite guard answers 409 with the existing `CONFLICT` code, not a new `INVITES_DISABLED`:
  a new code would touch `errors.ts` and the OpenAPI enum as well.
- `ENTRA_PASSWORD_LOGIN` is also a `bool` setting in the Entra config manifest, so the config
  report shows it. The provider reads `true`, `1` and `yes`; the manifest also accepts `on`.
- The startup check for a linked instance admin lives on `/admin/directory` instead of the log:
  the provider has no permission store. `no_directory_admin` warns when no enabled,
  Entra-linked account holds `instance_admin`. `password_login_on` carries the count, and the
  overview has a `passwordSignIn` flag for the info line.
- The break-glass wrapper checks the Entra link before local's `verifyLogin`, so a refused
  attempt never stamps `lastLoginAt`.
- The Entra conformance suite runs the core cases with the switch off, and the password cases
  with it on through a facade whose `createUserWithPassword` writes the store as the CLI does.
- With the switch on, `/admin/users` offers no "add person" (the page offers email-only accounts
  only to providers without `passwordAuth`). Acceptable for the break-glass window. Everything else is in our Entra
  package, our provisioning cores, our directory page, the CLI's Entra command and our docs.

Related: [entra-provider](entra-provider.md), [entra-tokens](entra-tokens.md),
[spec entra-and-groups](../specs/entra-and-groups.md).
