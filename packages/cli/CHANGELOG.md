# @selvajs/cli

## 4.23.0

### Patch Changes

- bbd07af: Generate the Entra CLI bundle during packaging so migration and recovery commands ship with the bundle built from the release source.
- 140b1b5: The pinned pm2 moves from 7.1.2 to 7.1.4, which picks up its latest dependency and bug fixes. `npm run update` installs it and swaps the running daemon. Under systemd the in-app update can't swap it: run `npx pm2 update` from a shell afterwards.
- 121b77b: Tell operators to run `npx supabase db push --linked`. From Supabase CLI 3 a bare `db push` migrates the local stack and leaves the hosted project untouched. `--linked` targets the hosted project on versions 2 and 3.

## 4.23.0-beta.6

### Patch Changes

- 140b1b5: The pinned pm2 moves from 7.1.2 to 7.1.4, which picks up its latest dependency and bug fixes. `npm run update` installs it and swaps the running daemon. Under systemd the in-app update can't swap it: run `npx pm2 update` from a shell afterwards.

## 4.23.0-beta.5

No changes in this release.

## 4.23.0-beta.4

No changes in this release.

## 4.23.0-beta.3

No changes in this release.

## 4.23.0-beta.2

### Patch Changes

- bbd07af: Generate the Entra CLI bundle during packaging so migration and recovery commands ship with the bundle built from the release source.
- 121b77b: Tell operators to run `npx supabase db push --linked`. From Supabase CLI 3 a bare `db push` migrates the local stack and leaves the hosted project untouched. `--linked` targets the hosted project on versions 2 and 3.

## 4.23.0-beta.1

No changes in this release.

## 4.23.0-beta.0

No changes in this release.

## 4.22.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.
- 5329552: `selva update --channel beta|stable` switches the release channel from a shell, writing the same file the admin page's switch does, then updates.

  The admin page says when the channel's release is older than the installed one, instead of offering it as an available update.

### Patch Changes

- fc4b912: `.env` edits no longer lose or change values. A value holding both `'` and a literal `\n` was written in double quotes, where Node turns `\n` into a newline. `config set`, `keys rotate`, `init` and `migrate` now read the result back the way the app does and refuse an edit that would change any other key: a line like `SMTP_PASSWORD= ` (spaces only) made Node read the next line as its value. Two backups written in the same second no longer share a name, so `migrate --undo` right after a migrate restores the original. `keys rotate` no longer writes over edits made while its prompt was open. `config set KEY=a b` without quotes is refused instead of storing `a`.

  `npx @selvajs/cli <dir> --force` over an existing deployment keeps its `SELVA_HMAC_KEY`, `SELVA_AT_REST_KEY` and other settings and backs up `.env` first. It used to generate new keys, which made encrypted data unreadable. `.env` is written before `npm install`, so a failed install loses no answers. The scaffolded `.gitignore` ignores `.env` backups, which hold the keys. Inputs are trimmed and checked up front: `ORIGIN` and `SUPABASE_URL` must be http(s), and a newline is refused naming the key. Ctrl-C exits 130, and without a terminal the scaffolder asks for `--yes` instead of dying mid-prompt. `config`, `setup-url`, `setup-proxy`, `entra`, `-h` and `-v` are no longer taken as a directory name.

  `selva update` rolls the dependency tree back when `npm install` fails, as its help said. It stops nothing when npm cannot say which version the channel is, shows npm's error, and stops waiting at once on an error that waiting won't fix. A Ctrl-C or dropped ssh session while the app is stopped restarts it. An app missing from the pm2 daemon is started from `ecosystem.config.cjs`. `start`, `stop`, `restart` and `update` refuse when pm2's process list cannot be read, rather than act on another install's app by name. A pm2 killed by a signal no longer counts as success. On Windows a deployment path with spaces works.

  `selva setup-proxy` backs up an existing Caddyfile under a timestamped name and asks before replacing one it did not write. It uses `PORT` from `.env`, refuses IP addresses and an invalid ACME email, removes a rejected config, and exits non-zero on failure.

  `selva doctor` reports `ORIGIN=host:3000`, an unset `DATA_PATH` and a rejected Supabase service-role key as failures, accepts `BODY_SIZE_LIMIT=Infinity`, and no longer hangs on a stalled Supabase response or a wedged pm2. `doctor --fix` restores an interrupted migration's `node_modules` instead of deleting the only copy, and prunes only Selva's own backups, keeping the newest of each file. `migrate --dry-run --undo` writes nothing, and `migrate` keeps a newer pm2 pin and a `beta` pin on its channel.

  An unknown flag is refused instead of ignored: `migrate --dry` used to migrate for real, and `keys rotate hmac --leak` did a routine rotation that left a leaked key valid.

## 4.22.0-beta.9

No changes in this release.

## 4.22.0-beta.8

No changes in this release.

## 4.22.0-beta.7

No changes in this release.

## 4.22.0-beta.6

No changes in this release.

## 4.22.0-beta.5

No changes in this release.

## 4.22.0-beta.4

### Minor Changes

- fc4b912: `selva update --channel beta|stable` switches the release channel from a shell, writing the same file the admin page's switch does, then updates.

  The admin page says when the channel's release is older than the installed one, instead of offering it as an available update.

### Patch Changes

- fc4b912: `.env` edits no longer lose or change values. A value holding both `'` and a literal `\n` was written in double quotes, where Node turns `\n` into a newline. `config set`, `keys rotate`, `init` and `migrate` now read the result back the way the app does and refuse an edit that would change any other key: a line like `SMTP_PASSWORD= ` (spaces only) made Node read the next line as its value. Two backups written in the same second no longer share a name, so `migrate --undo` right after a migrate restores the original. `keys rotate` no longer writes over edits made while its prompt was open. `config set KEY=a b` without quotes is refused instead of storing `a`.

  `npx @selvajs/cli <dir> --force` over an existing deployment keeps its `SELVA_HMAC_KEY`, `SELVA_AT_REST_KEY` and other settings and backs up `.env` first. It used to generate new keys, which made encrypted data unreadable. `.env` is written before `npm install`, so a failed install loses no answers. The scaffolded `.gitignore` ignores `.env` backups, which hold the keys. Inputs are trimmed and checked up front: `ORIGIN` and `SUPABASE_URL` must be http(s), and a newline is refused naming the key. Ctrl-C exits 130, and without a terminal the scaffolder asks for `--yes` instead of dying mid-prompt. `config`, `setup-url`, `setup-proxy`, `entra`, `-h` and `-v` are no longer taken as a directory name.

  `selva update` rolls the dependency tree back when `npm install` fails, as its help said. It stops nothing when npm cannot say which version the channel is, shows npm's error, and stops waiting at once on an error that waiting won't fix. A Ctrl-C or dropped ssh session while the app is stopped restarts it. An app missing from the pm2 daemon is started from `ecosystem.config.cjs`. `start`, `stop`, `restart` and `update` refuse when pm2's process list cannot be read, rather than act on another install's app by name. A pm2 killed by a signal no longer counts as success. On Windows a deployment path with spaces works.

  `selva setup-proxy` backs up an existing Caddyfile under a timestamped name and asks before replacing one it did not write. It uses `PORT` from `.env`, refuses IP addresses and an invalid ACME email, removes a rejected config, and exits non-zero on failure.

  `selva doctor` reports `ORIGIN=host:3000`, an unset `DATA_PATH` and a rejected Supabase service-role key as failures, accepts `BODY_SIZE_LIMIT=Infinity`, and no longer hangs on a stalled Supabase response or a wedged pm2. `doctor --fix` restores an interrupted migration's `node_modules` instead of deleting the only copy, and prunes only Selva's own backups, keeping the newest of each file. `migrate --dry-run --undo` writes nothing, and `migrate` keeps a newer pm2 pin and a `beta` pin on its channel.

  An unknown flag is refused instead of ignored: `migrate --dry` used to migrate for real, and `keys rotate hmac --leak` did a routine rotation that left a leaked key valid.

## 4.22.0-beta.3

### Patch Changes

