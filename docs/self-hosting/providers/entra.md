---
title: Microsoft Entra ID
order: 4
published: true
description: 'Selva signs people in with Microsoft Entra ID itself, reads linked groups, and keeps a password admin as the way back in.'
---

# Microsoft Entra ID

`@selvajs/entra-provider` signs people in against your Entra tenant with OpenID Connect (authorization code with PKCE). No reverse proxy has to vouch for anyone: Selva checks the ID token itself. Unlike [header-auth](./header-auth-entra.md), the address Selva runs on can be reached without a proxy in front, and access follows Entra groups.

It is auth only and needs `SELVA_DATA_PROVIDER=local`. Identities live in local's `auth-users.json`, so password sign-in keeps working for the admin who has to fix a wrong Entra setting.

## What it does

- **Sign-in.** `/login` shows a Microsoft button. A session lasts 8 hours; after that the next page load goes back through Microsoft without a prompt, as long as the browser still has its Microsoft session. Opening `/login` by hand shows the password form instead.
- **Accounts.** The first sign-in creates a Selva user and links it to the Entra account by its object id, never by name. A tenant member whose sign-in name matches a passwordless, unlinked account (an import, or one an admin added) takes that account over. Guests and password accounts are never taken over.
- **Groups.** An admin links Entra groups on `/admin/directory`, then lets Selva groups follow them under Team → Groups. A Selva group grants an org role and project roles; whoever is in the Entra group gets them.
- **App roles.** The `roles` claim maps to platform permissions and org roles. Unless you change it, `Selva.Admin` makes an instance admin.
- **Refresh.** Each sign-in updates that person's groups. The **Refresh** button on `/admin/directory` reads every linked group, creates members who are missing, takes over renamed addresses, re-enables people who are back, and disables people who are in none of the linked groups any more.

## Before you switch: keep a way back in

Every instance needs a local **password admin** who is also owner of the org. If the client secret expires or the tenant setting is wrong, nobody gets in through Microsoft, and that account is the way back. `/admin/directory` warns when there is none.

On a fresh instance, `/setup` creates one. Coming from header-auth, `selva entra add-password-admin` does (below).

## Part 1: App registration

1. **App registrations → New registration**, single tenant. Copy the **Application (client) ID** and the **Directory (tenant) ID**.
2. **Authentication → Add a platform → Web.** Add one redirect URI per address people sign in on, exact, no trailing slash:
   ```
   https://[your-domain]/auth/oauth/callback
   ```
   For a local test, `http://localhost:<port>/auth/oauth/callback` works too.
3. **Certificates & secrets → New client secret.** Copy the value now; Entra shows it once. Note its expiry: sign-in stops working the day it passes.
4. **Token configuration → Add optional claim → ID → `acct`.** It tells members (`0`) from guests (`1`). Without it Selva treats everyone as a guest, and guests are never linked to an existing account.
5. **API permissions → Microsoft Graph → Delegated:** `User.Read` for sign-in, and for `/admin/directory` `GroupMember.ReadBasic.All`, `User.ReadBasic.All` and `Group.ReadBasic.All`. Grant admin consent. Selva asks for the directory scopes only when an admin opens the directory page, and keeps the token in memory only.
6. **App roles** (optional): create `Selva.Admin` (allowed member types: users/groups) and assign it in the enterprise application to whoever should be instance admin.

Selva stores no Entra refresh token and asks for no `offline_access`.

## Part 2: Settings

| Variable              | What                                                               |
| --------------------- | ------------------------------------------------------------------ |
| `SELVA_AUTH_PROVIDER` | `entra`                                                            |
| `SELVA_DATA_PROVIDER` | `local` (required)                                                 |
| `ENTRA_TENANT_ID`     | Directory (tenant) ID                                              |
| `ENTRA_CLIENT_ID`     | Application (client) ID                                            |
| `ENTRA_CLIENT_SECRET` | The client secret. `selva doctor` never prints it.                 |
| `ENTRA_ORIGINS`       | Every address people sign in on, comma-separated. Empty: `ORIGIN`. |

