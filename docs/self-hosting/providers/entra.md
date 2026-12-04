---
title: Microsoft Entra ID
order: 4
published: true
description: 'Selva signs people in with Microsoft Entra ID itself, reads linked groups, and keeps a password admin as the way back in, switched off until needed.'
---

# Microsoft Entra ID

`@selvajs/entra-provider` signs people in against your Entra tenant with OpenID Connect (authorization code with PKCE). No reverse proxy has to vouch for anyone: Selva checks the ID token itself. Unlike [header-auth](./header-auth-entra.md), the address Selva runs on can be reached without a proxy in front, and access follows Entra groups.

It is auth only and needs `SELVA_DATA_PROVIDER=local`. Identities live in local's `auth-users.json`. A password admin can exist next to the Microsoft accounts, but signs in only while the operator turns password sign-in on.

## What it does

- **Sign-in.** `/login` shows a Microsoft button. A session lasts 8 hours; after that the next page load goes back through Microsoft without a prompt, as long as the browser still has its Microsoft session. There is no password form unless `ENTRA_PASSWORD_LOGIN` is on.
- **Accounts.** The first sign-in creates a Selva user and links it to the Entra account by its object id, never by name. A tenant member whose sign-in name matches a passwordless, unlinked account (an import, or one an admin added) takes that account over. Guests and password accounts are never taken over.
- **No invites.** The directory decides who has an account, so Selva sends no invites and opens none made before the switch. Admins can still revoke old ones under Team → Members.
- **Groups.** An admin links Entra groups on `/admin/directory`, then lets Selva groups follow them under Team → Groups. A Selva group grants an org role and project roles; whoever is in the Entra group gets them.
- **App roles.** The `roles` claim maps to platform permissions and org roles. Unless you change it, `Selva.Admin` makes an instance admin.
- **Refresh.** Each sign-in updates that person's groups. The **Refresh** button on `/admin/directory` reads every linked group, creates members who are missing, takes over renamed addresses, re-enables people who are back, and disables people who are in none of the linked groups any more.

## The way back in

If the client secret expires or the tenant setting is wrong, nobody gets in through Microsoft. The way back is a local **password admin**, created with `selva entra add-password-admin` (below). It signs in only while password sign-in is on:

```bash
ENTRA_PASSWORD_LOGIN=true   # in .env, then restart; also accepts 1 or yes
```

Leave it unset the rest of the time. Then `/login` shows only the Microsoft button, and a password admin's open session ends at its next request. Only the CLI creates password accounts: not `/setup`, not invites, not `/admin/users`. A password on an account that is linked to Entra never works.

`/admin/directory` warns while password sign-in is on, and when no enabled instance admin is linked to Entra. Before you deploy with the switch off, make sure at least one person holds `instance_admin` and has signed in with Microsoft once.

On a fresh instance, `/setup` signs the first admin in with Microsoft and the setup token.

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
6. **App roles** (optional): create `Selva.Admin` (allowed member types: users/groups) and assign it in the enterprise application to whoever should be instance admin. Anyone who may assign app roles on this application in Entra (its owners, an Application Administrator) can then make instance admins.
7. **Enterprise applications → your app → Properties → Assignment required = Yes**, then under **Users and groups** assign the groups whose members may use Selva. This is the gate. Selva admits every account that presents a valid ID token from your tenant, guests included, and gives a new one the new-user defaults. Without assignment, removing someone from a group doesn't keep them out.

For browser sign-in, Selva asks for no `offline_access` and keeps no Entra refresh token. MCP clients and the Grasshopper plugin do get one, sealed, to hold themselves (Part 4).

## Part 2: Settings

| Variable               | What                                                               |
| ---------------------- | ------------------------------------------------------------------ |
| `SELVA_AUTH_PROVIDER`  | `entra`                                                            |
| `SELVA_DATA_PROVIDER`  | `local` (required)                                                 |
| `ENTRA_TENANT_ID`      | Directory (tenant) ID                                              |
| `ENTRA_CLIENT_ID`      | Application (client) ID                                            |
| `ENTRA_CLIENT_SECRET`  | The client secret. `selva doctor` never prints it.                 |
| `ENTRA_ORIGINS`        | Every address people sign in on, comma-separated. Empty: `ORIGIN`. |
| `ENTRA_API_IDENTIFIER` | Optional, Part 4. The Application ID URI. Empty: the client ID.    |