- 5329552: The admin page's update works on an install that runs under its own `PM2_HOME`. It used to drop the variable, reach the default pm2 daemon, find another install's app there and cancel with `PM2_NAME_TAKEN`. That refusal now names the daemon it asked, and no longer tells an install with its own daemon to rename its app. Recovery commands the update prints carry `PM2_HOME`.

  The admin page's update installs from the registry and through the proxy set in `.env` (`NPM_CONFIG_REGISTRY`, `HTTPS_PROXY`, `NODE_EXTRA_CA_CERTS`). It used to check a mirror and install from the public registry.

  `selva update` installs `@selvajs/cli` and `@selvajs/selva` at the release channel's tag, as the admin page does. It used to run `npm update`, which moved a beta install to the latest stable release instead of the next beta. Before it stops the app it now refuses a release that cannot read the stored data, asks before a downgrade, waits for npm to serve a fresh release, and does nothing when already up to date. It uses the registry and proxy from `.env`.

  An update to a release that pins an older pm2 keeps the newer one, instead of leaving the daemon newer than the CLI.

  Without a stored release channel, a beta install stays on beta, in the admin page and in `selva update`. The admin page used to offer it the older stable release.

  `selva doctor --fix` installs a separate boot unit for a pm2 daemon under its own `PM2_HOME`, instead of overwriting the default daemon's.

## 4.22.0-beta.2

No changes in this release.

## 4.22.0-beta.1

No changes in this release.

## 4.22.0-beta.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

## 4.21.3

No changes in this release.

## 4.21.2

No changes in this release.

## 4.21.1

No changes in this release.

## 4.21.0

### Minor Changes

- 28e2b9a: The updater refuses a release that cannot read the deployment's data, before it stops the app. Each release declares a data format (`selva.dataFormat` in `package.json`; 4.21.0 is format 2, releases without the field are format 1), and a target on a lower format than the installed one is refused with exit code 10. The System page shows the block instead of the Update button. Before, switching from a 4.21.0 beta back to 4.20.0 left stored Compute API keys unreadable. [Going back to an older release](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/admin.md#going-back-to-an-older-release) has the manual steps.

  A boot whose database schema handshake fails no longer re-seals Compute API keys. The updater rolls that boot back to the previous version, which could not read keys already re-sealed.

- 62435f1: The `/setup` password form now needs the setup link. `npx selva setup-url` prints it on the server, and the scaffold prints it at the end; the link carries a token derived from `SELVA_HMAC_KEY` and stops working once an admin exists. Before, the form accepted any visitor on an unpinned instance, and on a pinned one it accepted whoever typed `BOOTSTRAP_INSTANCE_ADMIN_EMAIL`, which the page itself served. **Scripted first-run setups must post the token** (`token` form field). The page no longer serves the pinned email outside proxy-only auth, and two setups posted together now mint one admin. `@selvajs/platform/config` gains `setupToken`, `isSetupToken` and `setupUrl`.

  **OAuth, email-link and proxy sign-ins need the setup link too when `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` is unset.** Before, the first of them to arrive became instance admin on a single-tenant instance. Now an unpinned instance goes only to a sign-in from a browser that opened the setup link, which `/setup` remembers in a cookie for an hour, so an email link has to be opened in that browser. The same holds multi-tenant, where an unpinned instance could not be claimed at all before. A pinned email works as before. **Unpinned OAuth or proxy installs must open `npx selva setup-url` before the first sign-in.**

### Patch Changes

- d424587: The CLI writes `.env` to a new owner-only file and renames it into place, so its keys are never readable through an existing world-readable `.env`; `selva config set|unset`, `selva migrate` and `selva doctor` write their `.env` backups the same way. A symlinked `.env` keeps its link, and a run as root keeps the file's owner.
- 345c59c: chore(deps): bump the npm group across 1 directory with 41 updates
- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.
- 43a9046: `COMPUTE_CACHE_ERRORED_SOLVES` is listed as retired: boot and `selva config show` name it instead of calling it an unknown key, and `selva migrate` removes it.
- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

- 62435f1: The admin update check asks the registry in `NPM_CONFIG_REGISTRY` when it is set. It always asked registry.npmjs.org, while the install went through npm and so through a configured mirror: behind a private registry the page could offer a version the install would not fetch.
- 4a5ac32: An update no longer reports success for an app it never restarted, and no longer acts on another deployment's pm2 app.

  The in-app update and `selva update` now cancel, with nothing installed, when something still answers the app's port after `pm2 stop`: a process this deployment's pm2 does not run would have kept serving on replaced files, with every page missing its scripts and styles, while the health check took its answer for the new version.

  The pm2 app name is read from the deployment's `ecosystem.config.cjs` instead of being fixed to `selva-compute`, so a second deployment under the same OS user can have its own. `selva start`, `stop`, `restart`, `update`, `migrate` and the in-app update refuse to run when pm2's app of that name belongs to another directory, and `selva doctor` reports it. See "Running two Selva deployments on one server" in the CLI guide.

## 4.21.0-beta.31

### Patch Changes

- 345c59c: chore(deps): bump the npm group across 1 directory with 41 updates

## 4.21.0-beta.30

No changes in this release.

## 4.21.0-beta.29

No changes in this release.

## 4.21.0-beta.28

No changes in this release.

## 4.21.0-beta.27

No changes in this release.

## 4.21.0-beta.26

No changes in this release.

## 4.21.0-beta.25

No changes in this release.

## 4.21.0-beta.24

No changes in this release.

## 4.21.0-beta.23

No changes in this release.

## 4.21.0-beta.22

No changes in this release.

## 4.21.0-beta.21

No changes in this release.

## 4.21.0-beta.20

No changes in this release.

## 4.21.0-beta.19

No changes in this release.

## 4.21.0-beta.18

No changes in this release.

## 4.21.0-beta.17

No changes in this release.

## 4.21.0-beta.16

No changes in this release.

## 4.21.0-beta.15

### Patch Changes

- 4a5ac32: An update no longer reports success for an app it never restarted, and no longer acts on another deployment's pm2 app.

  The in-app update and `selva update` now cancel, with nothing installed, when something still answers the app's port after `pm2 stop`: a process this deployment's pm2 does not run would have kept serving on replaced files, with every page missing its scripts and styles, while the health check took its answer for the new version.

  The pm2 app name is read from the deployment's `ecosystem.config.cjs` instead of being fixed to `selva-compute`, so a second deployment under the same OS user can have its own. `selva start`, `stop`, `restart`, `update`, `migrate` and the in-app update refuse to run when pm2's app of that name belongs to another directory, and `selva doctor` reports it. See "Running two Selva deployments on one server" in the CLI guide.

## 4.21.0-beta.14

No changes in this release.

## 4.21.0-beta.13

No changes in this release.

## 4.21.0-beta.12

No changes in this release.

## 4.21.0-beta.11

No changes in this release.

## 4.21.0-beta.10

### Minor Changes

- 62435f1: The `/setup` password form now needs the setup link. `npx selva setup-url` prints it on the server, and the scaffold prints it at the end; the link carries a token derived from `SELVA_HMAC_KEY` and stops working once an admin exists. Before, the form accepted any visitor on an unpinned instance, and on a pinned one it accepted whoever typed `BOOTSTRAP_INSTANCE_ADMIN_EMAIL`, which the page itself served. **Scripted first-run setups must post the token** (`token` form field). The page no longer serves the pinned email outside proxy-only auth, and two setups posted together now mint one admin. `@selvajs/platform/config` gains `setupToken`, `isSetupToken` and `setupUrl`.

  **OAuth, email-link and proxy sign-ins need the setup link too when `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` is unset.** Before, the first of them to arrive became instance admin on a single-tenant instance. Now an unpinned instance goes only to a sign-in from a browser that opened the setup link, which `/setup` remembers in a cookie for an hour, so an email link has to be opened in that browser. The same holds multi-tenant, where an unpinned instance could not be claimed at all before. A pinned email works as before. **Unpinned OAuth or proxy installs must open `npx selva setup-url` before the first sign-in.**

### Patch Changes

- 62435f1: The admin update check asks the registry in `NPM_CONFIG_REGISTRY` when it is set. It always asked registry.npmjs.org, while the install went through npm and so through a configured mirror: behind a private registry the page could offer a version the install would not fetch.

## 4.21.0-beta.9

### Minor Changes

- 28e2b9a: The updater refuses a release that cannot read the deployment's data, before it stops the app. Each release declares a data format (`selva.dataFormat` in `package.json`; 4.21.0 is format 2, releases without the field are format 1), and a target on a lower format than the installed one is refused with exit code 10. The System page shows the block instead of the Update button. Before, switching from a 4.21.0 beta back to 4.20.0 left stored Compute API keys unreadable. [Going back to an older release](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/admin.md#going-back-to-an-older-release) has the manual steps.

  A boot whose database schema handshake fails no longer re-seals Compute API keys. The updater rolls that boot back to the previous version, which could not read keys already re-sealed.