[`packages/selva/.env.example`](https://github.com/VektorNode/selva/blob/main/packages/selva/.env.example) documents each one.

**One address:** set `ORIGIN` and leave `ENTRA_ORIGINS` empty.

**Two addresses** (say an Application Proxy URL outside and an internal name inside): list both in `ENTRA_ORIGINS`, leave `ORIGIN` unset, and set `PROTOCOL_HEADER` and `HOST_HEADER` so Selva sees the address the browser used. Your reverse proxy must set those headers itself and overwrite whatever the client sent. Selva refuses a sign-in from an address not in the list before it ever reaches Microsoft.

Selva refuses to start when `entra-links.json` belongs to another tenant: its links name other people.

## Part 3: Directory access

1. Sign in as an admin with `manage_instance_users` and open **Admin → Directory**.
2. **Grant directory access.** Microsoft asks for the Graph permissions from Part 1 and sends you back. The token lives in memory, so after a restart Selva asks again.
3. **Link groups.** Search, link. Then in **Team → Groups**, create a Selva group, pick the Entra group it follows, and give it an org role and projects.
4. **New users** (instance admin only): the org and project a newly created person lands in. Under single tenancy, until anyone saves a choice, Selva puts new people into the project with the slug `default` as viewer.
5. **App roles** (instance admin only): what each Entra app role grants. An app role can never make someone owner.
6. **Refresh.** Run it after changing groups in Entra. The result stays on the page with counts, address conflicts and people it held back.

Refresh never disables:

- anyone while a linked group could not be read;
- the last instance admin, or the only owner of an org: they are listed as held back;
- anyone when no group is linked at all.

A disable by an admin in Selva always wins: neither a refresh nor a sign-in lifts it. A disable by the directory is lifted as soon as the person is back in a linked group.

## Moving from header-auth

Run this with the instance **stopped**, before `SELVA_AUTH_PROVIDER` changes. After the switch nobody could reach an admin page: `auth-users.json` would be empty, and a Microsoft sign-in would create a new user with no rights. Stopped, because the running process loads these files once and writes its own copy back. Both commands refuse when the instance still answers on `PORT`, and when the data provider isn't `local`.

```bash
selva stop
# Set ENTRA_TENANT_ID in .env first: the import writes entra-links.json for that tenant.
selva entra import-header-auth
selva entra add-password-admin admin@corp.com      # asks for the password twice
# Add the remaining ENTRA_* settings, set SELVA_AUTH_PROVIDER=entra
selva start
```

`import-header-auth` copies each user from `header-allowlist.json` into `auth-users.json` **under the same id**, with no password. Every membership and permission keeps pointing at them. Their first Microsoft sign-in links them by their UPN. A user disabled in header-auth comes over disabled, as an admin disable.

It prints what it imported and every conflict: an address that already belongs to another account, or an entry with neither UPN nor email. `/admin/directory` lists the same conflicts. Fix the allowlist or delete the stale account, then run the command again; it skips whoever is already there.

`add-password-admin` creates a password account with `instance_admin` that owns the org. With several orgs, name one with `--org <id>`. It never prints the password.

`header-allowlist.json` is read, never written. Switching `SELVA_AUTH_PROVIDER` back to `header` is a working rollback; people who first arrived through Entra are missing from the allowlist.

Try it on a copy first: its own directory, port, `DATA_PATH` (a copy of the live data) and keys.

## Day-2

- **Client secret expiry.** Rotate it in Entra before it runs out, put the new value in `.env`, restart.
- **Someone left.** Remove them from the Entra group and run Refresh, or disable them in Selva right away. Their session ends at the latest after 8 hours; a disabled user is refused at the next request.
- **Entra is broken.** Open `/login` and sign in with the password admin.

## Troubleshooting

| Symptom                                                   | Cause                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Microsoft shows `AADSTS50011` (redirect URI mismatch)     | The address's `/auth/oauth/callback` is not registered, or differs in scheme or host. |
| `/auth/oauth/start` answers 400                           | The address the browser used is not in `ENTRA_ORIGINS` (or `ORIGIN`).                 |
| `/login` says the sign-in was refused                     | The person cancelled at Microsoft, or Microsoft refused the consent.                  |
| `/login` says the sign-in failed                          | Wrong secret or client ID, or an expired secret. Check the server log.                |
| `/login` says the account is disabled                     | An admin, or the directory, disabled the user in Selva.                               |
| Selva won't start: `entra-links.json belongs to tenant …` | `ENTRA_TENANT_ID` changed. Move the file away only if you really mean to start over.  |
| A new person gets an account but no rights                | No linked group grants them anything and no new-user default is saved.                |

## Data

Entra adds two files under `DATA_PATH`: `entra-links.json` (Entra account → Selva user, member or guest, whether a disable came from the directory, the last `roles` claim) and `entra-config.json` (linked groups, app role mapping, new-user defaults, last refresh and import). No Entra token is ever written to disk. See [data privacy](../concepts/data-privacy.md).

## Next

- [Choosing a provider](./overview.md) · [Local](./local.md) · [Header-auth & Entra](./header-auth-entra.md)
- [Permissions & Organizations](../concepts/permissions.md)