[`packages/selva/.env.example`](https://github.com/VektorNode/selva/blob/main/packages/selva/.env.example) documents each one.

**One address:** set `ORIGIN` and leave `ENTRA_ORIGINS` empty.

**Two addresses** (say an Application Proxy URL outside and an internal name inside): list both in `ENTRA_ORIGINS`, leave `ORIGIN` unset, and set `PROTOCOL_HEADER` and `HOST_HEADER` so Selva sees the address the browser used. Your reverse proxy must set those headers itself and overwrite whatever the client sent. Selva refuses a sign-in from an address not in the list before it ever reaches Microsoft.

**Behind a reverse proxy**, also set `ADDRESS_HEADER` and `XFF_DEPTH` ([Reverse proxy](../deployment/reverse-proxy.md)). Without them every request comes from the proxy's address, and the token endpoint MCP clients and the plugin renew through has one rate limit for all of them: one noisy client blocks everyone's renewal. Behind Application Proxy, all outside traffic still arrives from the connector's address.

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

## Part 4: MCP clients and Grasshopper

Under Entra, Claude and the Grasshopper plugin sign in with Microsoft too. They still connect to Selva (`https://[your-domain]/mcp`, or the plugin's Selva address); Selva does the round trip to Microsoft and hands the client Microsoft's access token. Selva API keys are off: the Team → API tokens page is hidden, nobody can mint one, and an existing key is refused with 403. It is not revoked, so switching back to another provider brings it back.

1. **Expose an API → Application ID URI → Add**, keep the default `api://<client-id>`. Then **Add a scope** twice: `Selva.Mcp` and `Selva.Grasshopper`, who can consent: admins and users.
2. **API permissions → Microsoft Graph → Delegated:** add `offline_access`, and **Add a permission → My APIs →** this app → `Selva.Mcp` and `Selva.Grasshopper`. Grant admin consent, so nobody sees a consent prompt.
3. **App roles** (optional): `Selva.McpUser` and `Selva.GrasshopperUser`. By default they map to **MCP allowed** and **Grasshopper allowed** under **Admin → Directory → App roles**. An admin can also tick either option on a user by hand.

Who may connect:

- Only accounts that signed in with Microsoft. A password account gets "Connecting an app needs a Microsoft sign-in".
- Only with the option, MCP allowed or Grasshopper allowed, or as instance admin. Selva checks it after the round trip to Microsoft, with the app roles of that sign-in, so a role assigned a minute ago already counts. Without it, the client gets `access_denied` naming the option to ask for.
- An MCP token works on `/mcp` and `/api/v1`, a Grasshopper token on `/api/v1` only. Either reaches the person's first organization, with what the client kind may do: read, solve and change for MCP; read, upload and create projects for Grasshopper.

The client renews its token about every hour through Selva. Each renewal reads the app roles and, for people who came through a linked group, the groups again, so a withdrawn role or a removed group member is out within the hour. Taking the option away stops the next request.

Selva keeps the tokens it handed out in memory only. After a restart every client gets one 401 and renews without a prompt. Every connected client appears in the audit log as `oauth.client_authorized`.

Set `ENTRA_API_IDENTIFIER` to the Application ID URI only when Microsoft refuses the scope with `AADSTS500011` or `AADSTS70011`: Selva asks for `<client-id>/Selva.Mcp` by default.

### Behind Application Proxy

Selva doesn't depend on Application Proxy, but Microsoft's pre-authentication can't stand in front of a client that brings its own token. Publish these paths as passthrough apps, the rest pre-authenticated:

- `/mcp`, `/oauth/` and `/.well-known/` for MCP clients;
- `/api/v1/` too, for the Grasshopper plugin. Pre-authentication answers it with a redirect, which the plugin reports as "Selva answered with a redirect".

Passthrough puts these paths on the internet without pre-authentication. If you won't do that, point MCP clients and the plugin at an internal URL that doesn't go through Application Proxy, set up as the second address under **Two addresses** above. Through the proxy URL, an MCP client fails with an HTML response where it expects JSON.

Application Proxy ends a request after 85 seconds, 180 with the long timeout. An MCP call that waits on a slow solve has to finish inside that. Add the scopes and Graph permissions beside what Application Proxy put on the app registration, and edit or remove nothing it set: Microsoft warns that this breaks pre-authentication.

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

`add-password-admin` creates a password account with `instance_admin` that owns the org. With several orgs, name one with `--org <id>`. It never prints the password. The account signs in only while `ENTRA_PASSWORD_LOGIN` is on.

`header-allowlist.json` is read, never written. Switching `SELVA_AUTH_PROVIDER` back to `header` is a working rollback; people who first arrived through Entra are missing from the allowlist.

Try it on a copy first: its own directory, port, `DATA_PATH` (a copy of the live data) and keys.

## Day-2

- **Client secret expiry.** Rotate it in Entra before it runs out, put the new value in `.env`, restart.
- **Someone left.** Remove them from the Entra group and run Refresh, or disable them in Selva right away. With assignment required (Part 1), Microsoft refuses their next sign-in, so their session ends at the latest after 8 hours; a disabled user is refused at the next request.
- **App role taken away.** Removing `Selva.Admin` in Entra takes effect at the person's next sign-in, up to 8 hours later, and for MCP clients and the plugin at their next token renewal, within about an hour. To act at once, take the permission away in Selva as well.
- **Entra is broken.** Set `ENTRA_PASSWORD_LOGIN=true` and restart, sign in at `/login` with the password admin, fix the setting, then unset it and restart again.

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
| Claude or the plugin gets `access_denied` right away      | The person lacks the option, or signed in at Microsoft with another account.          |
| Microsoft shows `AADSTS65001` (consent required)          | Admin consent for `Selva.Mcp`, `Selva.Grasshopper` or `offline_access` is missing.    |
| Microsoft shows `AADSTS50105`                             | The person isn't assigned to the enterprise application.                              |
| A connected client gets 403 "Ask an admin"                | The option was taken away. Signing in again won't help.                               |

## Data

Entra adds two files under `DATA_PATH`: `entra-links.json` (Entra account → Selva user, member or guest, whether a disable came from the directory, the last `roles` claim) and `entra-config.json` (linked groups, app role mapping, new-user defaults, last refresh and import). No Entra token is ever written to disk: the tokens handed to MCP clients and the plugin stay with them, and Selva only remembers in memory which ones it issued. See [data privacy](../concepts/data-privacy.md).

## Next

- [Entra ID for users](./entra-users.md): a page to hand to the people who use the instance
- [Choosing a provider](./overview.md) · [Local](./local.md) · [Header-auth & Entra](./header-auth-entra.md)
- [Permissions & Organizations](../concepts/permissions.md)