### Patch Changes

- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

## 4.21.0-beta.8

No changes in this release.

## 4.21.0-beta.7

No changes in this release.

## 4.21.0-beta.6

No changes in this release.

## 4.20.1-beta.5

No changes in this release.

## 4.20.1-beta.4

No changes in this release.

## 4.20.1-beta.3

### Patch Changes

- d424587: The CLI writes `.env` to a new owner-only file and renames it into place, so its keys are never readable through an existing world-readable `.env`; `selva config set|unset`, `selva migrate` and `selva doctor` write their `.env` backups the same way. A symlinked `.env` keeps its link, and a run as root keeps the file's owner.

## 4.20.1-beta.2

No changes in this release.

## 4.20.1-beta.1

### Patch Changes

- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.

## 4.20.1-beta.0

### Patch Changes

- 43a9046: `COMPUTE_CACHE_ERRORED_SOLVES` is listed as retired: boot and `selva config show` name it instead of calling it an unknown key, and `selva migrate` removes it.

## 4.20.0

### Minor Changes

- edb568d: Config inspection, safe key rotation, `.env` migration, and updates that catch a database behind the app.

  - `selva config show` lists what `.env` sets, what is default, what is invalid, keys Selva doesn't read (with the likely intended name), and what differs from the last boot. `selva config set KEY=VALUE` validates the value and edits only that line, with a backup.
  - `selva keys rotate hmac|at-rest` moves the old key to `SELVA_HMAC_KEY_PREVIOUS` / `SELVA_AT_REST_KEY_PREVIOUS`, accepted for 30 days (`<KEY>_PREVIOUS_EXPIRES`). `--finish` ends the overlap early, `--leaked` drops the old key at once. `selva doctor` counts down to expiry.
  - `selva migrate --dry-run` shows the `.env` rewrite (renamed keys, values a looser reader used to accept) and proves every setting keeps its meaning before writing. `--undo` restores the backup.
  - `selva update` installs `@selvajs/supabase-provider` on the runtime's channel, polls `/api/health` after the restart, and exits non-zero with the migration commands when the app comes up degraded. `selva doctor` checks the database against the migration head the app expects.
  - Fixed: rewriting `.env` no longer corrupts JSON values or pulls inline comments into a value. `.env` and its backups are written `0600`. `selva doctor` accepts a 32-byte base64 key.

### Patch Changes

- 420bccb: Deployments pin pm2 7.1.2 (was 7.0.3). It drops the proxy-agent and FTP dependencies behind five high-severity `npm audit` findings (basic-ftp, get-uri, pac-proxy-agent, proxy-agent, js-yaml).

  **Action needed:** the in-app update doesn't change pm2. After updating, run `selva migrate` and then `npx pm2 update` in the deployment, as in [Upgrading pm2](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/prerequisites.md#upgrading-pm2). Until then `selva doctor` reports the old pm2.

- 5ced834: The in-app update and `selva update` move pm2 to the version the new release pins and swap the daemon, so a pm2 bump needs no `selva migrate`. Under systemd the in-app update can't swap the daemon: it finishes with a warning to run `npx pm2 update` from a shell. `selva doctor` now fails when `selva-compute` is missing from pm2 or not online, which an interrupted `pm2 update` leaves behind while every other check passes.

## 4.20.0-beta.30

### Patch Changes

- 5ced834: The in-app update and `selva update` move pm2 to the version the new release pins and swap the daemon, so a pm2 bump needs no `selva migrate`. Under systemd the in-app update can't swap the daemon: it finishes with a warning to run `npx pm2 update` from a shell. `selva doctor` now fails when `selva-compute` is missing from pm2 or not online, which an interrupted `pm2 update` leaves behind while every other check passes.

## 4.20.0-beta.29

### Patch Changes

- 420bccb: Deployments pin pm2 7.1.2 (was 7.0.3). It drops the proxy-agent and FTP dependencies behind five high-severity `npm audit` findings (basic-ftp, get-uri, pac-proxy-agent, proxy-agent, js-yaml).

  **Action needed:** the in-app update doesn't change pm2. After updating, run `selva migrate` and then `npx pm2 update` in the deployment, as in [Upgrading pm2](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/prerequisites.md#upgrading-pm2). Until then `selva doctor` reports the old pm2.

## 4.20.0-beta.28

No changes in this release.

## 4.20.0-beta.27

No changes in this release.

## 4.20.0-beta.26

No changes in this release.

## 4.20.0-beta.25

No changes in this release.

## 4.20.0-beta.24

No changes in this release.

## 4.20.0-beta.23

### Patch Changes

- 42fd0e8: `selva update` and `selva doctor` now catch a database that is behind the app. Before, `selva update` moved `@selvajs/selva` past the installed `@selvajs/supabase-provider`, the package that carries the migration SQL, and doctor compared the database only against that stale provider. Both reported success while `/api/health` returned 503 and saves that needed the new schema failed.

  - `@selvajs/selva` writes `build/runtime-meta.json` with the migration head it expects, and doctor checks the database against that.
  - `selva update` installs the provider on the runtime's channel, polls `/api/health` after the restart, and exits non-zero with the cause and the migration commands when the app comes up degraded.

## 4.20.0-beta.22

No changes in this release.

## 4.20.0-beta.21

### Minor Changes

- 94692f5: Deployment config you can see, change safely and rotate without breaking anything.

  - **Every env var is declared once**, with its type, default, what changing it affects and whether a bad value stops boot (`@selvajs/platform/config`, plus a slice per package: `@selvajs/server/config`, `@selvajs/*-provider/config`). A host app composes the slices it ships and calls `resolveConfig` or `buildConfigReport`.
  - **`selva config show`** lists what `.env` sets, what is default, what is wrong, keys Selva doesn't read (with the likely intended name), and what differs from what the app last booted with. **`selva config set KEY=VALUE`** checks the value and edits only that line, with a backup. `/admin/system` shows the same report to instance admins, read-only.
  - **A bad value on a security control now stops boot** instead of silently falling back. `SUPABASE_ALLOW_EMAIL_LINK_SIGNUP` used to read anything but the exact string `false` as on, so `=no` allowed sign-ups; booleans now accept `true|false|1|0|yes|no|on|off` and nothing else.
  - **Key rotation keeps the old key working.** `selva keys rotate hmac` (or `at-rest`) moves the old key to `SELVA_HMAC_KEY_PREVIOUS` / `SELVA_AT_REST_KEY_PREVIOUS`, which sessions, OAuth/MCP clients, solve-event tokens and stored compute API keys still accept. Boot re-seals API keys under the new at-rest key. The previous key is accepted for 30 days (`<KEY>_PREVIOUS_EXPIRES`), then refused on its own; `/admin/system` and `selva doctor` count down to it. `--finish` ends the overlap early, `--leaked` drops the old key at once.
  - **Share links expire after 90 days by default.** A link minted without `expiresAt` gets one; an explicit `expiresAt: null` still means never. The mint dialog has expiry on by default.
  - **Share-link, invite and API tokens are stored as an unkeyed SHA-256.** New tokens no longer depend on `SELVA_HMAC_KEY`; tokens stored before keep resolving under the current or previous key. `createTokenCodec` takes `previousSecret`, and `findByToken` looks a token up by every hash form its record may carry.
  - **`selva migrate --dry-run`** shows the `.env` rewrite (renamed keys, values a looser reader used to accept, no-op lines, shipped template prose) and proves every setting keeps its meaning before writing. `--undo` restores the backup.
  - **The CLI no longer corrupts `.env` when it rewrites it.** A JSON value such as `SUPABASE_JWT_SIGNING_KEY` came back as `{\`, and an inline comment ended up inside the value. Rewrites now edit single lines, read back with Node's own parser, and write `.env` and its backups as `0600`.
  - **An `http://` `ORIGIN` drops the `Secure` cookie flag**, so sign-in over plain HTTP works without `ALLOW_INSECURE_COOKIES`, which still overrides either way.
  - `selva doctor` accepts a 32-byte base64 key, as the runtime does.

## 4.20.0-beta.20

No changes in this release.

## 4.20.0-beta.19

