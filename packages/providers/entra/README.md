# @selvajs/entra-provider

Sign-in with Microsoft Entra ID for Selva: OpenID Connect against the tenant, a delegated Graph directory for `/admin/directory`, and app-role provisioning. Auth only; pair it with [`@selvajs/local-provider`](../local/README.md) data and storage.

It wraps `LocalAuthProvider`. Identities and password hashes stay in local's `auth-users.json`, sessions are local's 8-hour HMAC tokens, and password sign-in keeps working for the admin who has to fix a wrong Entra setting. This package adds the Entra side next to those files.

**Operator setup (app registration, env vars, moving from header-auth):** [docs/self-hosting/providers/entra.md](../../../docs/self-hosting/providers/entra.md).

---

## Usage

```ts
import { defineConfig } from '@selvajs/platform';
import { LocalDataProvider, LocalStorageProvider } from '@selvajs/local-provider';
import { EntraAuthProvider } from '@selvajs/entra-provider';

export default defineConfig((env) => ({
	auth: EntraAuthProvider.fromEnv(env),
	data: LocalDataProvider.fromEnv(env),
	storage: LocalStorageProvider.fromEnv(env)
}));
```

The Selva app already wires this for `SELVA_AUTH_PROVIDER=entra`. `fromEnv` reads `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_ORIGINS` (else `ORIGIN`), `DATA_PATH` and `SELVA_HMAC_KEY`, and builds one redirect URI per origin.

## Entry points

| Import                            | What                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `@selvajs/entra-provider`         | `EntraAuthProvider`, `EntraDirectory`, `EntraProvisioning`, the stores, `callbackUrls`    |
| `@selvajs/entra-provider/config`  | `ENTRA_SETTINGS`, the provider's slice of the config manifest                             |
| `@selvajs/entra-provider/migrate` | `importHeaderAllowlist` and the stores it needs, for `selva entra import-header-auth`     |
| `@selvajs/entra-provider/testing` | `FakeEntra`, a fake tenant as a `fetch`: the unit tests and `pnpm sandbox entra` share it |

`/migrate` stays separate so the CLI bundle carries the stores without the OIDC client.

`ENTRA_DEV_AUTHORITY` points the provider at a fake tenant on this machine instead of Microsoft: sign-in at its origin, Graph under `/graph/v1.0`. Only loopback and `host.docker.internal` are accepted; anything else stops the boot.

## What the provider exposes

- **`oauth`** (`IOAuthAuth`): one provider, `azure`. The caller supplies state, nonce, PKCE challenge and the redirect URI; the provider refuses a redirect URI it wasn't configured with (`ProviderError` 400). The exchange checks issuer, tenant, audience, nonce and expiry of the ID token, then resolves the account.
- **`directory`** (`IDirectory`): linked groups, group and user search, member lists, provisioning a person by hand, address follow-up, the last refresh and import. Graph calls need the admin's delegated token from a `purpose=directory` round trip; without one they answer `token_required`.
- **`provisioning`** (`IProvisioning`): turns the stored `roles` claim into platform permissions and org roles through the role mapping. Default mapping: `Selva.Admin` → `instance_admin`.
- **`passwordAuth`**: absent unless `passwordLogin` (`ENTRA_PASSWORD_LOGIN`) is on. Then local's sign-in for accounts with no Entra link; `createUserWithPassword` refuses (`ProviderError` 403), because only the CLI creates password accounts. With it off, `verifyToken` refuses sessions of unlinked accounts.
- **`allowsInvites`**: `false`. The directory decides who has an account.

The rules that use these (sign-in completion, reconcile, refresh, the directory admin cores) live in `@selvajs/server/provisioning`, not here: they work for any provider that implements the same interfaces.

## Account resolution

Identity is the Entra object id (`oid`), never a name. On the first sign-in of an account:

1. A link for the `oid` exists → that user.
2. A **member** (`acct` claim `0`) whose UPN matches a pending import entry → the imported user.
3. A member whose UPN matches a passwordless, unlinked account → that account.
4. Otherwise a new passwordless user.

Guests, and accounts without an `acct` claim, never take over an existing account. Password accounts are never taken over. Resolution runs one account at a time per `oid`, so two simultaneous first sign-ins create one user.

## Tokens

No Entra token is written to disk and none is refreshed: there is no `offline_access`. The sign-in's Graph token answers one `/me/memberOf` and is dropped. An admin's directory token sits in process memory until it expires or the process restarts.

## On-disk layout

```
$DATA_PATH/
├── auth-users.json      # local's: identities, password hashes
├── entra-links.json     # oid → userId, member/guest, managed, disabledByDirectory, last roles claim,
│                        # pending UPN matches from the header-auth import; one tenant per file
└── entra-config.json    # linked groups, role mapping, new-user defaults, last refresh and import
```

`fromEnv` refuses to start when `entra-links.json` names another tenant. Erasing a user removes their link and pending entry and writes `deleted` over their id where they acted.

## Tests

```bash
pnpm --filter @selvajs/entra-provider test
```

`src/__tests__/fake-entra.ts` is a fake tenant (token endpoint, signed ID tokens, Graph) for the round trips; the conformance suites from `@selvajs/platform/testing` run against the real provider.