No changes in this release.

## 4.20.0-beta.18

No changes in this release.

## 4.20.0-beta.17

No changes in this release.

## 4.20.0-beta.16

No changes in this release.

## 4.20.0-beta.15

No changes in this release.

## 4.20.0-beta.14

No changes in this release.

## 4.20.0-beta.13

No changes in this release.

## 4.20.0-beta.12

No changes in this release.

## 4.20.0-beta.11

No changes in this release.

## 4.20.0-beta.10

No changes in this release.

## 4.20.0-beta.9

No changes in this release.

## 4.20.0-beta.8

No changes in this release.

## 4.20.0-beta.7

No changes in this release.

## 4.20.0-beta.6

No changes in this release.

## 4.20.0-beta.5

No changes in this release.

## 4.20.0-beta.4

No changes in this release.

## 4.20.0-beta.3

No changes in this release.

## 4.20.0-beta.2

No changes in this release.

## 4.20.0-beta.1

No changes in this release.

## 4.20.0-beta.0

No changes in this release.

## 4.19.0

No changes in this release.

## 4.18.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.

## 4.18.0

### Patch Changes

- b6f5796: chore(deps): bump the npm group with 11 updates

## 4.17.1

### Patch Changes

- cf41e54: chore(deps): bump the npm group across 1 directory with 26 updates

## 4.17.0

## 4.16.3

## 4.16.2

## 4.16.1

## 4.16.0

## 4.15.0

## 4.14.2

### Patch Changes

- 66945ae: Close the six findings from the app security audit.

  **One setting needs an operator's hand — the code cannot apply it.**

  `ADDRESS_HEADER=X-Forwarded-For` and `XFF_DEPTH=<proxy count>` were already documented but unset. Without them `getClientAddress()` returns the socket peer, which behind a reverse proxy is `127.0.0.1` for every request from every user — so the login limiter had exactly one bucket. Five failed logins from anywhere returned 429 to everyone, and only a successful login clears a bucket, which nobody could then reach. Cheap unauthenticated denial of service against a whole instance, renewable indefinitely.

  Four changes cover the gap until an operator sets them. A per-account failure counter now runs alongside the per-IP one, keyed on the normalized email — per-IP bounds nothing against an attacker spread across source addresses, and per-account is what protects a targeted user. The app logs a warning the first time a login arrives from loopback with `ADDRESS_HEADER` unset. `selva doctor` reports the pair as red when `ORIGIN` is set (a proxy is in play) and `ADDRESS_HEADER` is not, and yellow when `X-Forwarded-For` is trusted without an `XFF_DEPTH` to say which hop is real. And `selva proxy` prints the two lines to add after it configures Caddy, since that is the moment the operator creates the condition.

  Doctor stays quiet when `ORIGIN` is unset. On a directly-reachable app these settings are a footgun — `X-Forwarded-For` is client-supplied, so trusting it there lets any caller choose their own rate-limit bucket.

  Caddy needs no change: `reverse_proxy` already sends the header. Only the app's willingness to trust it was missing.

  **The rest carry no deployment impact.**

  A compute `serverUrl` saved at `/admin/compute` is validated: `http`/`https` only, and never the link-local range. That URL is fetched server-side on every status probe and every solve, so an unfiltered one lets whoever holds `manage_compute` point the app at `http://169.254.169.254/latest/meta-data/` and read the host's own cloud credentials. Loopback and LAN addresses stay allowed, since running compute on `localhost` or an internal box is the ordinary self-hosted layout — blocking those would break working deployments and push operators toward disabling the guard entirely. `169.254.0.0/16` is the one range no legitimate compute server uses.

  `/admin/*`, `/setup` and `/login` are no longer framable. Selva apps are built for iframe embedding and app routes stay that way, but that tradeoff was being applied uniformly, leaving an authenticated instance admin open to UI-redress. `applySecurityHeaders` gained an opt-in `denyFraming` option — additive, so existing callers are unaffected.

  The OAuth callback checks a CSRF nonce before exchanging the code. It is a GET that mints a session cookie, and SvelteKit's origin check only covers form POSTs, so an attacker could capture a `?code=` from their own flow and induce a victim to load it — silently signing the victim into the attacker's account, where everything they then do is visible. Supabase does not expose the real OAuth `state` and `exchangeOAuthCode` takes only `code`, so the nonce is minted at `/auth/supabase/start`, carried on the callback URL, and compared against a short-lived cookie. Single-use, cleared on failure as well as success.

  `auth-users.json` and `compute.config.json` are written `0600` in a `0700` directory. The shared write helper set no mode, and `rename` preserves the temp file's umask bits, so PBKDF2 password hashes were landing world-readable — any other local user or co-tenant service on the host could copy and crack them offline. No-op on Windows.

  API 500s log through pino instead of raw `console.error`. Provider adapters stash connection details on `cause`, and handing that object to stdout puts it somewhere redaction never runs and erasure cannot follow.

  `SELVA_HMAC_KEY` now refuses the `.env.example` placeholder. At 41 characters it cleared the 32-char minimum, so an operator who copied the file without rotating booted with a session-signing key that is public in this repo — every token forgeable. `selva doctor` caught it, but nothing forces anyone to run doctor.

- 1c5ff24: Fix the migration-sync command that every error message told operators to run.

  The bin is `selva-supabase`, and the script is the whole command — it takes no subcommand. But its own `--help` output, and the header comment above it, both printed `npx @selvajs/supabase-provider sync-migrations`, which the same file's argument parser rejects with `unknown argument: sync-migrations`. Anyone who ran `--help` instead of finding the operator docs got a command that cannot work.

  `SupabaseDataProvider.verifySchemaVersion` embedded the same broken form in the message it surfaces through `/api/health`, so it reached operators at the exact moment they were stuck.

  `doctor`'s three migration-head failures said "Sync + run: npx supabase db push" without ever naming the sync step, leaving the reader to guess half the fix. They now give both commands.

  The scaffold's next-steps block told a first-time operator to run `supabase link` but never `supabase login`. `link` needs a Supabase _account_ credential, which is none of the three project keys the prompts just collected — the most common first-run stall. It now names the login step and says why the `.env` keys don't cover it.

  Also fixes a dead anchor in the provider README pointing at a heading that does not exist.

## 4.14.1

## 4.14.0

## 4.13.1

## 4.13.0

## 4.12.0

## 4.11.0

## 4.10.0

## 4.9.1

## 4.9.0

### Minor Changes

- 15dcbb0: Add `selva setup-proxy`, and let `doctor --fix` install the pm2 boot unit.

  A scaffolded deployment could start under pm2 but not serve anyone: the app binds `127.0.0.1` only, so a reverse proxy is mandatory, and without TLS the browser drops the session cookie — a login that appears to succeed and is anonymous on the next request. The CLI's entire contribution to that step was a parenthetical, `(set up your reverse proxy first)`. The Terraform path already automated it as root, so the two deployment routes diverged at exactly the point where the manual one was hardest.

  - **`selva setup-proxy`** installs Caddy if missing, writes `/etc/caddy/Caddyfile` for a domain, validates the config before reloading, and backs up any existing file. The Caddyfile is generated from `src/caddyfile.js`, which now also backs `infra/startup.sh.tpl` so the Terraform and CLI edges can't drift.
  - **`doctor --fix` installs the pm2 systemd boot unit**, and repoints one aimed at a foreign pm2. Both were detected before but left as text to copy — the failure they prevent (the app not returning after a reboot) is invisible until it happens.
  - **Privileged steps go through one escalation path** (`src/checks/privileged.js`): it runs directly as root, via sudo when a terminal or a passwordless rule is available, and otherwise prints the exact command rather than half-applying anything. Nothing escalates without a confirmation first.
  - **The scaffold's closing output** now lists the steps that actually remain for the deployment it just wrote — including the Supabase schema push when a Supabase provider is selected — in dependency order.

  Dropped alongside it, all of it reachable only by deployments that predate the 2.0.2 layout (May 2026) or by nothing at all:

  - `migrate` no longer deletes `selva.config.js`. It matched on filename alone, and `SELVA_CONFIG_PATH` is still a supported way to point at a custom provider config — so the "no longer needed" it printed could be wrong about a file the operator is currently using.
  - `migrate` no longer rewrites `@selvajs/runtime` in `ecosystem.config.cjs`. A deployment in that state also lists `@selvajs/runtime` in `package.json`, which is unpublished and fails `npm install` before migrate can run.
  - `LEGACY_DEPENDENCIES` keeps only the two packages still on the registry. The unpublished three could never be reported: npm fails the install first, and its own error names the package.
  - `mergeEnv` and `writeEnvFile`'s `annotated` option are gone — no caller ever passed it, so the annotated-`.env` writer had been unreachable since 4.8.0 made deployments values-only.
  - `.selva-version` is no longer written. It was documented as telling `selva migrate` which layout it was looking at; migrate detects layout by probing actual state and never read the file.
  - The `@selvajs/selva@0.10.2` install-failure special case is now generic stale-cache advice. The version it named is three major lines back and unpublished.

  `RENAMED_ENV_VARS` and `REPLACED_ENV_VARS` stay: the server still reads both sets of old names, and for `REPLACED_ENV_VARS` this is the only place the deprecation is reported.

## 4.8.2

### Patch Changes

- 26bfa90: Scaffold Supabase deployments with `@selvajs/supabase-provider`, so the migration SQL reaches the deployment directory.

  The provider's code is bundled into `@selvajs/selva`, and the CLI treated the package itself as legacy on that basis. Its SQL is not bundled: `@selvajs/selva` publishes only `build` and `templates`, while `supabase/migrations/` and the `selva-supabase` bin ship in the provider's own tarball. A Supabase deployment therefore had no migrations on disk — `npx selva-supabase sync-migrations` failed with a registry 404, and there was no supported way to apply the schema from the deployment host at all.

  - `create` adds the dependency when any provider slot is `supabase`, and resolves its pin like the other `@selvajs/*` packages.
  - `migrate` adds it to existing Supabase deployments (reading the provider slots from `.env`) and drops it again when a deployment moves off Supabase.
  - `doctor` now reports a missing provider package as an error naming the fix, instead of skipping the migration-head check with a yellow note.

## 4.8.1

## 4.8.0

### Minor Changes

- 4512068: `selva doctor` now validates the host tooling, not just the deployment.

  New checks cover the split operators keep tripping over — Node and npm come from the host, pm2 comes from the deployment:

  - **npm** missing from `PATH` (Debian's `nodejs` package doesn't always include it) or a distro-split version several majors behind Node.
  - **Two Node installations in play** — the shell resolves one, doctor runs under another, and pm2 may have launched the app with a third. `engines.node` passes against a version production never executes. The check names the version manager (nvm, fnm, volta, distro, snap) rather than just printing a path.
  - **pm2 not installed locally**, installed at a version other than the exact pin, or declared in `package.json` as a range that will drift on the next `npm install`.
  - **pm2 daemon skew** — reported as three distinct states: no daemon running (fine), a matching daemon, or a foreign daemon. The daemon-is-newer case is red and deliberately never suggests `pm2 update`, which would downgrade the daemon and drop its process table.

  Each failure prints the command that resolves it.

  The scaffolded deployment `package.json` now carries an npm `overrides` block forcing js-yaml `^4.3.1` — pm2 pins 4.3.0, which carries known quadratic-complexity DoS advisories whose fix pm2 hasn't adopted yet. New deployments get it at scaffold time; existing ones are flagged as drift by `doctor` and pick it up via `selva migrate`. Temporary shim: remove once pm2's own js-yaml dependency reaches >= 4.3.1.

- 4512068: Scaffold a values-only `.env`, and let `selva doctor --fix` strip an existing one.

  The annotated `.env` is useful while you decide what to set and useless once it
  is on a server: `migrate` rewrites keys but never prose, so a deployment keeps
  documenting the release it was installed at — describing variables the code has
  since renamed or retired. A 4.6-era file is ~470 lines of instructions, most of
  them now wrong, wrapped around ~14 real settings.

  `create` and `init` now write values only, under a header pointing at the
  runtime template (`node_modules/@selvajs/selva/templates/.env.example`), which
  is refreshed on every update and stays authoritative. The template itself is
  unchanged and still ships annotated.

  `selva doctor` reports a `.env` still carrying the shipped documentation and
  offers to strip it under `--fix`. Comments an operator wrote directly above a
  setting are kept; the repair refuses if any setting would change value, and
  writes `.env.bak` first.

- 4512068: The supported Node floor moves from 22 to 24.

  Node 24 ("Krypton") is the active LTS; Node 22 leaves maintenance in April 2027. Every package's
  `engines.node` is now `>=24.0.0`, and CI builds and tests on 24 instead of 22.

  **This is visible to operators before it is visible to anyone else.** `@selvajs/cli` derives its
  floor from its own `engines.node` rather than a literal, so `selva doctor` and the create-time
  guard follow the bump automatically: a deployment running Node 22 that passed `doctor` yesterday is
  reported as out of range today. Nothing about the deployment changed — the floor moved under it.
  Upgrade the host's runtime before taking this version of the CLI.

  The admin UI's update check reports the same thing from the other direction: it compares the
  running Node against the `engines.node` of the release it fetched from npm, so it starts flagging a
  Node 22 host as soon as a `>=24` version is published, with no client-side change at all.

  No source change was needed. The Node builtins in use are long-stable (`fs`, `path`, `crypto`,
  `url`, `os`, `net`, `zlib`), there are no experimental APIs or `--experimental` flags in the tree,
  and every dependency's own engine range already admitted 24.

- 4512068: pm2 upgraded from 5.4.3 to 7.0.3.

  Why: pm2 7 fixes a ReDoS in pm2 itself (GHSA-x5gf-qvw8-r2rm) plus two command-injection issues, and internalizes ~7 external dependencies (smaller advisory surface). Combined with the js-yaml override, a scaffolded deployment now audits with **zero known vulnerabilities**. Every contract Selva relies on was verified unchanged against the 7.0.3 tarball: skew-warning text, `jlist` output shape, `dump.pm2` path, all `ecosystem.config.cjs` options, and the systemd `ExecStart` path.

  New deployments get 7.0.3 automatically. **Existing deployments need a one-time step**, because the pm2 CLI and its background daemon must be the same version:

  ```bash
  cd /path/to/deployment
  npm run doctor      # see what applies to your server
  selva migrate       # rewrites package.json (pm2 7 + js-yaml override), reinstalls, restarts
  npx pm2 update      # replace the still-running old daemon with the new version
  npx pm2 save
  npm run doctor      # everything should be green
  ```

  If `doctor` reports a pm2 **outside** the deployment (an old `npm install -g pm2` or a vendor .deb), follow the full procedure in the docs instead (self-hosting → deployment → prerequisites, "Upgrading pm2"): it removes the foreign install and re-points the systemd boot unit at the deployment-local pm2. Skipping that leaves a reboot loop where the old daemon resurrects and the version-skew warning returns.

  Downtime is a brief restart of managed processes during `pm2 update`.

### Patch Changes

- 4512068: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.
- 4512068: `selva migrate` now shows every field it discards, and keeps `engines`.

  The rewrite replaces a deployment's `package.json` wholesale, which is deliberate — the directory is generated output. But the confirmation prompt only diffed `dependencies` and `scripts`, so `devDependencies`, `description`, and any other top-level field the operator had added disappeared without ever being shown. The diff now lists them, so a confirmed migration has no unadvertised losses. `selva doctor` was quiet about them too: `detectDrift` reported "layout is current" on a deployment `migrate` would strip.

  `engines` is now carried over rather than dropped. npm only enforces it under `engine-strict`, so an operator who pinned a Node floor did it deliberately — and removing it takes away a guard whose absence surfaces only under real traffic (the failure mode behind issue #176).

- 4512068: Fix `selva migrate` leaving a deployment down when `npm install` fails, and `selva keys rotate` crashing on a deployment with no `.env`.

  - **A failed migration can now recover.** `migrate` needs a clean install (a legacy lockfile pins the old package set across a major bump), so it deleted `node_modules` before running `npm install`. But `node_modules` is also where the deployment's pm2 lives, and the rollback has to restart the app — so when an install failed, the restart resolved no pm2, `spawnSync` set `error`, and the helper returned a bare `1` with nothing printed. The operator was left with a stopped app, no dependency tree, and no indication why. The old tree is now renamed aside rather than deleted (atomic, keeps the `.bin` symlinks intact) and restored along with `package-lock.json` if the install fails, so pm2 resolves again and the app comes back. A restart that still fails is now reported instead of swallowed.
  - **`migrate` no longer falls back to a global pm2.** It carried a private pm2 resolver that silently used whatever `pm2` was on `PATH` when the local one was missing — the version-skew source `pm2.js` exists to prevent, and which it refuses with an explicit error. Both now use the same strict resolver; the two call sites where a missing pm2 is legitimate (a legacy deployment has nothing to stop) handle it explicitly.
  - **`selva doctor` reports an interrupted migration.** A killed `migrate` leaves the stashed dependency tree behind; doctor now flags it and `--fix` removes it.
  - **`selva keys rotate` no longer crashes without an `.env`.** It read the file unconditionally when the runtime templates were absent, throwing a raw `ENOENT` on a deployment that has `ecosystem.config.cjs` but no `.env` — a state the CLI otherwise treats as valid and `selva init` already handled.
  - **`create` and `migrate` can no longer disagree about the deployment `package.json`.** They built it separately and had already drifted: `create` pinned pm2 exactly to avoid daemon skew while `migrate` rewrote it to a caret range. Both now use one builder. `.selva-version` also records the real CLI version instead of a hardcoded `0.1.0` that had been stale since the marker was introduced.

- 4512068: Fix the pm2-logrotate check reporting "not installed" after a successful install

  The check probed `$PM2_HOME/node_modules/pm2-logrotate`, but `pm2 install`
  writes to `$PM2_HOME/modules/pm2-logrotate`. So `selva doctor --fix` installed
  the module, reported success, and the very next `selva doctor` warned it was
  missing again — offering the same repair on every run.

  The install itself always worked (settings included), so a deployment that ran
  the repair on 4.8.0-beta.13 already has weekly rotation; only the verification
  was wrong. Its test used the same incorrect path as the check, so the two
  agreed with each other rather than with pm2 — the layout is now pinned against
  what a real `pm2 install` produces, plus an assertion that a satisfied check
  stops offering its repair.

- 4512068: Timestamped migration backups, plus a pm2 log rotation check

  `selva migrate` wrote its backups to fixed paths (`package.json.bak`,
  `.env.bak`, …), so a second substantive migration overwrote the first's copies.
  Because each run backs up the _current_ file, the operator's original
  pre-migration config was then recoverable from nowhere (#184).

  - Backups are now stamped per run — `package.json.2026-08-10T05-43-12.bak` —
    so one migration can never clobber another's. A whole run shares one stamp,
    keeping each generation grouped.
  - `selva doctor` reports backups older than 30 days and `--fix` deletes them.
    The newest set is always kept regardless of age, so the manual escape hatch
    is never emptied — only superseded generations go.

  Separately, `selva doctor` now reports a missing `pm2-logrotate`. pm2 appends
  to its logs forever and nothing in a default install truncates them, so the
  only bound is free disk — the partition fills and pm2 and the app go down
  together. `--fix` installs the module and configures weekly rotation, 8 files
  retained, compressed. Detection reads `$PM2_HOME`; it never shells out to pm2,
  which would spawn a daemon as a side effect.

- 4512068: Stop `selva migrate` from downgrading deployments on a prerelease pin

  `migrate` rewrote `package.json` onto the canonical scaffold, which pinned both
  `@selvajs/*` packages to the `latest` dist-tag. npm's `latest` is the newest
  _stable_ release, so a deployment on `^4.8.0-beta.11` migrated to 4.7.3 — a
  downgrade the confirmation diff showed as `^4.8.0-beta.11 → latest`, which
  reads as an upgrade. `selva doctor` then reported `✓ CLI aligned with runtime`,
  because both had moved together and it only compares those two against each
  other.

  - A prerelease pin is now preserved across a migration, and the reason is
    reported before the operator confirms.
  - Dist-tags resolve to concrete versions at migrate and create time, so
    `"latest"` never reaches disk. A stored tag re-resolved on every later
    `npm install`, letting a deployment follow the tag with no migrate at all.
  - When the registry is unreachable, the existing pin is kept and reported
    rather than replaced.
  - `selva doctor` reports a floating pin as drift, so deployments migrated
    before this fix are told.

  Also fixes the post-migration pm2 guidance, which said to run `pm2 update`
  followed by `pm2 save`. `pm2 update` empties the process table before restoring
  it; when the restore fails, that `pm2 save` overwrites `~/.pm2/dump.pm2` — the
  only record of what to bring back. The notice now puts a `pm2 list`
  verification between the two and points at `pm2 resurrect` for recovery.

## 4.8.0-beta.14

### Patch Changes

- 5231010: Fix the pm2-logrotate check reporting "not installed" after a successful install

  The check probed `$PM2_HOME/node_modules/pm2-logrotate`, but `pm2 install`
  writes to `$PM2_HOME/modules/pm2-logrotate`. So `selva doctor --fix` installed
  the module, reported success, and the very next `selva doctor` warned it was
  missing again — offering the same repair on every run.

  The install itself always worked (settings included), so a deployment that ran
  the repair on 4.8.0-beta.13 already has weekly rotation; only the verification
  was wrong. Its test used the same incorrect path as the check, so the two
  agreed with each other rather than with pm2 — the layout is now pinned against
  what a real `pm2 install` produces, plus an assertion that a satisfied check
  stops offering its repair.

## 4.8.0-beta.13

### Patch Changes

- 3c8ddf8: Timestamped migration backups, plus a pm2 log rotation check

  `selva migrate` wrote its backups to fixed paths (`package.json.bak`,
  `.env.bak`, …), so a second substantive migration overwrote the first's copies.
  Because each run backs up the _current_ file, the operator's original
  pre-migration config was then recoverable from nowhere (#184).

  - Backups are now stamped per run — `package.json.2026-08-10T05-43-12.bak` —
    so one migration can never clobber another's. A whole run shares one stamp,
    keeping each generation grouped.
  - `selva doctor` reports backups older than 30 days and `--fix` deletes them.
    The newest set is always kept regardless of age, so the manual escape hatch
    is never emptied — only superseded generations go.

  Separately, `selva doctor` now reports a missing `pm2-logrotate`. pm2 appends
  to its logs forever and nothing in a default install truncates them, so the
  only bound is free disk — the partition fills and pm2 and the app go down
  together. `--fix` installs the module and configures weekly rotation, 8 files
  retained, compressed. Detection reads `$PM2_HOME`; it never shells out to pm2,
  which would spawn a daemon as a side effect.

## 4.8.0-beta.12

### Minor Changes

- 12fa352: Scaffold a values-only `.env`, and let `selva doctor --fix` strip an existing one.

  The annotated `.env` is useful while you decide what to set and useless once it
  is on a server: `migrate` rewrites keys but never prose, so a deployment keeps
  documenting the release it was installed at — describing variables the code has
  since renamed or retired. A 4.6-era file is ~470 lines of instructions, most of
  them now wrong, wrapped around ~14 real settings.

  `create` and `init` now write values only, under a header pointing at the
  runtime template (`node_modules/@selvajs/selva/templates/.env.example`), which
  is refreshed on every update and stays authoritative. The template itself is
  unchanged and still ships annotated.

  `selva doctor` reports a `.env` still carrying the shipped documentation and
  offers to strip it under `--fix`. Comments an operator wrote directly above a
  setting are kept; the repair refuses if any setting would change value, and
  writes `.env.bak` first.

### Patch Changes

- 12fa352: Stop `selva migrate` from downgrading deployments on a prerelease pin

  `migrate` rewrote `package.json` onto the canonical scaffold, which pinned both
  `@selvajs/*` packages to the `latest` dist-tag. npm's `latest` is the newest
  _stable_ release, so a deployment on `^4.8.0-beta.11` migrated to 4.7.3 — a
  downgrade the confirmation diff showed as `^4.8.0-beta.11 → latest`, which
  reads as an upgrade. `selva doctor` then reported `✓ CLI aligned with runtime`,
  because both had moved together and it only compares those two against each
  other.

  - A prerelease pin is now preserved across a migration, and the reason is
    reported before the operator confirms.
  - Dist-tags resolve to concrete versions at migrate and create time, so
    `"latest"` never reaches disk. A stored tag re-resolved on every later
    `npm install`, letting a deployment follow the tag with no migrate at all.
  - When the registry is unreachable, the existing pin is kept and reported
    rather than replaced.
  - `selva doctor` reports a floating pin as drift, so deployments migrated
    before this fix are told.

  Also fixes the post-migration pm2 guidance, which said to run `pm2 update`
  followed by `pm2 save`. `pm2 update` empties the process table before restoring
  it; when the restore fails, that `pm2 save` overwrites `~/.pm2/dump.pm2` — the
  only record of what to bring back. The notice now puts a `pm2 list`
  verification between the two and points at `pm2 resurrect` for recovery.

## 4.8.0-beta.11

### Minor Changes

- 9891a04: `selva doctor` now validates the host tooling, not just the deployment.

  New checks cover the split operators keep tripping over — Node and npm come from the host, pm2 comes from the deployment:

  - **npm** missing from `PATH` (Debian's `nodejs` package doesn't always include it) or a distro-split version several majors behind Node.
  - **Two Node installations in play** — the shell resolves one, doctor runs under another, and pm2 may have launched the app with a third. `engines.node` passes against a version production never executes. The check names the version manager (nvm, fnm, volta, distro, snap) rather than just printing a path.
  - **pm2 not installed locally**, installed at a version other than the exact pin, or declared in `package.json` as a range that will drift on the next `npm install`.
  - **pm2 daemon skew** — reported as three distinct states: no daemon running (fine), a matching daemon, or a foreign daemon. The daemon-is-newer case is red and deliberately never suggests `pm2 update`, which would downgrade the daemon and drop its process table.

  Each failure prints the command that resolves it.

  The scaffolded deployment `package.json` now carries an npm `overrides` block forcing js-yaml `^4.3.1` — pm2 pins 4.3.0, which carries known quadratic-complexity DoS advisories whose fix pm2 hasn't adopted yet. New deployments get it at scaffold time; existing ones are flagged as drift by `doctor` and pick it up via `selva migrate`. Temporary shim: remove once pm2's own js-yaml dependency reaches >= 4.3.1.

- 9891a04: pm2 upgraded from 5.4.3 to 7.0.3.

  Why: pm2 7 fixes a ReDoS in pm2 itself (GHSA-x5gf-qvw8-r2rm) plus two command-injection issues, and internalizes ~7 external dependencies (smaller advisory surface). Combined with the js-yaml override, a scaffolded deployment now audits with **zero known vulnerabilities**. Every contract Selva relies on was verified unchanged against the 7.0.3 tarball: skew-warning text, `jlist` output shape, `dump.pm2` path, all `ecosystem.config.cjs` options, and the systemd `ExecStart` path.

  New deployments get 7.0.3 automatically. **Existing deployments need a one-time step**, because the pm2 CLI and its background daemon must be the same version:

  ```bash
  cd /path/to/deployment
  npm run doctor      # see what applies to your server
  selva migrate       # rewrites package.json (pm2 7 + js-yaml override), reinstalls, restarts
  npx pm2 update      # replace the still-running old daemon with the new version
  npx pm2 save
  npm run doctor      # everything should be green
  ```

  If `doctor` reports a pm2 **outside** the deployment (an old `npm install -g pm2` or a vendor .deb), follow the full procedure in the docs instead (self-hosting → deployment → prerequisites, "Upgrading pm2"): it removes the foreign install and re-points the systemd boot unit at the deployment-local pm2. Skipping that leaves a reboot loop where the old daemon resurrects and the version-skew warning returns.

  Downtime is a brief restart of managed processes during `pm2 update`.

## 4.8.0-beta.10

### Minor Changes

- 39db6f5: The supported Node floor moves from 22 to 24.

  Node 24 ("Krypton") is the active LTS; Node 22 leaves maintenance in April 2027. Every package's
  `engines.node` is now `>=24.0.0`, and CI builds and tests on 24 instead of 22.

  **This is visible to operators before it is visible to anyone else.** `@selvajs/cli` derives its
  floor from its own `engines.node` rather than a literal, so `selva doctor` and the create-time
  guard follow the bump automatically: a deployment running Node 22 that passed `doctor` yesterday is
  reported as out of range today. Nothing about the deployment changed — the floor moved under it.
  Upgrade the host's runtime before taking this version of the CLI.

  The admin UI's update check reports the same thing from the other direction: it compares the
  running Node against the `engines.node` of the release it fetched from npm, so it starts flagging a
  Node 22 host as soon as a `>=24` version is published, with no client-side change at all.

  No source change was needed. The Node builtins in use are long-stable (`fs`, `path`, `crypto`,
  `url`, `os`, `net`, `zlib`), there are no experimental APIs or `--experimental` flags in the tree,
  and every dependency's own engine range already admitted 24.

## 4.8.0-beta.9

### Patch Changes

- 544906b: `selva migrate` now shows every field it discards, and keeps `engines`.

  The rewrite replaces a deployment's `package.json` wholesale, which is deliberate — the directory is generated output. But the confirmation prompt only diffed `dependencies` and `scripts`, so `devDependencies`, `description`, and any other top-level field the operator had added disappeared without ever being shown. The diff now lists them, so a confirmed migration has no unadvertised losses. `selva doctor` was quiet about them too: `detectDrift` reported "layout is current" on a deployment `migrate` would strip.

  `engines` is now carried over rather than dropped. npm only enforces it under `engine-strict`, so an operator who pinned a Node floor did it deliberately — and removing it takes away a guard whose absence surfaces only under real traffic (the failure mode behind issue #176).

- 43bb98d: Fix `selva migrate` leaving a deployment down when `npm install` fails, and `selva keys rotate` crashing on a deployment with no `.env`.

  - **A failed migration can now recover.** `migrate` needs a clean install (a legacy lockfile pins the old package set across a major bump), so it deleted `node_modules` before running `npm install`. But `node_modules` is also where the deployment's pm2 lives, and the rollback has to restart the app — so when an install failed, the restart resolved no pm2, `spawnSync` set `error`, and the helper returned a bare `1` with nothing printed. The operator was left with a stopped app, no dependency tree, and no indication why. The old tree is now renamed aside rather than deleted (atomic, keeps the `.bin` symlinks intact) and restored along with `package-lock.json` if the install fails, so pm2 resolves again and the app comes back. A restart that still fails is now reported instead of swallowed.
  - **`migrate` no longer falls back to a global pm2.** It carried a private pm2 resolver that silently used whatever `pm2` was on `PATH` when the local one was missing — the version-skew source `pm2.js` exists to prevent, and which it refuses with an explicit error. Both now use the same strict resolver; the two call sites where a missing pm2 is legitimate (a legacy deployment has nothing to stop) handle it explicitly.
  - **`selva doctor` reports an interrupted migration.** A killed `migrate` leaves the stashed dependency tree behind; doctor now flags it and `--fix` removes it.
  - **`selva keys rotate` no longer crashes without an `.env`.** It read the file unconditionally when the runtime templates were absent, throwing a raw `ENOENT` on a deployment that has `ecosystem.config.cjs` but no `.env` — a state the CLI otherwise treats as valid and `selva init` already handled.
  - **`create` and `migrate` can no longer disagree about the deployment `package.json`.** They built it separately and had already drifted: `create` pinned pm2 exactly to avoid daemon skew while `migrate` rewrote it to a caret range. Both now use one builder. `.selva-version` also records the real CLI version instead of a hardcoded `0.1.0` that had been stale since the marker was introduced.

## 4.8.0-beta.8

### Patch Changes

- 0e2c428: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.

## 4.8.0-beta.7

## 4.8.0-beta.6

## 4.8.0-beta.5

## 4.8.0-beta.4

## 4.8.0-beta.3

## 4.8.0-beta.2

## 4.7.4-beta.1

## 4.7.4-beta.0

## 4.7.3

## 4.7.2

## 4.7.1

## 4.7.0

## 4.7.0-beta.6

## 4.7.0-beta.5

## 4.7.0-beta.4

## 4.7.0-beta.3

## 4.7.0-beta.2

## 4.6.21-beta.1

## 4.6.21-beta.0

## 4.6.20

## 4.6.19

## 4.6.18

## 4.6.17

## 4.6.16

## 4.6.15

## 4.6.14

## 4.6.13

## 4.6.12

## 4.6.11

## 4.6.10

## 4.6.9

## 4.6.8

## 4.6.7

## 4.6.6

## 4.6.5

## 4.6.4

## 4.6.3

## 4.6.2

## 4.6.1

## 4.6.0

## 4.6.0-beta.2

## 4.6.0-beta.1

## 4.6.0-beta.0

## 4.5.1

## 4.5.0

## 4.4.0

## 4.3.5

## 4.3.4

## 4.3.3

## 4.3.2

## 4.3.1

## 4.3.0

## 4.2.1

## 4.1.0

### Minor Changes

- Bump `@selvajs/cli` onto the `4.x` line, aligned with the `@selvajs/selva`
  runtime.

  The CLI and runtime release as a `linked` group but had drifted (CLI at `3.x`,
  runtime at `4.x`) because the CLI carried no changeset during the runtime's
  `4.0` cycle. Operators reasonably expect `selva` (the CLI) and the app it
  manages to share a major, and `selva update` refreshes both packages together.
  This lands the CLI at `4.1.0` — `4.0.0` is already published and can't be
  reissued, so the minor is the lowest `4.x` we can ship.

  No breaking CLI behavior; the bump is purely to re-sync the major line.
  Functionality (`init`, `doctor`, `start/stop/restart/logs`, `update`,
  `migrate`, `keys rotate`) is unchanged.

## 3.0.0

## 2.0.11

## 2.0.10

### Patch Changes

- 74252bd: Warn during `selva` / `create` scaffolding when the user enters an `http://` ORIGIN. Plain HTTP origins are a silent footgun: session cookies are minted with `Secure` under `NODE_ENV=production`, so browsers drop them and login appears to succeed but every subsequent request is anonymous. The prompt now prints a yellow note pointing operators at the two fixes (put TLS in front, or set `ALLOW_INSECURE_COOKIES=true` for testing).

## 2.0.9

### Patch Changes

- **Gate Platform projects behind `SELVA_FLAG_ENABLE_PLATFORM_PROJECTS`.** The admin → Projects surface — instance-admin-owned projects granted to orgs or individual users — is now opt-in like the other platform flags, off by default. When off, the nav entry is hidden, the routes 404, the admin API rejects, platform-visibility projects are filtered out of every list, and the access rules treat them as inaccessible (instance_admin included). Existing rows are preserved; flipping the flag back on restores access.
  - `selva create` lists the new flag in the platform-flags multiselect, alongside `ALLOW_ORG_CREATION`, `ENABLE_SHARING`, etc.
  - `.env.example` documents the flag in the `PLATFORM FEATURE FLAGS` block.
  - Rule layer: `ProjectAccessInput` and `DefinitionAccessInput` carry a new `enablePlatformProjects` boolean. Off short-circuits every `canView` / `canSolve` / `canEdit` / `canManage` / `canEditProjectSettings` / `canEditDefinition` call against a platform-visibility project to `false` — single source of truth, so route and listing code can't drift.

  Existing deployments that want the feature: set `SELVA_FLAG_ENABLE_PLATFORM_PROJECTS=true` in `.env` and restart.

## 2.0.8

## 2.0.7

## 2.0.6

## 2.0.5

### Patch Changes

- Fix admin Update hangs caused by PM2 daemon/CLI version skew, and recover lost log output during the post-restart blackout.

  **PM2 daemon/CLI sync.** The CLI scaffold previously installed `pm2: '^5.4.0'` (caret) and `pm2Bin()` fell back to a global pm2 if the local one was missing. Both choices made it possible for two pm2 binaries to manage the same daemon, producing `In-memory PM2 is out-of-date` warnings and stops/restarts that hung mid-flight. The fix:
  - Pin `pm2` to an exact version in scaffolded deployments (`5.4.3`).
  - `pm2Bin()` is now local-only — errors loudly if `node_modules/.bin/pm2` is missing instead of silently using a possibly-different global pm2.
  - New `ensurePm2InSync()` helper runs before every state-changing pm2 call (`selva start`/`stop`/`restart`/`update`); detects daemon/CLI skew and runs `pm2 update` to respawn the daemon under the local CLI before continuing.
  - Same skew detection added to the bash side of the admin update endpoint and `scripts/update.sh`, so the check runs even when the JS wrapper isn't on the call path.

  **Update log visibility.** The admin Update endpoint streams script output via SSE, but the SSE is served by `selva-compute` itself — so the moment `pm2 stop selva-compute` succeeds, the stream dies and the frontend goes blind. Anything that happened afterwards (npm update output, pm2 start result, health probe, rollback) was invisible, leaving operators with an infinite spinner and no diagnostics. The fix:
  - Bash wrapper tees all script stdout/stderr to `/tmp/selva-update.log`. The detached process keeps writing to the file even after SSE dies.
  - `GET /admin/api/system/update` returns the log file contents (admin-only).
  - During the post-restart wait, the frontend polls the log endpoint alongside `/api/health` and replaces the displayed logs with the full file content as soon as the new process is reachable — surfacing the entire blackout chunk in one shot.

  Operators on existing hosts that have a global pm2 installed alongside the project-local one should run `npm uninstall -g pm2` after upgrading, then `./node_modules/.bin/pm2 update` once to align the daemon. New scaffolds are unaffected.

## 2.0.4

## 2.0.3

### Patch Changes

- Fix `npx @selvajs/cli` and `selva` commands failing with `sh: 1: cli: not found`. The published 2.0.2 package declared `bin` entries pointing to `./bin/cli.js` and `./bin/selva.js`, but those shim files were never committed and the published tarball had no executables. Adds the missing shims and a parse-only test that prevents the regression.

## 2.0.2

### Patch Changes

- f49433c: **Env-driven provider wiring.** New deployments no longer ship a `selva.config.js` — provider selection moved into the runtime, driven by `SELVA_AUTH_PROVIDER` / `SELVA_DATA_PROVIDER` / `SELVA_STORAGE_PROVIDER` in `.env`. Provider implementations remain bundled into `@selvajs/selva`; the only operator-facing files are `.env` and `ecosystem.config.cjs`.
  - `selva create` writes `.env` + `ecosystem.config.cjs` + `package.json`. The deployment `package.json` now lists only `@selvajs/cli`, `@selvajs/selva`, and `pm2`.
  - `selva migrate` detects existing deployments and (a) drops the now-bundled provider packages from `package.json`, (b) backs up and deletes any stale `selva.config.js`, and (c) rewrites `ecosystem.config.cjs` if it still points at `@selvajs/runtime`.
  - `selva doctor` checks for layout drift across all three of the above.
  - The escape hatch for custom providers is still `SELVA_CONFIG_PATH`: set it to a `.js` file exporting a `defineConfig()` result.

  Existing deployments: run `selva migrate` after updating. The CLI prints the full set of changes before applying them and saves `.bak` files for every file it touches.

## 2.0.1

### Patch Changes

- 1e63ec5: Rename the bootstrap bin from `create` to `cli` so `npx @selvajs/cli <dir>` resolves without needing `-p`. Previously the package shipped two bins (`create` + `selva`) and neither matched the unscoped package name, so npx failed with "could not determine executable to run" unless invoked as `npx -p @selvajs/cli create`. The `selva` operator bin is unchanged.

## 2.0.0

### Patch Changes

- 9cd112b: **v2.0.0 — consolidation release.** All four published packages now share one version, locked in fixed mode.
  - **CLI renamed:** `@selvajs/create` → `@selvajs/cli` (same bins, same behavior, more accurate name).
  - **Providers internalized:** `@selvajs/platform`, `@selvajs/local-provider`, `@selvajs/supabase-provider`, and `@selvajs/header-auth-provider` are no longer published. Their code is bundled into `@selvajs/selva`'s build artifact at compile time.
  - **Operator install simplified:** the only packages you install are `@selvajs/selva` (the app) and `@selvajs/cli` (the tool). Everything else is implementation detail.
  - **External UI consumers:** `@selvajs/ui` still publishes alongside `@selvajs/schemas` as a peer dependency for repos that consume the component library directly.

  See [`docs/Hotfix-CLI-Runtime.md`](https://github.com/VektorNode/selva/blob/main/docs/Hotfix-CLI-Runtime.md#migrating-an-existing-deployment-from-selvajscreate) for the one-time migration step on existing deployments.

> Renamed from `@selvajs/create` after 0.1.3. Earlier entries below were
> published under the old name.

## 0.1.3

### Patch Changes

- - `@selvajs/header-auth-provider`: new `BootstrapAllowlistPolicy` API and behavior change in `identifyFromHeaders`.
  - `@selvajs/selva`: new auto-bootstrap behavior and new page UI cases.
  - `@selvajs/cli`: CLI prompts and doctor improvements (no API surface change).
