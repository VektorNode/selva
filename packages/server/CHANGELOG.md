# @selvajs/server

## 3.2.0

### Minor Changes

- b83e0eb: A crashed server exits again, so pm2 restarts it. Selva's own `uncaughtException` listener had turned off Node's exit, and the process kept serving requests in an unknown state. The error is logged first and has up to 2 seconds to reach Sentry. An unhandled promise rejection is still only logged and reported.

  `@selvajs/platform`: `IErrorReporter` gains an optional `flush(timeoutMs)`. `@selvajs/server`: `SentryErrorReporter` implements it.

- 1aa144a: A solve no longer sees a value from an earlier solve. Rhino.Compute keeps a definition open between requests and changes only the inputs a request names, so an input left empty kept whatever the previous caller, possibly another user, had sent. Selva now names every input of the stored schema in every solve, and sends an empty tree for one that has neither a value nor a default. This works with the Compute servers already deployed.

  An empty input falls back to the value saved in the file. One case loses it: a Get Geometry, Get Point, Get Line or Get Plane whose default is computed by a component wired into it. Selva cannot read such a default, so the input now solves empty when nobody fills it.

  `@selvajs/compute`: `TreeBuilder.fromValues` and `TreeBuilder.fromInputParams` return a tree for every entry, empty when it has no value, instead of dropping the entry. A caller that wants an input left as it is must leave the entry out.

  `@selvajs/server`: `applySavedValues` and `savedValuesFromRecord` are exported from `/definitions`.

### Patch Changes

- Updated dependencies [4303059]
- Updated dependencies [b83e0eb]
- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
  - @selvajs/compute@5.2.0
  - @selvajs/platform@1.3.0
  - @selvajs/schemas@5.6.0
  - @selvajs/notifications@0.3.3

## 3.2.0-beta.1

### Minor Changes

- b83e0eb: A crashed server exits again, so pm2 restarts it. Selva's own `uncaughtException` listener had turned off Node's exit, and the process kept serving requests in an unknown state. The error is logged first and has up to 2 seconds to reach Sentry. An unhandled promise rejection is still only logged and reported.

  `@selvajs/platform`: `IErrorReporter` gains an optional `flush(timeoutMs)`. `@selvajs/server`: `SentryErrorReporter` implements it.

### Patch Changes

- Updated dependencies [b83e0eb]
  - @selvajs/platform@1.3.0-beta.1
  - @selvajs/notifications@0.3.3-beta.1

## 3.2.0-beta.0

### Minor Changes

- 1aa144a: A solve no longer sees a value from an earlier solve. Rhino.Compute keeps a definition open between requests and changes only the inputs a request names, so an input left empty kept whatever the previous caller, possibly another user, had sent. Selva now names every input of the stored schema in every solve, and sends an empty tree for one that has neither a value nor a default. This works with the Compute servers already deployed.

  An empty input falls back to the value saved in the file. One case loses it: a Get Geometry, Get Point, Get Line or Get Plane whose default is computed by a component wired into it. Selva cannot read such a default, so the input now solves empty when nobody fills it.

  `@selvajs/compute`: `TreeBuilder.fromValues` and `TreeBuilder.fromInputParams` return a tree for every entry, empty when it has no value, instead of dropping the entry. A caller that wants an input left as it is must leave the entry out.

  `@selvajs/server`: `applySavedValues` and `savedValuesFromRecord` are exported from `/definitions`.

### Patch Changes

- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
  - @selvajs/schemas@5.6.0-beta.0
  - @selvajs/compute@5.2.0-beta.0
  - @selvajs/platform@1.2.1-beta.0
  - @selvajs/notifications@0.3.3-beta.0

## 3.1.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

### Patch Changes

- 00d3d53: MCP clients can sign in again, and remote definitions load again. Both fetches passed undici 8's SSRF-guarded dispatcher to Node's built-in `fetch`, which is undici 7 on Node 24 and failed every request with "invalid onRequestStart method". They now use undici's own `fetch` through the new `fetchPinned` from `@selvajs/server/compute`.
- Updated dependencies [7ca825b]
- Updated dependencies [fc1edf9]
  - @selvajs/compute@5.1.1
  - @selvajs/platform@1.2.0
  - @selvajs/schemas@5.5.0
  - @selvajs/notifications@0.3.2

## 3.1.0-beta.2

### Patch Changes

- Updated dependencies [7ca825b]
  - @selvajs/compute@5.1.1-beta.0

## 3.1.0-beta.1

### Patch Changes

- 00d3d53: MCP clients can sign in again, and remote definitions load again. Both fetches passed undici 8's SSRF-guarded dispatcher to Node's built-in `fetch`, which is undici 7 on Node 24 and failed every request with "invalid onRequestStart method". They now use undici's own `fetch` through the new `fetchPinned` from `@selvajs/server/compute`.

## 3.1.0-beta.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

### Patch Changes

- Updated dependencies [fc1edf9]
  - @selvajs/platform@1.2.0-beta.0
  - @selvajs/schemas@5.5.0-beta.0
  - @selvajs/notifications@0.3.2-beta.0

## 3.0.0

### Major Changes

- d424587: `@selvajs/server/compute` no longer exports `assertStoredKeysReadable`, `assertKeyNotRetargeted`, `resolveApiKey` or `storedKeysById`. A merge rebuilt from them could skip the retarget check and send a stored key to a new URL. Call `mergeApiKeys(incoming, scopedStored)` instead: it runs both checks and returns the key to store for each submitted id. A write that saves a scope's servers whole passes every server in the set, with `apiKey` omitted for the ones it doesn't change.

### Minor Changes

- d424587: `/api/admin/compute` answers with the status its checks raise instead of a 500: 409 when a save would move a server to a new URL without its key re-entered, or would overwrite a key that can't be decrypted; 400 for an invalid server; 403 without `manage_compute`. `/api/admin/compute/actions` and `/api/admin/compute/status` answer 403 instead of 500 without `manage_compute` too. `@selvajs/server/compute` gains `mergeApiKeys`, the whole apiKey merge for one scope's write, which the admin route and `/api/v1/orgs/{orgId}/compute` now share.
- 37f3062: Definition versions show what is inside the file, not only its form. Checking or uploading a version lists the plugins it was saved with and which the Compute server lacks or runs at another version, obsolete components, and scripts or panels that look like they hold a secret. A plugin the server lacks blocks the upload, because its components would be dropped and solves would succeed with outputs missing; the uploader can override it, and the version list then shows "needs <plugin>" until the version is read again with the plugin installed. Comparing two versions shows, to editors only, plugins added or updated, components added and removed by type, scripts edited with lines added and removed and their code diff on request, values set on the canvas that changed, and rewiring. Script code is never stored: the inventory keeps per-line fingerprints and the diff reads both stored files through Compute.

  - `@selvajs/schemas`: `DocumentInventory` and its parts in `wire-schema.json`; `inventoryWarnings`, `inventoryWarningText`, `summarizeInventory`, `diffInventories`, `inventoryDiffToMarkdown`, `countLineChanges` and `diffLines`.
  - `@selvajs/compute`: `readSchemaResults` passes `inventory` through.
  - `@selvajs/platform`: `DefinitionVersion.inventory` and `inventorySummary`, and `IDefinitionStore.setVersionInventory`. Lists carry the summary, never the inventory.
  - `@selvajs/supabase-provider`: migration `20261116120000_selva_definition_version_inventory` adds `definition_versions.inventory` and `inventory_summary`.
  - `@selvajs/server`: `extractSchemaForUpload` returns `{ schema, inventory }`; `fetchExtraction`, `fetchScriptSources`; handlers `refreshVersionInventory` and `getVersionScriptDiff`. Check, upload and changes responses carry `inventory`.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/{versionId}/inventory`, `GET /api/v1/definitions/{guid}/versions/{versionId}/scripts/{scriptId}`, and `acceptMissingPlugins` on definition and version uploads.

  Needs the VektorNode Compute fork with FORK_CHANGES §26 and a Selva plugin that has `InventoryExtractor`. Older servers keep working without the inventory.

- b38182e: Accepting an invite claims it before granting anything, so an invite revoked while the account is being created no longer grants its permissions or membership. The OpenAPI document now describes the request bodies of PATCH `/definitions/{guid}`, POST `/publish` and POST `/share-links`; `@selvajs/server/api` exports them as `UpdateDefinitionBodySchema`, `PublishVersionBodySchema` and `CreateShareLinkBodySchema`.
- 3bbc0fe: The MCP server can do what an agent setting up a definition needs, without falling back to the REST API:

  - `selva_check_definition` lists the plugins a definition was saved with beside the versions its Compute server loaded, and names what will break: a missing plugin, a component the installed release lacks, obsolete components. `selva_recheck_definition` reads it again after an install. A solve that reports errors points at it.
  - `selva_update_definition` edits the name, description, category and tags, and moves a definition to another project, by id or name.
  - `selva_capture_preview` solves and renders the result in Selva's viewer, headless on the server, and returns the picture. `selva_set_cover_image` makes a preview (or a given image) the cover and shows the stored result; `selva_get_cover_image` shows the current one. Rendering needs a Chromium: `npx playwright install --with-deps chromium`, or `MCP_PREVIEW_BROWSER`.
  - `selva_list_project_members` and `selva_create_project`.
  - `selva_solve` returns a download link per output file instead of only its name, and clients that show MCP Apps draw the geometry in a 3D view.
  - Listing and describing a definition say whether it can be solved (it has a live version) apart from whether the library lists it, instead of a `draft` status that read as "can't run".

  `GET /api/v1/definitions/{guid}/image` returns the cover to an API key; `coverImage` is a browser URL that needs a session. A version's inventory records components the Compute server could not load, and its report gains `plugins` and `extractedWith`.

- 3bbc0fe: More MCP tools, and what they needed underneath:

  - `selva_check_upload`, `selva_upload_version` and `selva_create_definition` take a `.gh` or `.ghx` as base64. `selva_solve`, `selva_describe_definition` and `selva_capture_preview` take `version: 'draft'` or a version id, to try an upload before publishing it.
  - `selva_list_versions` and `selva_compare_versions` show the history and what each version changed, in the form and inside the file. Rolling back is `selva_publish_definition` with an older id.
  - `selva_describe_definition` lays the form out by group, with each group's description, number units, the conditions that show or hide an input, and output descriptions.
  - The 3D view in MCP Apps clients draws the definition's inputs beside the geometry, to change and solve again.
  - `selva_capture_preview` renders with the look and background the definition opens in, lit by the app's HDR.
  - File links, geometry and previews are kept in the storage provider, so they survive a restart and work across instances.
  - An upload whose file uses a component the Compute server's plugin release lacks is refused like one with a missing plugin, unless `acceptMissingPlugins`; the version summary lists such components as `unloadedComponents`.
  - `GET /api/v1/projects/{id}/members` returns each member's `displayName`. Uploads are marked `x-long-running`, so MCP clients give them the solve timeout.

- cf8715c: `createOAuthServer` takes `registeredClientScopes`, all a DCR or CIMD client can be granted, drawn from `REGISTERABLE_SCOPES` (`read`, `solve`, `write`) and defaulting to `['read', 'solve']`. It throws on a scope outside that list or a list without `read`. `OAUTH_SCOPES` gains `write`, mapped to `write:all`. `write:all` covers `upload` and `create_projects` at `/api/v1` and can delete projects and definitions, so enabling `write` hands a look-alike client both.

  The server exposes `registeredScopes` for the MCP 401 challenge, and its discovery documents advertise only scopes some client can be granted. `consentChoices` offers `write` with and without `solve` (`write_and_solve`), and `consentOffer` looks up the acting org once for all levels.

  Selva serves the discovery documents from its OAuth server, answering 503 when OAuth isn't configured. The consent page never preselects a level that can delete.

- e8417c4: `isUsableCachedSchema` accepts a stored schema in an older minor of the current major (`2.19.0` under `2.20.0`) without an extraction time, so a minor `UI_SCHEMA_VERSION` bump no longer sends every definition read back to Compute. An older major still needs an extraction within the recheck window. `isOlderMinorSchemaVersion` is exported from `@selvajs/server/definitions`.
- d7ae508: **Finding people and seeing their access is now in one place.**

  - **People replaces Admin → Users.** Each row shows the person's role, instance permissions, projects and last sign-in. Search matches name, email, ID, organization and project, and you can filter by organization, instance permission and status.
  - **Every person has their own page** with a link you can share. It shows their organizations, projects and platform project grants.
  - **Manage access from that page.** Change instance permissions, and their role, permissions or membership in your current organization. Add them to projects, remove them, or change what they can do in each. Instance admins can do this for any project listed; others only for projects they own.
  - **Invites moved to People.** Team → Members now redirects there for anyone who can manage instance users. Organization admins without that permission keep Team → Members.
  - **Private projects stay private.** If you aren't a member of one, People counts it but doesn't show its name or let you change it.
  - **One Settings area on single-organization instances** (`tenancy: 'single'`). Admin and Team merge into one menu, and organization filters and labels are hidden. Multi-organization instances keep both areas.

  For integrators: `GET /api/admin/users/{id}/access` returns a person's access, and `@selvajs/server/organizations` adds `getUserAccess`, `listMembershipsByUser` and `listProjectsByUser`.

- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.
- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

- 5c0adaf: A definition page no longer waits on Rhino.Compute when its version has a stored schema. The loader serves the stored schema at once and reads the file's saved input values (`/io`) behind it, so a large definition no longer holds the page past a reverse proxy's timeout (504). Concurrent loads share one read, and a failed read waits a minute before the next.

  A version with no renderable stored schema waits at most `renderWaitMs` (default 20 s), then fails as `connect` (503) while the read finishes for the retry.

  Uploads store the file's saved values as input defaults (`extractSchemaForUpload` in `@selvajs/server/definitions`). A version uploaded before this release shows the defaults from its last schema sync on its first render, until the background read lands.

- 692d4dc: Retention for audit events and solve metrics. `SELVA_AUDIT_RETENTION_DAYS` and `SELVA_SOLVE_METRICS_RETENTION_DAYS` (default 0: kept forever) set how long rows are kept; a janitor purges older ones at start and then daily. `IDataProvider.purgeExpired` is new and optional (`SupabaseDataProvider` implements it); `startRetentionJanitor` and `resolveRetentionPolicy` are exported from `@selvajs/server/ops`.
- a8fa171: A definition page waiting for Rhino.Compute to read the file's saved values now keeps checking for as long as the read runs, instead of giving up after two minutes. A large definition could finish reading just after the page gave up, which left its inputs at 0 until a reload. `createDefinitionLoader`'s result gains `defaultsReading`: true while a Compute read of the saved values is running.
- 9cb820f: A definition page that opens before Rhino.Compute has read the file's saved values now says so. It keeps checking for about two minutes, then puts the values into every input the user has not changed and solves again. `createDefinitionLoader`'s result gains `defaultsPending`.

  The Selva app built a new definition loader for every page load, so the loader forgot the saved values it had read, sent the file to Compute on each load, and never paused after a failed read. Forms then opened with stale or empty defaults whenever the stored schema lacked them. The app now keeps one loader.

- 692d4dc: `SolveEngine.solve` takes `boundValues`: values for `server`-sourced inputs, by input id, that the host resolved. They fill the input tree in place of the schema default; posted `values` still never reach such an input. `resolveBoundValues(schema, resolver, ctx, scope)` in `@selvajs/server/compute` builds them from an `IBindingResolver` in one batched call. A host no longer needs to clear `serverSourced` to fill these inputs.
- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

- f91c33f: Uploading a large definition no longer lists every input as `default X → none`. An upload waited 5 seconds for Compute to read the file's saved values, and a large file takes longer. It now waits up to 45 seconds, and the check and the upload that follows share one read, so a file too slow for the check is read by the time it is uploaded.

  When the values still are not read, the changes leave defaults out and the dialog says so. `extractSchemaForUpload` and the check and upload responses gain `defaultsPending`.

- 1bc53ef: Definition versions show what they change. Uploading a new version checks the file through Compute before anything is saved and lists its changes against the version it follows: inputs and outputs added, removed or changed, sorted into breaking, notable and cosmetic. Breaking changes (a removed input, a changed type, a removed option or a narrower range) need a confirmation before the upload. Release notes take Markdown up to 10,000 characters, with a preview and a one-click insert of the detected changes, and every version in the list opens to its notes and its changes against the version before, or any other version.

  - `@selvajs/schemas`: `diffSchemas(before, after)` and `schemaDiffToMarkdown(diff)`. Inputs and outputs match by parameter id, so a rename is a change and a recreated parameter is a removal plus an addition.
  - `@selvajs/platform`: `MAX_CHANGE_NOTE_LENGTH`.
  - `@selvajs/server`: `checkVersion` and `getVersionChanges` handlers. `uploadVersion` returns `base` and `changes` beside `version`, refuses a note over the limit instead of cutting it at 1,000 characters, and stores notes with LF line endings.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/check` and `GET /api/v1/definitions/{guid}/versions/{versionId}/changes?against=`.

### Patch Changes

- 853051a: A signed-in user's solves of a stored definition carry `X-Session-Id`, so a compute server running the VektorNode fork's session affinity sends them back to the child holding that user's warm document. The id is an HMAC of the user and definition under `SELVA_HMAC_KEY`; share-link and remote-URL solves send none, and other servers ignore it. From a browser, the server must allow `X-Session-Id` in CORS. `ComputeConfig`, `SolveOptions` and `SchedulerSolveOptions` gain `sessionId`, which throws `INVALID_CONFIG` unless it is 1 to 128 characters from `!` to `~`, before the solve queues or loads its definition; `SolveEngineSolveArgs` gains `sessionId`. None of the caches key on it. `ServerTiming` gains `affinity`, the fork's routing outcome (`hit`, `claimed`, `spilled`, `none`), which Selva forwards as `rhino_affinity` and prints in its compute debug log.

  `SolveOptions` and `SchedulerSolveOptions` gain per-solve `headers`, which replace a client config header of any casing. Selva sends `X-Selva-Definition` with each solve, so a warm client no longer stamps every solve with the first definition it served. `SolveEngine.getClient` and `ClientCache.getClient` drop their `definitionGuid` option, and `getIO` requests no longer carry the header.

- d424587: The console logger used when `pino` isn't installed now redacts credential fields (`apiKey`, `authorization`, `password` and the rest of the list) the way the pino logger does. Both now redact every listed name one level deep, `api_key` and `cookie` included.
- 62435f1: An invite stops working once its sender could no longer send it. Acceptance used to check only that the sender was enabled and still in the org, so an owner or instance admin could park that authority in an invite to a second address, be demoted, and take it back within the invite's 7 days. `inviterStillVouches` now re-runs the mint gates: `manage_org_members`, the owner boundary for owner and admin invites, and `instance_admin` for platform permissions. A resent invite now names the resender as its sender, so resending after the original sender left produces a link that works. The self-update launcher writes its runner with `mktemp` instead of the fixed `/tmp/selva-update-runner.sh`, which another local account could plant and have run as the app user.
- d424587: `GET /api/v1/orgs/{orgId}/invites` refuses an API key with 403, as creating and resending invites already did: the list holds invitee email addresses. Revoking an invite and changing org branding still work with a key, since neither grants access.
- c6dc6d1: Invite and API-token mails name the host's product (`deps.instanceName`) instead of "Selva", and a host can replace their wording per kind with `depsFromConfig(..., { mailTemplates: { invite, apiTokenCreated } })`. `renderUrlFallback` takes an optional label. Defaults are unchanged.
- 692d4dc: `revokeUnredeemedConsentToken` reads the consent key as system. It runs after the code's lifetime, when the consenting session's JWT may have expired, so on Supabase the RLS read failed and the abandoned key stayed live. A failed revoke is now logged instead of swallowed.
- b38182e: Store fixes across both providers:

  - `markAccepted` refuses an expired invite.
  - A share link stops counting solves once its definition is deleted. On Supabase this is a new migration: run `npx selva-supabase` and `supabase db push`.
  - Supabase emits `definition.deleted` only when a row was deleted, and `listUsers` and the audit query clamp their limit (`limit: 0` returns one row; the audit default is now 50).
  - Local's `revoke` of an unknown share link is a 404, and local storage refuses a bad path with `ProviderError` 400.
  - Supabase has no platform-project grants, so provider setup now fails when `ENABLE_PLATFORM_PROJECTS` is on. `IPlatformProjectGrantStore` gains an optional `unsupported` marker.

- e256605: A schema extracted from a Compute plugin behind the app (an older format, or none from a plugin
  before 2.12.0) is now cached for 24 h instead of re-extracted on every render, which cost a Compute
  round trip per load. It is kept in process as well as persisted, so the window holds when the
  caller cannot write the row. A warning names the emitted and expected formats once per window:
  update the plugin. A plugin upgrade takes effect within a day.
- 62435f1: **Supabase: signed-in sessions can no longer write to `selva` tables.** The anon key is publishable, so a user could call PostgREST with their own session JWT, and the RLS write policies allowed more than the app does: a version row naming another tenant's `.gh` (which Selva then solved or deleted with the service role), a project moved into another org or made public, a user added to an org without an invite, a removed project creator re-seated as owner, org compute servers written past the feature flag and the URL guard, and self-minted API tokens. Migration `20261113120000` revokes INSERT, UPDATE and DELETE from `anon` and `authenticated`, drops the write policies, and revokes EXECUTE on the functions that write. The stores now write with the service role after the app's checks; reads still run as the caller under RLS.

  Fixed along the way, because they came from the same split: deleting a project left its definitions live with working share links; revoking an invite an admin could not have issued answered 204 and did nothing; org branding changed the stored image before a refused update; a project slug clash was never retried with a suffix; a deleted org's slug could not be reused.

  Migration `20261113130000` takes tenant content away from `instance_admin` at the database: a staff session could read every tenant's private projects, definitions and schemas through PostgREST with no audit event, although the access rules give staff no bypass on content. Management data (orgs, rosters, invites, the share-link roster) stays readable, and the management guards now load a project as system for an instance admin.

  New in the schema: a version's `file_key` must be `definitions/{guid}/versions/v{n}.{ext}` (existing rows are not checked), a project cannot change org, and new tables start with no grants.

  **Upgrade order: update the app, then `npx supabase db push`.** The new app runs on the old schema and shows the migrations as pending in `/admin/system` until they are pushed. An older app on the new schema has every write refused, so `selva.dataFormat` goes to 3 and the updater will not install an earlier release afterwards. Host apps that write `selva` tables through the stores need no change; one that wrote them with a user-scoped client must use the stores or the service role.

- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

- 62435f1: Deleting or disabling a user no longer leaves a gap nobody can repair. Disable now refuses an org's only owner, as delete does, and neither they nor an owner stepping down or being removed count a disabled co-owner as the one who stays. Both run their owner check inside the org's member-change queue, so an owner stepping down while their co-owner is deleted cannot leave the org without one. A disable or delete that fails gives the target their `instance_admin` grant back. Delete erases the user's data before the identity, so a retry after a failed erasure finishes the job instead of answering 404 with the data still there, then erases again for what the user's live session wrote meanwhile. `@selvajs/server/handlers` exports `serializeOwnerChanges` and `orgHasAnotherOwner`.

  Supabase: a sign-out, disable or delete on one instance now ends that user's sessions there on their next request, instead of up to 60 seconds later. Other instances still take up to `revalidateMs`.

- Updated dependencies [41a4c29]
- Updated dependencies [df6905f]
- Updated dependencies [853051a]
- Updated dependencies [6d8dc82]
- Updated dependencies [6ef880e]
- Updated dependencies [37f3062]
- Updated dependencies [692d4dc]
- Updated dependencies [02f41e4]
- Updated dependencies [c6dc6d1]
- Updated dependencies [1781cb5]
- Updated dependencies [3bbc0fe]
- Updated dependencies [3bbc0fe]
- Updated dependencies [81a6dd2]
- Updated dependencies [565e9fd]
- Updated dependencies [8602332]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [32a5f6f]
- Updated dependencies [b38182e]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [d424587]
- Updated dependencies [b38182e]
- Updated dependencies [62435f1]
- Updated dependencies [d424587]
- Updated dependencies [dc2ea57]
- Updated dependencies [692d4dc]
- Updated dependencies [62435f1]
- Updated dependencies [28e2b9a]
- Updated dependencies [d424587]
- Updated dependencies [1bc53ef]
  - @selvajs/compute@5.1.0
  - @selvajs/schemas@5.4.0
  - @selvajs/platform@1.1.0
  - @selvajs/notifications@0.3.1

## 3.0.0-beta.17

### Minor Changes

- d7ae508: **Finding people and seeing their access is now in one place.**

  - **People replaces Admin → Users.** Each row shows the person's role, instance permissions, projects and last sign-in. Search matches name, email, ID, organization and project, and you can filter by organization, instance permission and status.
  - **Every person has their own page** with a link you can share. It shows their organizations, projects and platform project grants.
  - **Manage access from that page.** Change instance permissions, and their role, permissions or membership in your current organization. Add them to projects, remove them, or change what they can do in each. Instance admins can do this for any project listed; others only for projects they own.
  - **Invites moved to People.** Team → Members now redirects there for anyone who can manage instance users. Organization admins without that permission keep Team → Members.
  - **Private projects stay private.** If you aren't a member of one, People counts it but doesn't show its name or let you change it.
  - **One Settings area on single-organization instances** (`tenancy: 'single'`). Admin and Team merge into one menu, and organization filters and labels are hidden. Multi-organization instances keep both areas.

  For integrators: `GET /api/admin/users/{id}/access` returns a person's access, and `@selvajs/server/organizations` adds `getUserAccess`, `listMembershipsByUser` and `listProjectsByUser`.

## 3.0.0-beta.16

### Minor Changes

- a8fa171: A definition page waiting for Rhino.Compute to read the file's saved values now keeps checking for as long as the read runs, instead of giving up after two minutes. A large definition could finish reading just after the page gave up, which left its inputs at 0 until a reload. `createDefinitionLoader`'s result gains `defaultsReading`: true while a Compute read of the saved values is running.

## 3.0.0-beta.15

### Minor Changes

- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

### Patch Changes

- Updated dependencies [dc2ea57]
  - @selvajs/platform@1.1.0-beta.9
  - @selvajs/notifications@0.3.1-beta.10

## 3.0.0-beta.14

### Minor Changes

- 3bbc0fe: The MCP server can do what an agent setting up a definition needs, without falling back to the REST API:

  - `selva_check_definition` lists the plugins a definition was saved with beside the versions its Compute server loaded, and names what will break: a missing plugin, a component the installed release lacks, obsolete components. `selva_recheck_definition` reads it again after an install. A solve that reports errors points at it.
  - `selva_update_definition` edits the name, description, category and tags, and moves a definition to another project, by id or name.
  - `selva_capture_preview` solves and renders the result in Selva's viewer, headless on the server, and returns the picture. `selva_set_cover_image` makes a preview (or a given image) the cover and shows the stored result; `selva_get_cover_image` shows the current one. Rendering needs a Chromium: `npx playwright install --with-deps chromium`, or `MCP_PREVIEW_BROWSER`.
  - `selva_list_project_members` and `selva_create_project`.
  - `selva_solve` returns a download link per output file instead of only its name, and clients that show MCP Apps draw the geometry in a 3D view.
  - Listing and describing a definition say whether it can be solved (it has a live version) apart from whether the library lists it, instead of a `draft` status that read as "can't run".

  `GET /api/v1/definitions/{guid}/image` returns the cover to an API key; `coverImage` is a browser URL that needs a session. A version's inventory records components the Compute server could not load, and its report gains `plugins` and `extractedWith`.

- 3bbc0fe: More MCP tools, and what they needed underneath:

  - `selva_check_upload`, `selva_upload_version` and `selva_create_definition` take a `.gh` or `.ghx` as base64. `selva_solve`, `selva_describe_definition` and `selva_capture_preview` take `version: 'draft'` or a version id, to try an upload before publishing it.
  - `selva_list_versions` and `selva_compare_versions` show the history and what each version changed, in the form and inside the file. Rolling back is `selva_publish_definition` with an older id.
  - `selva_describe_definition` lays the form out by group, with each group's description, number units, the conditions that show or hide an input, and output descriptions.
  - The 3D view in MCP Apps clients draws the definition's inputs beside the geometry, to change and solve again.
  - `selva_capture_preview` renders with the look and background the definition opens in, lit by the app's HDR.
  - File links, geometry and previews are kept in the storage provider, so they survive a restart and work across instances.
  - An upload whose file uses a component the Compute server's plugin release lacks is refused like one with a missing plugin, unless `acceptMissingPlugins`; the version summary lists such components as `unloadedComponents`.
  - `GET /api/v1/projects/{id}/members` returns each member's `displayName`. Uploads are marked `x-long-running`, so MCP clients give them the solve timeout.

### Patch Changes

- Updated dependencies [3bbc0fe]
- Updated dependencies [3bbc0fe]
  - @selvajs/schemas@5.4.0-beta.6

## 3.0.0-beta.13

### Patch Changes

- c6dc6d1: Invite and API-token mails name the host's product (`deps.instanceName`) instead of "Selva", and a host can replace their wording per kind with `depsFromConfig(..., { mailTemplates: { invite, apiTokenCreated } })`. `renderUrlFallback` takes an optional label. Defaults are unchanged.
- Updated dependencies [c6dc6d1]
  - @selvajs/notifications@0.3.1-beta.9

## 3.0.0-beta.12

### Minor Changes

- f91c33f: Uploading a large definition no longer lists every input as `default X → none`. An upload waited 5 seconds for Compute to read the file's saved values, and a large file takes longer. It now waits up to 45 seconds, and the check and the upload that follows share one read, so a file too slow for the check is read by the time it is uploaded.

  When the values still are not read, the changes leave defaults out and the dialog says so. `extractSchemaForUpload` and the check and upload responses gain `defaultsPending`.

## 3.0.0-beta.11

### Minor Changes

- 9cb820f: A definition page that opens before Rhino.Compute has read the file's saved values now says so. It keeps checking for about two minutes, then puts the values into every input the user has not changed and solves again. `createDefinitionLoader`'s result gains `defaultsPending`.

  The Selva app built a new definition loader for every page load, so the loader forgot the saved values it had read, sent the file to Compute on each load, and never paused after a failed read. Forms then opened with stale or empty defaults whenever the stored schema lacked them. The app now keeps one loader.

## 3.0.0-beta.10

### Minor Changes

- e8417c4: `isUsableCachedSchema` accepts a stored schema in an older minor of the current major (`2.19.0` under `2.20.0`) without an extraction time, so a minor `UI_SCHEMA_VERSION` bump no longer sends every definition read back to Compute. An older major still needs an extraction within the recheck window. `isOlderMinorSchemaVersion` is exported from `@selvajs/server/definitions`.
- 692d4dc: Retention for audit events and solve metrics. `SELVA_AUDIT_RETENTION_DAYS` and `SELVA_SOLVE_METRICS_RETENTION_DAYS` (default 0: kept forever) set how long rows are kept; a janitor purges older ones at start and then daily. `IDataProvider.purgeExpired` is new and optional (`SupabaseDataProvider` implements it); `startRetentionJanitor` and `resolveRetentionPolicy` are exported from `@selvajs/server/ops`.
- 692d4dc: `SolveEngine.solve` takes `boundValues`: values for `server`-sourced inputs, by input id, that the host resolved. They fill the input tree in place of the schema default; posted `values` still never reach such an input. `resolveBoundValues(schema, resolver, ctx, scope)` in `@selvajs/server/compute` builds them from an `IBindingResolver` in one batched call. A host no longer needs to clear `serverSourced` to fill these inputs.

### Patch Changes

- 692d4dc: `revokeUnredeemedConsentToken` reads the consent key as system. It runs after the code's lifetime, when the consenting session's JWT may have expired, so on Supabase the RLS read failed and the abandoned key stayed live. A failed revoke is now logged instead of swallowed.
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
  - @selvajs/platform@1.1.0-beta.7
  - @selvajs/notifications@0.3.1-beta.7

## 3.0.0-beta.9

### Minor Changes

- 37f3062: Definition versions show what is inside the file, not only its form. Checking or uploading a version lists the plugins it was saved with and which the Compute server lacks or runs at another version, obsolete components, and scripts or panels that look like they hold a secret. A plugin the server lacks blocks the upload, because its components would be dropped and solves would succeed with outputs missing; the uploader can override it, and the version list then shows "needs <plugin>" until the version is read again with the plugin installed. Comparing two versions shows, to editors only, plugins added or updated, components added and removed by type, scripts edited with lines added and removed and their code diff on request, values set on the canvas that changed, and rewiring. Script code is never stored: the inventory keeps per-line fingerprints and the diff reads both stored files through Compute.

  - `@selvajs/schemas`: `DocumentInventory` and its parts in `wire-schema.json`; `inventoryWarnings`, `inventoryWarningText`, `summarizeInventory`, `diffInventories`, `inventoryDiffToMarkdown`, `countLineChanges` and `diffLines`.
  - `@selvajs/compute`: `readSchemaResults` passes `inventory` through.
  - `@selvajs/platform`: `DefinitionVersion.inventory` and `inventorySummary`, and `IDefinitionStore.setVersionInventory`. Lists carry the summary, never the inventory.
  - `@selvajs/supabase-provider`: migration `20261116120000_selva_definition_version_inventory` adds `definition_versions.inventory` and `inventory_summary`.
  - `@selvajs/server`: `extractSchemaForUpload` returns `{ schema, inventory }`; `fetchExtraction`, `fetchScriptSources`; handlers `refreshVersionInventory` and `getVersionScriptDiff`. Check, upload and changes responses carry `inventory`.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/{versionId}/inventory`, `GET /api/v1/definitions/{guid}/versions/{versionId}/scripts/{scriptId}`, and `acceptMissingPlugins` on definition and version uploads.

  Needs the VektorNode Compute fork with FORK_CHANGES §26 and a Selva plugin that has `InventoryExtractor`. Older servers keep working without the inventory.

- 1bc53ef: Definition versions show what they change. Uploading a new version checks the file through Compute before anything is saved and lists its changes against the version it follows: inputs and outputs added, removed or changed, sorted into breaking, notable and cosmetic. Breaking changes (a removed input, a changed type, a removed option or a narrower range) need a confirmation before the upload. Release notes take Markdown up to 10,000 characters, with a preview and a one-click insert of the detected changes, and every version in the list opens to its notes and its changes against the version before, or any other version.

  - `@selvajs/schemas`: `diffSchemas(before, after)` and `schemaDiffToMarkdown(diff)`. Inputs and outputs match by parameter id, so a rename is a change and a recreated parameter is a removal plus an addition.
  - `@selvajs/platform`: `MAX_CHANGE_NOTE_LENGTH`.
  - `@selvajs/server`: `checkVersion` and `getVersionChanges` handlers. `uploadVersion` returns `base` and `changes` beside `version`, refuses a note over the limit instead of cutting it at 1,000 characters, and stores notes with LF line endings.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/check` and `GET /api/v1/definitions/{guid}/versions/{versionId}/changes?against=`.

### Patch Changes

- Updated dependencies [37f3062]
- Updated dependencies [1bc53ef]
  - @selvajs/schemas@5.4.0-beta.3
  - @selvajs/compute@5.1.0-beta.2
  - @selvajs/platform@1.1.0-beta.6
  - @selvajs/notifications@0.3.1-beta.6

## 3.0.0-beta.8

### Patch Changes

- 62435f1: An invite stops working once its sender could no longer send it. Acceptance used to check only that the sender was enabled and still in the org, so an owner or instance admin could park that authority in an invite to a second address, be demoted, and take it back within the invite's 7 days. `inviterStillVouches` now re-runs the mint gates: `manage_org_members`, the owner boundary for owner and admin invites, and `instance_admin` for platform permissions. A resent invite now names the resender as its sender, so resending after the original sender left produces a link that works. The self-update launcher writes its runner with `mktemp` instead of the fixed `/tmp/selva-update-runner.sh`, which another local account could plant and have run as the app user.
- 62435f1: **Supabase: signed-in sessions can no longer write to `selva` tables.** The anon key is publishable, so a user could call PostgREST with their own session JWT, and the RLS write policies allowed more than the app does: a version row naming another tenant's `.gh` (which Selva then solved or deleted with the service role), a project moved into another org or made public, a user added to an org without an invite, a removed project creator re-seated as owner, org compute servers written past the feature flag and the URL guard, and self-minted API tokens. Migration `20261113120000` revokes INSERT, UPDATE and DELETE from `anon` and `authenticated`, drops the write policies, and revokes EXECUTE on the functions that write. The stores now write with the service role after the app's checks; reads still run as the caller under RLS.

  Fixed along the way, because they came from the same split: deleting a project left its definitions live with working share links; revoking an invite an admin could not have issued answered 204 and did nothing; org branding changed the stored image before a refused update; a project slug clash was never retried with a suffix; a deleted org's slug could not be reused.

  Migration `20261113130000` takes tenant content away from `instance_admin` at the database: a staff session could read every tenant's private projects, definitions and schemas through PostgREST with no audit event, although the access rules give staff no bypass on content. Management data (orgs, rosters, invites, the share-link roster) stays readable, and the management guards now load a project as system for an instance admin.

  New in the schema: a version's `file_key` must be `definitions/{guid}/versions/v{n}.{ext}` (existing rows are not checked), a project cannot change org, and new tables start with no grants.

  **Upgrade order: update the app, then `npx supabase db push`.** The new app runs on the old schema and shows the migrations as pending in `/admin/system` until they are pushed. An older app on the new schema has every write refused, so `selva.dataFormat` goes to 3 and the updater will not install an earlier release afterwards. Host apps that write `selva` tables through the stores need no change; one that wrote them with a user-scoped client must use the stores or the service role.

- 62435f1: Deleting or disabling a user no longer leaves a gap nobody can repair. Disable now refuses an org's only owner, as delete does, and neither they nor an owner stepping down or being removed count a disabled co-owner as the one who stays. Both run their owner check inside the org's member-change queue, so an owner stepping down while their co-owner is deleted cannot leave the org without one. A disable or delete that fails gives the target their `instance_admin` grant back. Delete erases the user's data before the identity, so a retry after a failed erasure finishes the job instead of answering 404 with the data still there, then erases again for what the user's live session wrote meanwhile. `@selvajs/server/handlers` exports `serializeOwnerChanges` and `orgHasAnotherOwner`.

  Supabase: a sign-out, disable or delete on one instance now ends that user's sessions there on their next request, instead of up to 60 seconds later. Other instances still take up to `revalidateMs`.

- Updated dependencies [62435f1]
- Updated dependencies [62435f1]
  - @selvajs/platform@1.1.0-beta.5
  - @selvajs/notifications@0.3.1-beta.5

## 3.0.0-beta.7

### Patch Changes

- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

- Updated dependencies [28e2b9a]
  - @selvajs/platform@1.1.0-beta.4
  - @selvajs/notifications@0.3.1-beta.4

## 3.0.0-beta.6

### Minor Changes

- 5c0adaf: A definition page no longer waits on Rhino.Compute when its version has a stored schema. The loader serves the stored schema at once and reads the file's saved input values (`/io`) behind it, so a large definition no longer holds the page past a reverse proxy's timeout (504). Concurrent loads share one read, and a failed read waits a minute before the next.

  A version with no renderable stored schema waits at most `renderWaitMs` (default 20 s), then fails as `connect` (503) while the read finishes for the retry.

  Uploads store the file's saved values as input defaults (`extractSchemaForUpload` in `@selvajs/server/definitions`). A version uploaded before this release shows the defaults from its last schema sync on its first render, until the background read lands.

## 3.0.0-beta.5

### Patch Changes

- e256605: A schema extracted from a Compute plugin behind the app (an older format, or none from a plugin
  before 2.12.0) is now cached for 24 h instead of re-extracted on every render, which cost a Compute
  round trip per load. It is kept in process as well as persisted, so the window holds when the
  caller cannot write the row. A warning names the emitted and expected formats once per window:
  update the plugin. A plugin upgrade takes effect within a day.

## 3.0.0-beta.4

### Minor Changes

- cf8715c: `createOAuthServer` takes `registeredClientScopes`, all a DCR or CIMD client can be granted, drawn from `REGISTERABLE_SCOPES` (`read`, `solve`, `write`) and defaulting to `['read', 'solve']`. It throws on a scope outside that list or a list without `read`. `OAUTH_SCOPES` gains `write`, mapped to `write:all`. `write:all` covers `upload` and `create_projects` at `/api/v1` and can delete projects and definitions, so enabling `write` hands a look-alike client both.

  The server exposes `registeredScopes` for the MCP 401 challenge, and its discovery documents advertise only scopes some client can be granted. `consentChoices` offers `write` with and without `solve` (`write_and_solve`), and `consentOffer` looks up the acting org once for all levels.

  Selva serves the discovery documents from its OAuth server, answering 503 when OAuth isn't configured. The consent page never preselects a level that can delete.

## 3.0.0-beta.3

### Minor Changes

- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

### Patch Changes

- Updated dependencies [32a5f6f]
  - @selvajs/schemas@5.4.0-beta.2
  - @selvajs/compute@5.1.0-beta.1
  - @selvajs/platform@1.1.0-beta.3
  - @selvajs/notifications@0.3.1-beta.3

## 3.0.0-beta.2

### Patch Changes

- 853051a: A signed-in user's solves of a stored definition carry `X-Session-Id`, so a compute server running the VektorNode fork's session affinity sends them back to the child holding that user's warm document. The id is an HMAC of the user and definition under `SELVA_HMAC_KEY`; share-link and remote-URL solves send none, and other servers ignore it. From a browser, the server must allow `X-Session-Id` in CORS. `ComputeConfig`, `SolveOptions` and `SchedulerSolveOptions` gain `sessionId`, which throws `INVALID_CONFIG` unless it is 1 to 128 characters from `!` to `~`, before the solve queues or loads its definition; `SolveEngineSolveArgs` gains `sessionId`. None of the caches key on it. `ServerTiming` gains `affinity`, the fork's routing outcome (`hit`, `claimed`, `spilled`, `none`), which Selva forwards as `rhino_affinity` and prints in its compute debug log.

  `SolveOptions` and `SchedulerSolveOptions` gain per-solve `headers`, which replace a client config header of any casing. Selva sends `X-Selva-Definition` with each solve, so a warm client no longer stamps every solve with the first definition it served. `SolveEngine.getClient` and `ClientCache.getClient` drop their `definitionGuid` option, and `getIO` requests no longer carry the header.

- Updated dependencies [853051a]
  - @selvajs/compute@5.1.0-beta.0

## 3.0.0-beta.1

### Major Changes

- d424587: `@selvajs/server/compute` no longer exports `assertStoredKeysReadable`, `assertKeyNotRetargeted`, `resolveApiKey` or `storedKeysById`. A merge rebuilt from them could skip the retarget check and send a stored key to a new URL. Call `mergeApiKeys(incoming, scopedStored)` instead: it runs both checks and returns the key to store for each submitted id. A write that saves a scope's servers whole passes every server in the set, with `apiKey` omitted for the ones it doesn't change.

### Minor Changes

- d424587: `/api/admin/compute` answers with the status its checks raise instead of a 500: 409 when a save would move a server to a new URL without its key re-entered, or would overwrite a key that can't be decrypted; 400 for an invalid server; 403 without `manage_compute`. `/api/admin/compute/actions` and `/api/admin/compute/status` answer 403 instead of 500 without `manage_compute` too. `@selvajs/server/compute` gains `mergeApiKeys`, the whole apiKey merge for one scope's write, which the admin route and `/api/v1/orgs/{orgId}/compute` now share.

### Patch Changes

- d424587: The console logger used when `pino` isn't installed now redacts credential fields (`apiKey`, `authorization`, `password` and the rest of the list) the way the pino logger does. Both now redact every listed name one level deep, `api_key` and `cookie` included.
- d424587: `GET /api/v1/orgs/{orgId}/invites` refuses an API key with 403, as creating and resending invites already did: the list holds invitee email addresses. Revoking an invite and changing org branding still work with a key, since neither grants access.
- Updated dependencies [d424587]
- Updated dependencies [d424587]
- Updated dependencies [d424587]
  - @selvajs/schemas@5.3.1-beta.1
  - @selvajs/platform@1.1.0-beta.2
  - @selvajs/notifications@0.3.1-beta.2

## 2.1.0-beta.0

### Minor Changes

- b38182e: Accepting an invite claims it before granting anything, so an invite revoked while the account is being created no longer grants its permissions or membership. The OpenAPI document now describes the request bodies of PATCH `/definitions/{guid}`, POST `/publish` and POST `/share-links`; `@selvajs/server/api` exports them as `UpdateDefinitionBodySchema`, `PublishVersionBodySchema` and `CreateShareLinkBodySchema`.
- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.

### Patch Changes

- b38182e: Store fixes across both providers:

  - `markAccepted` refuses an expired invite.
  - A share link stops counting solves once its definition is deleted. On Supabase this is a new migration: run `npx selva-supabase` and `supabase db push`.
  - Supabase emits `definition.deleted` only when a row was deleted, and `listUsers` and the audit query clamp their limit (`limit: 0` returns one row; the audit default is now 50).
  - Local's `revoke` of an unknown share link is a 404, and local storage refuses a bad path with `ProviderError` 400.
  - Supabase has no platform-project grants, so provider setup now fails when `ENABLE_PLATFORM_PROJECTS` is on. `IPlatformProjectGrantStore` gains an optional `unsupported` marker.

- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
  - @selvajs/platform@1.1.0-beta.0
  - @selvajs/schemas@5.3.1-beta.0
  - @selvajs/notifications@0.3.1-beta.0

## 2.0.0

### Major Changes

- edb568d: API tokens, an OAuth server for MCP clients, rate limiting and idempotency in `runHandler`, and telemetry seams.

  **Breaking**

  - `@selvajs/server/compute` no longer exports `idempotencyKey`, `toStoredResponse`, `fromStoredResponse`, `IDEMPOTENCY_REPLAYED_HEADER` or `StoredResponse`. Idempotency lives in `/api` (`RunHandlerOptions.idempotent`, `runIdempotent`, `requestFingerprint(url)`).
  - `requireCanViewOrg` is removed. `ComputeLimits` drops `solveDeadlineMs` and `computeReuseDefinitionCache`; `COMPUTE_SOLVE_DEADLINE_MS` and `COMPUTE_CACHE_ERRORED_SOLVES` are no longer read, and the request cap is a fixed 256 MB. Requires `@selvajs/solve` 2.
  - `parseBody` answers broken JSON with 400 (only an empty body falls back to `missingAs`); `readForm` answers a non-form body with 400 and parses it once, so read forms through it on idempotent routes.
  - Changing or removing org members needs a browser session. Only the org owner changes an owner's or admin's permissions.
  - `validateIncomingServers` refuses non-UUID or repeated ids, `timeoutMs` outside 1000 to 300000, `retryCount` outside 0 to 5, and envelope-shaped `apiKey`s. A save that omits an undecryptable key answers 409.
  - Share links get a 90-day default expiry.
  - New `assertKeyNotRetargeted`: a compute save that changes a server's URL must re-enter or clear its key (409). `updateOrgCompute` needs a browser session.

  **Added**

  - API tokens: `resolveApiToken`, `buildRequestContext`, `createApiTokenCodec`, token handlers (create, list, revoke, revoke own, `revokeUserApiTokens`), holder policy (`mayHoldApiTokens`, `canHoldApiTokens`), resolution and holder-verdict caches, `signInMaxAgeMs` / `SIGN_IN_MAX_AGE_DAYS`, `signInWindowMs` / `API_TOKEN_SIGN_IN_WINDOW_DAYS`, `create_projects` and `upload` actions, and `/me` reporting the key.
  - `runHandler`: API-token scope checks, per-token rate limit (`createApiRateLimiter`, 429 `RATE_LIMITED` with `Retry-After` and `RateLimit-*`), `idempotent`, `anyScope`, `Retry-After` from `details.retryAfter`. `ApiError` gains `details`.
  - `@selvajs/server/oauth`: OAuth 2.1 authorization server issuing API tokens, with DCR, Client ID Metadata Documents and the built-in `selva-grasshopper` client.
  - `buildOpenApiDocument` and `Endpoint` (`scope` required, emitted as `x-scope`; `longRunning` as `x-long-running`).
  - `/http`: `isCrossSiteFormSubmission`, `createSessionResolver`, `createSessionRefresher`, `createRequestMemo`, `createBoundedTtlCache`, `createRequestTiming`. `/compute`: `createServerResolver`. `/projects`: `deleteProjectWithBlobs`, `deleteOrgWithBlobs`. `/definitions`: `isUsableCachedSchema`.
  - `/errors`: `scrubEvent`, `scrubBreadcrumb`, `withoutQuery`, `sampleRate`; `SentryErrorReporter.create` installs them and takes `tracesSampleRate`, and `fromClient` wraps a host's SDK.
  - `/config`: this package's env slice.

  **Fixed**

  - Invite resend runs the same gates as creation; invites can't be created with an API key; member changes in one org are serialized so two owners can't leave none.
  - `safeRedirectTarget` refuses control characters. Cover images are type-checked before writing. `POST /api/v1/compute/schema` answers 401/403/404 instead of 500.
  - Definition loads resolve the compute server in parallel. Sentry spans run through the scrubber (`traceLifecycle: 'static'`).

### Patch Changes

- 90d0073: Trailing `/` and `=` are stripped from config values with a loop instead of a regex, which backtracked quadratically on a long run of either character.
- Updated dependencies [90d0073]
- Updated dependencies [edb568d]
- Updated dependencies [edb568d]
- Updated dependencies [edb568d]
- Updated dependencies [edb568d]
  - @selvajs/platform@1.0.0
  - @selvajs/compute@5.0.0
  - @selvajs/notifications@0.3.0
  - @selvajs/schemas@5.3.0

## 2.0.0-beta.26

### Patch Changes

- 24e9b77: A solve's deadline, request cap and definition-cache reuse come from what its compute server reports, not from Selva's env.

  - `@selvajs/solve`: `SolveEngine`'s limits no longer take `solveDeadlineMs` or `computeReuseDefinitionCache`. Each server's `SolveLimits` is on the client `getClient(server)` returns; a server that reports nothing gets `DEFAULT_SOLVE_DEADLINE_MS` (100 s). `DEFAULT_SOLVE_DEADLINE_MS` and `MAX_SOLVE_DEADLINE_MS` are exported.
  - `@selvajs/platform`: `COMPUTE_TIMEOUT_DEFAULT_MS`, `COMPUTE_TIMEOUT_MIN_MS`, `COMPUTE_TIMEOUT_MAX_MS`, `COMPUTE_RETRY_MAX`, `clampTimeoutMs` and `clampRetryCount` are removed.
  - `@selvajs/server`: 2.0.0-beta.25 already dropped `ComputeLimits.solveDeadlineMs` and `computeReuseDefinitionCache` without saying so, and cannot run with `@selvajs/solve` 2.0.0-beta.12 or older: `new SolveEngine` throws on the missing deadline. Use it with this `@selvajs/solve` release. `COMPUTE_SOLVE_DEADLINE_MS` is no longer read, and the request cap is the fixed `COMPUTE_REQUEST_MAX_BYTES` (256 MB).

- Updated dependencies [24e9b77]
  - @selvajs/platform@1.0.0-beta.12
  - @selvajs/notifications@0.3.0-beta.12

## 2.0.0-beta.25

### Minor Changes

- 0b4e51e: Built on SvelteKit 3.

  - `@selvajs/selva`: nothing changes for a running deployment; `.env`, the start command and the proxy setup stay as they are. adapter-node 6 no longer reads `ORIGIN`, so Selva applies it itself: links, OAuth metadata and the form-CSRF check use `ORIGIN` when it is set, as before.
  - `@selvajs/server`: `isCrossSiteFormSubmission` takes an `origin` option for hosts that know their public origin better than `request.url` does.
  - `@selvajs/ui`: packaged with `@sveltejs/package` 3. The published output is unchanged and still supports SvelteKit 2 and 3.

## 2.0.0-beta.24

### Patch Changes

- 4e55a69: `SentryErrorReporter.create` sets `traceLifecycle: 'static'`. Sentry 11 streams spans by default, and streamed spans skip `beforeSendTransaction`, so the transaction scrubber never ran on them.

## 2.0.0-beta.23

### Minor Changes

- a723f1a: Telemetry seams a host wires once: error reports that group and scrub, request and upstream timing, and MCP tool-call records.

  - `@selvajs/platform`: `ErrorContext` takes `level` (`fatal`, `error`, `warning`) and `kind`, which groups reports of one fault whose message varies.
  - `@selvajs/server/errors`: `scrubEvent`, `scrubBreadcrumb`, `withoutQuery` and `sampleRate` keep cookies, auth headers, bodies, query strings and anything but a user's id out of Sentry-shaped events, server or browser, without importing Sentry. `SentryErrorReporter.create` installs them and takes `tracesSampleRate`. `SentryErrorReporter.fromClient` wraps an SDK the host initialized itself, such as a framework SDK that also traces requests. `capture` sends `level`, tags `kind`, and fingerprints by it.
  - `@selvajs/server/http`: `createRequestTiming` times a request's spans and every outbound fetch by upstream, stamps `Server-Timing`, and logs a `[timing]` record for a slow, sampled (`sampleRate`, default 0.1) or first request, with each upstream's call count, total, median and max. The first request also logs `[coldstart]` with the boot time `markBooted` recorded. Every record carries a per-process `instance` and the host's `labels`.
  - `@selvajs/supabase-provider`: `supabaseUpstream` names a Supabase call's service (`db`, `auth`, `storage`) and table or RPC for `createRequestTiming`.
  - `@selvajs/server/api`: an endpoint with `longRunning` (it runs Compute without the `solve` scope) is emitted with `x-long-running`.
  - `@selvajs/mcp`: an `x-long-running` operation gets `solveTimeoutMs`, not the default timeout. `ApiClientOptions.onCall` is told of each settled call (operation, status, error code, attempts, duration). `McpServerOptions.onToolCall` is told of each tool call: outcome (`ok`, `error`, `timeout`, `invalid_arguments`), the API calls it made, argument names with their sizes, never values, and the response size.
  - `@selvajs/selva`: requests are timed through `createRequestTiming`, MCP tool calls log an `[mcp]` record, and `SENTRY_TRACES_SAMPLE_RATE` sets Sentry's trace sampling. Sentry events are scrubbed before they leave.

### Patch Changes

- Updated dependencies [a723f1a]
  - @selvajs/platform@1.0.0-beta.11
  - @selvajs/notifications@0.3.0-beta.11

## 2.0.0-beta.22

### Minor Changes

- 95dbab4: Fewer sequential round trips per request, and helpers so a host gets them too.

  - `@selvajs/platform`: `IDefinitionStore.getDefinitionsFor` reads several definitions in one query, and `listVersionsFor` reads every version of several definitions in one query, newest first and without the schema. A page listing many definitions no longer issues one `get` or `listVersions` per definition. Both providers implement them, and the conformance suite covers them.
  - `@selvajs/server/http`: `createSessionResolver` turns a session token into a host's session. It reads the user's rows while the token is checked, shares one resolution between requests carrying the same token, and with `freshForMs` reuses a session, re-checking it behind the request once the window has passed. A session is never answered past its token's expiry. `createRequestMemo` shares repeated reads within one GET or HEAD request.
  - `@selvajs/server/http`: `resolveApiToken` takes a `resolutionCache` (`createApiTokenResolutionCache`, 60 seconds by default). A key seen within the window is answered without reading it or its owner again, and its delegated session is still minted fresh. Pass the same cache as `SelvaDeps.tokens.resolutionCache`: the revoke handlers, a member's removal and `revokeUserApiTokens` then drop the key from it at once. Another instance stops accepting a revoked key within the window.
  - `@selvajs/server/compute`: `createServerResolver` remembers each caller's resolved compute server for 30 seconds. `SelvaDeps.onComputeConfigSaved` runs after the org compute handler saves, so a host clears it there.
  - `@selvajs/selva`: a solve reads its definition's version and resolves its compute server while access is checked. The team, members, user-admin and token pages read in parallel. The solve page reads the org logo beside the definition. The session hook reads a JWT session's rows beside its check and shares one resolution between concurrent requests. API keys and compute server choices use the caches above. The hook no longer loads the MCP server at boot.

### Patch Changes

- Updated dependencies [95dbab4]
  - @selvajs/platform@1.0.0-beta.10
  - @selvajs/notifications@0.3.0-beta.10

## 2.0.0-beta.21

### Patch Changes

- a85ad5c: Fewer sequential round trips on two hot paths.

  - `createDefinitionLoader` resolves the definition's compute server while it reads the version and the definition file, instead of after them. A describe that misses the cache waits on two fewer round trips. A definition missing its version or file still fails as `data` before a missing server fails as `missing-config`.
  - `SupabaseAuthProvider.verifyToken` in `hybrid` mode checks a symmetric (HS256) token with one GoTrue `getUser`. `getClaims` cannot verify such a token locally and asks GoTrue itself, so the periodic recheck made it two calls.

## 2.0.0-beta.20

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

### Patch Changes

- Updated dependencies [94692f5]
  - @selvajs/platform@1.0.0-beta.9
  - @selvajs/notifications@0.3.0-beta.9

## 2.0.0-beta.19

### Minor Changes

- a409b68: A new API scope action, `create_projects`: create private projects that nobody joins on upload, org-wide only. `write` includes it. `POST /projects` now asks for it, so a 403 there names `create_projects:org:<id>` instead of `write:`. The built-in Grasshopper OAuth client may request it; registered clients can't. A key holding it may be held by anyone who may create a project in the org, so an org admin with no projects can sign in the plugin.

  Creating a project checks the same visibility rules as `PATCH`: only org owners and admins create public projects. Project creation through API keys has a per-owner limit (20 an hour by default, `projectCreateLimiter` in deps). `GET /me` returns `capabilities.createProjects`. `DELETE /me/token` works for a key whose owner no longer qualifies to hold it.

  Upload to Selva in the plugin: the connection moves to its own dialog, Upload shows only for a key Selva accepted in this Rhino session, the first connection to an instance is confirmed in Rhino, a pasted key is refused as an address, and an upload can go into a new private project.

### Patch Changes

- Updated dependencies [a409b68]
  - @selvajs/platform@1.0.0-beta.7
  - @selvajs/schemas@5.3.0-beta.3
  - @selvajs/notifications@0.3.0-beta.7

## 2.0.0-beta.18

### Minor Changes

- 5a42d64: `SIGN_IN_MAX_AGE_DAYS`: how long one sign-in at the identity provider lasts, on every auth provider. Past it, an API token whose owner hasn't signed in again is revoked (reason `sign_in_lapsed`) and answered like an invalid key, minting answers 401 `SIGN_IN_REQUIRED`, the OAuth consent page sends the person to sign in again, and a browser session Selva manages can't be refreshed. Off unless set; a value that isn't a whole number stops the boot. `@selvajs/server/http` exports `resolveSignInMaxAgeMs` and `signInIsStale`; `createSessionRefresher` and `resolveApiToken` take `signInMaxAgeMs`.

  Changing or removing an org member now needs a browser session, like invites and API tokens: an API key gets 403. Accepting an invite checks that the person who sent it is still enabled and in the org, or an instance admin (`inviterStillVouches`). `/login?reauth=1` ends the current session and asks the person to sign in again.

  `AuthUser.lastLoginAt` is documented as the last real sign-in, never a session refresh, and the shared auth suite pins it with `signInContract`.

### Patch Changes

- Updated dependencies [5a42d64]
  - @selvajs/platform@1.0.0-beta.6
  - @selvajs/notifications@0.3.0-beta.6

## 2.0.0-beta.17

### Minor Changes

- ebae55e: `API_TOKEN_SIGN_IN_WINDOW_DAYS` retires API tokens whose owner stops signing in. Behind a header-auth proxy, a token gets 401 once its owner hasn't come through the proxy for that many days, so someone disabled at the identity provider loses their tokens too. Off unless set. `resolveApiToken` takes it as `signInWindowMs`, and `resolveApiTokenSignInWindowMs` reads it from the env.

## 2.0.0-beta.16

### Minor Changes

- a7c12ee: Shared helpers for what every host was writing itself.

  - `@selvajs/platform`: `walkPages` and `listAll` read a cursor-paged list to its end. One call stops at `MAX_PAGE_LIMIT` without saying so.
  - `@selvajs/server`: `createBoundedTtlCache` and `createSessionRefresher` in `/http`, and `isUsableCachedSchema` in `/definitions`. `runHandler` now sends a thrown error's `details.retryAfter` as `Retry-After`.
  - `@selvajs/solve`: `SolvePhaseMetrics` carries everything in the `Server-Timing` header (`defLoadMs`, `rhino`, `settle`, `defBytes`), so a host logs the data rather than parsing the header.
  - `@selvajs/selva`: requests that arrive together with an expired session share one token exchange. A provider that rotates refresh tokens could otherwise refuse all but the first, which cleared the cookie and signed the user out.

- 9240690: A review of `@selvajs/solve`: smaller public API, one owner for each solve rule, and the bugs it found.

  **Breaking in `@selvajs/solve`:**

  - The server `SolveOutcome` is now `SolveEngineOutcome`, and `PipelineInput` is gone: use `SolveInput`. The `SolveOutcome` on `/shared` and `/client`, the plugin's verdict, is unchanged.
  - `/server` no longer exports `runSolvePipeline`, `SolvePipelineArgs`, `adaptEnvelopeToEncoding`, `buildSolveInputTree`, `createClientCache`, `createDefinitionByteCache`, `createSolveCacheSingleFlight`, their handle types, `serverIdentity`, `ServerIdentity` or `isDefinitionRef`. Use `SolveEngine`. `SolveEngine.toResponse` and `FrameworkAgnosticResponse` are gone: use `toWebResponse`.
  - `definitionSource` no longer takes `{ versionId, load }`: pass `engine.definitionRef(versionId, load)`.
  - `SolveEngine` drops the `logger` option and the `@selvajs/platform` dependency. A host that passed `logger` must pass `onDebugLog`, or its debug lines stop silently.
  - `SolveEngine` throws a `RangeError` on a limit that is not a finite number in range.
  - `/client` no longer exports `applyValueChange`, `makeInitialFlags`, `pickInputValues`, `applySolveResult`, `solvePhase`, `buildInitialValues`, `SolveSessionState`, `ExternalReader`, `reduceLiveSolve`, `createAsyncThrottle`, `AsyncThrottle`, `createSolveMemo`, `SolveMemo` or `SolveMemoOptions`. `/shared` no longer exports `SOLVE_BLOCKED_MARKER` or `outcomeFromComputeMessages`.
  - `SolveDriver.clearCache` is now `reset`, and also stops the running solve. A custom driver implementing `clearCache` must rename it.
  - A rejected solve's `SolveResult` no longer carries `source`: it held the outputs the verdict withheld.

  **New:** `solveInputsFromSchema` and `acceptsGzip` on `/server`, `loginPath` on `createComputeFetchSolveFn`, and `signal` passed to `meshes.extract`. `shed` gains the reason `interrupted`, retryable, for a solve that lost its client.

  **Fixed, client:** a hung solve no longer wedges the session; a rebuild stops the old definition's solve and drops its result; `ensureSolved` no longer returns a result for older inputs after an abort or a discard; a value edited during a manual solve stays dirty; an aborted result is not memoized, so a retry solves again; `dispose` stops the running and queued solves; a held result is dropped when a newer solve starts, and settles as `discarded`; a throwing listener or `onChange` no longer breaks a solve's one settlement; a solve started from a subscriber keeps its abort and deadline; a non-200 no longer closes the event stream for good; a 503 with `Retry-After` starts the cooldown, and that header's other forms parse; a network failure no longer claims the session expired; valid but wrong JSON and a truncated body read as errors; `stableInputKey` honours `toJSON` and treats an `undefined` property as absent; blocked or quota-full `sessionStorage` no longer throws; a late `solveEnded` no longer wipes the next solve's state; a verdict of `blocked` with no diagnostics no longer unblocks.

  **Fixed, server:** a flight aborts when its last caller leaves and frees its key then, so an orphaned solve no longer holds a Rhino slot and a live caller no longer gets a 499 from someone else's disconnect; an already-aborted caller doesn't solve; an eviction no longer aborts running solves as a false 504, it drains them; a build in flight when a server is evicted no longer installs old credentials; handshake failures return `compute_error` instead of throwing; `gzip;q=0` is honoured; the response cap counts bytes, not UTF-16 units; concurrent definition loads share one read and honour the signal; a call with no deadline of its own keeps a 300 s ceiling on the long-deadline fetch.

  **`@selvajs/selva`, behaviour change:** a solve of a stored definition reads its inputs from the version's schema and ignores the request's, so a caller can no longer forge a slot or drop a bound. Number widget bounds are enforced on the server. `inputs` on `POST /api/v1/definitions/{guid}/solve` is deprecated and ignored; omitting it now solves the stored inputs instead of the file's defaults. A version whose schema can't be read or backfilled now answers 503 instead of solving on the request's inputs. Remote-URL solves still read `inputs` from the body, and reject a malformed list with a 400. A failed Compute records a `compute_error` metric. A display error in the local preview is shown as a message on an applied solve.

  **`@selvajs/compute`:** a redirect error no longer quotes credentials or a query string from `Location`.

### Patch Changes

- Updated dependencies [a7c12ee]
- Updated dependencies [9240690]
  - @selvajs/platform@1.0.0-beta.5
  - @selvajs/compute@5.0.0-beta.9
  - @selvajs/notifications@0.3.0-beta.5

## 2.0.0-beta.15

### Major Changes

- 5ab63df: A clean-up major for the platform contract. Adapters and direct consumers need the changes below. No behaviour changes for an app that only uses the routes.

  Changed signatures:

  - `IStorageProvider.put` returns the path it stored at, since images are rewritten to `.webp`. An adapter has to return it; a caller can use it instead of guessing.
  - `IInviteStore.markAccepted` returns `true` when this call accepted the invite and `false` when it was already accepted or is gone.

  Removed:

  - `IOAuthAuth.refreshSession`. Use `auth.sessionRefresh?.refreshSession(...)`.
  - `orgPaths.privateAsset`, `requireCanViewOrg` from `@selvajs/server`, and the `org` value of `AssetVisibility` and `AssetScope`. No asset class serves those paths.
  - `orgServersFor`, `isPublicAssetPath`, `COVER_IMAGE_EXTENSIONS`, `ALLOWED_UPLOAD_EXTENSIONS`, `DefinitionVersionSchema` and `DefinitionFileExtSchema`, which nothing used.

  No longer exported, though still used inside the package: `ApiTokenRevokeReasonSchema`, `IMAGE_MAX_WIDTH`, `IMAGE_WEBP_QUALITY`, `isImageUpload`, `toWebpPath`, `AssetVisibility`, `AssetScope`, `AssetClass`, `AssetMatch`, `ALL_ORG_ASSET_KINDS`, `CreateOrgInput`, `UpdateOrgInput`, `DefinitionChannelSchema`, `UUID_REGEX`, `PlatformProjectGrantSchema`, `PlatformProjectGranteeTypeSchema`, `PlatformProjectGranteeType`, `AuditUpdate` and `AuditSoftDelete`.

  The root barrel now re-exports each area with `export *`, so a new export reaches it without a second edit. Secret crypto stays out of it, on `@selvajs/platform/computeServer`. `OPERATOR_PLATFORM_PERMISSIONS` is also on `@selvajs/platform/permissions`.

### Minor Changes

- 6efcd98: Erasing a user no longer takes shared data with them, and a compute save can no longer lose servers, keys or defaults.

  Erasure on Supabase: `owner_id` on orgs, projects and definitions and `uploaded_by` on versions now go null when the user is deleted, and the stores read that as the erased actor. An org, or a project someone else works in, used to be deleted along with its creator, and the uploader of someone else's live version couldn't be erased at all. `DELETE /api/admin/users/[id]` now answers 409 for the only owner of an org: make someone else an owner, or delete the org, first.

  Compute saves:

  - On Supabase, `savePlatformServers` and `saveOrgServers` run in one transaction, through the new `save_platform_compute_servers` and `save_org_compute_servers` RPCs. A failed save leaves the stored set alone, and an unchanged server keeps its org defaults.
  - `validateIncomingServers` refuses a server id that isn't a UUID, a repeated id, a `timeoutMs` outside 1000 to 300000 and a `retryCount` outside 0 to 5. An id already used by another org or the platform answers 409 on Supabase.
  - A save that leaves `apiKey` out for a key that can't be decrypted answers 409 instead of overwriting the ciphertext. Restore `SELVA_AT_REST_KEY`, or send a new key.

  Apply this release's migrations: run `npx selva-supabase`, then `npx supabase db push`. Local deployments with a hand-written, non-UUID server id have to give it a UUID before they can save compute config.

- ff7e2a0: Image uploads have limits, stored images match the docs, and deleted orgs and projects take their blobs with them.

  - `transcodeImageIfNeeded` refuses more than 60 MP, stops after 10 seconds, runs two at a time and checks the real format, so a small upload can no longer eat gigabytes or seconds of CPU. SVG has to be declared as SVG. Anything it won't process throws `ProviderError(422)` rather than a 500.
  - Stored images apply EXIF orientation and fit within 1200px on both sides, not only the width.
  - A declared content type now beats the file extension: a PDF named `x.png` is stored as a PDF.
  - `IStorageProvider.put`'s doc now states that images are stored as WebP at a rewritten path, as part of the contract.
  - `deletePrefix` refuses an empty prefix and `/` on both providers, and the Supabase listing pages past 1000 entries.
  - `SupabaseStorageProvider` keeps any unclassified path in the private bucket.
  - `GuidSchema` lowercases, so one GUID can't become two records on local.
  - The `definition-cover` class matches `cover.webp` only, and the unused `org-private` class is gone, along with its branch in `/api/files`. `orgPaths.privateAsset` is deprecated.
  - `deleteProjectWithBlobs` and `deleteOrgWithBlobs` in `@selvajs/server/projects` wipe blobs on delete, and every delete route uses them.

### Patch Changes

- b6935ce: Access-rule fixes and closed races.

  - `canCreateDefinition` on a commons project now requires `canView`. With `ALLOW_CROSS_ORG_PUBLIC` off, someone outside the org can't upload to a commons project, or move a definition into one.
  - `canView` passes for a project member at any non-`platform` visibility, so an outside `instance_admin` who reclaimed a project can open it.
  - `hasPermission` is false for a share-link context, which runs as `system` only to pick the service-role client.
  - With `ENABLE_PLATFORM_PROJECTS` off, `instance_admin` can no longer edit or delete a platform project.
  - Two admins deleting each other no longer leave the instance with none: the delete revokes first, through the atomic `set`, and restores the permissions if the delete doesn't happen.
  - Two project owners demoting or removing each other no longer leave zero owners.
  - `PATCH /api/admin/users/[id]` refuses to make a disabled user an instance admin.
  - Accepting an invite adds its platform permissions to what the user already holds instead of replacing them.
  - A double submit on accept-invite creates one account on local and header-auth, and local `markAccepted` emits once.

- 817af19: Stored compute ciphertext can no longer be replayed to decrypt someone else's API key.

  - `encryptSecret` and `decryptSecret` take an optional `aad`. With it, `encryptSecret` writes an `enc:v2:` envelope bound to that value. `enc:v1:` envelopes still read, and a store rewrites them as `v2` the next time their server is saved.
  - Both compute stores bind each key to its server id and refuse a value that's already an envelope, instead of passing it through.
  - `validateIncomingServers` rejects an `apiKey` that looks like an envelope, on both the admin and org compute routes.
  - On Supabase, sessions can no longer select `compute_servers.api_key`. The store reads keys with the service role, and only for servers the session's own read can see.

  Apply this release's migration: run `npx selva-supabase`, then `npx supabase db push`. Host apps that select `api_key` with a session JWT have to move that read behind the service role.

- cc081b1: Two admins demoting each other on Supabase no longer deadlock. One now gets `last_admin` rather than a 500. Apply this release's migration: run `npx selva-supabase`, then `npx supabase db push`.

  New in `@selvajs/platform`, none of it breaking:

  - `COMPUTE_TIMEOUT_DEFAULT_MS`, `COMPUTE_TIMEOUT_MIN_MS`, `COMPUTE_TIMEOUT_MAX_MS` and `COMPUTE_RETRY_MAX`, plus `clampTimeoutMs` and `clampRetryCount`, so the settings forms and the server agree on one set of limits.
  - `pickServer`, for a caller that holds an already-filtered server list.
  - `decodeOffsetCursor`, `encodeOffsetCursor` and `clampPageLimit`, which both providers now use. A `NaN` limit reads as the default.
  - `assertCanAccessProfile` and `MAX_RECENT_RUNS` from `@selvajs/platform/userProfile`, for adapter authors.
  - `runOAuthAuthConformance` and `runAuditQueryConformance` in `@selvajs/platform/testing`.
  - `defineConfig` keeps the type you pass it.

- 35e5c67: Interface docs now match what providers do, and the conformance suites test more of it.

  - Contract docs cover `hasInstanceAdmin` and disabled users, plaintext keys at rest, `saveOrgServers` ignoring non-org entries (local now does what Supabase does), share-link reads and `revoke`, default list order, `rate_limited`, the delegated-session lifetime and the delete order.
  - `DefinitionChannel` and `PlatformProjectGranteeType` derive from their schemas.
  - `SupabaseAuditQuery` treats a fractional limit below 1 as 1.
  - Saving a definition cover gives it a new URL, so caches don't keep the old one.
  - The tarball no longer ships source maps that point at sources it doesn't include.
  - `@selvajs/platform/permissions` exports `assertCanReadPermissions`, `assertCanReadPermissionsBatch` and `assertCanManagePermissions` for adapter authors, and both bundled permission stores use them.

  Conformance changes for adapter authors:

  - `runAuthCoreConformance` and `runPasswordAuthConformance` are new, and `runAuthProviderConformance` wraps them. Pass `passwordless` to run the core alone, and `selfRegistration` to test `registerUser`.
  - `listByOrg` cases run only with `orgRoster: true`, and show as skipped otherwise instead of passing with no assertion.
  - `runOrgStoreConformance` and `runProjectStoreConformance` take `seedOutsider`, and the definition scope takes `privateProjectId`, for the ctx-isolation cases.
  - `runEmailLinkAuthConformance` no longer takes `validEmail`, and `sendMagicLink` on an invalid address must answer `invalid_email`.
  - `removeOrgMember` on a non-member, `saveOrgServers` with a non-org entry, `markAccepted` keeping its first acceptor, and `tryIncrementSolveCount` under concurrency are now tested, along with compute key reads and `recordRun`. `delete` on an unknown grant id is no longer pinned to throw.

- 77780c7: Smaller fixes across the platform package and its consumers.

  - The solve-metric cap now counts batches waiting to be written, so a hung backend can't grow memory past `maxBufferSize`, and dropped rows are logged.
  - `@selvajs/platform` declares `sideEffects: false` and no longer names `sharp` statically, so the root barrel bundles for the browser. `instanceof ProviderError` works across two installed copies.
  - SMTP failures log an error code and a keyed hash of the recipient instead of the address and the raw server message, and `SendResult.reason` carries the code.
  - `scopeConfigToOrg` drops an org default the org can't see.
  - `decodeSecretKey` trims whitespace and refuses junk-padded input or a passphrase that isn't really base64.
  - `slugify` folds accents and never ends in a hyphen. A renamed project with no usable letters keeps its slug. New `orgSlugFromName` moves an org off a reserved word, and setup and bootstrap use it.
  - `RESERVED_SLUGS` now matches the route tree: `docs`, `mcp` and `oauth` are in, `settings` is out, and a test holds it there.
  - Org and definition names are trimmed, so a name of only spaces is refused.
  - `withCacheBust` puts the token before a fragment.
  - Session refresh uses `auth.sessionRefresh` first, so a provider without OAuth is refreshed too.
  - `canEdit`, `canManage` and `canEditProjectSettings` refuse a null project, `canEditDefinition` checks the definition belongs to the project, and `canView` on an `org` project requires acting as that org.

- 1fb3914: Row-level security now enforces the access rules on its own, so a user holding a session JWT can't get around them by calling PostgREST directly.

  - Pending invites can't be edited apart from being accepted, and minting one is held to `canChangeOrgRole` and the instance-admin rule for platform permissions.
  - `org_members` writes follow `canChangeOrgRole`: an admin can no longer promote themselves or change an owner.
  - A departed member can't reactivate a project owner row or edit, share or revoke on a commons project. An outsider can still finish a first upload to a public commons.
  - `user_profiles` reads are limited to yourself and people who share an org with you.
  - API-token sessions stay inside their token's org on every membership check.

  Removing an org member now ends their access to private projects the acting admin can't see, through the new `remove_org_member` RPC. Reclaim reaches those projects too, and the orphaned-project report includes them.

  The share-link roster now lists links on private projects, through the new `org_share_link_roster` RPC. Commons uploaders can revoke their own links, and `revoke` fails with a 403 or 404 instead of reporting success when RLS filtered the write. `revokeUserApiTokens` runs as `system`, so an operator without a grant on the org no longer leaves a disabled user's tokens live.

  `removeOrgMember` throws a 404 for someone who isn't a member, on both providers. Conformance suites in `@selvajs/platform` assert this, so a third-party adapter has to do the same.

  Apply this release's migration: run `npx selva-supabase`, then `npx supabase db push`. Host apps that wrote to `selva.invites` with a session JWT can now only set `accepted_at` and `accepted_by_user_id`.

- Updated dependencies [b6935ce]
- Updated dependencies [817af19]
- Updated dependencies [cc081b1]
- Updated dependencies [eebd2f6]
- Updated dependencies [35e5c67]
- Updated dependencies [77780c7]
- Updated dependencies [5ab63df]
- Updated dependencies [ff7e2a0]
- Updated dependencies [1fb3914]
  - @selvajs/platform@1.0.0-beta.4
  - @selvajs/notifications@0.3.0-beta.4

## 1.5.0-beta.14

### Minor Changes

- 2256395: Removed the `cacheerroredsolves` request option and the `COMPUTE_CACHE_ERRORED_SOLVES` setting. Only the VektorNode Rhino.Compute fork honored the flag, and the fork dropped it to stay closer to McNeel's server, which never caches an errored solve. Selva's own solve cache still keeps errored solves by default (`cache.cacheErroredSolves` on the scheduler).

  The scheduler's solve cache no longer stores a solve the Selva plugin aborted (`selva.outcome.aborted`): it stopped partway, so the same inputs solve again instead of replaying a partial result.

### Patch Changes

- Updated dependencies [2256395]
  - @selvajs/compute@5.0.0-beta.8

## 1.5.0-beta.13

### Minor Changes

- 111a879: - Resending an invite runs the same owner-only and platform-permission gates as minting one: an admin could resend an owner invite and accept the link it returned.
  - Invites can't be created or resent with an API key. An accepted invite is an account that outlives a revoked key.
  - Only the org owner can change an owner's or admin's permissions. A member PATCH now runs every check before writing, so a refused permission set no longer leaves a role change behind.
  - Member role changes and removals in one org run one at a time, so two owners removing each other can't leave the org with none (per process).
  - `safeRedirectTarget` refuses control characters: browsers strip `\t` from `/\t/evil.com`, which then redirects to `//evil.com`.
  - OAuth: a client asking only for scopes it may not have gets `read`, not every scope it is allowed.
  - `parseBody` answers broken JSON with 400. Only an empty body falls back to `missingAs`, so a truncated rollback can't publish the draft.
  - `readForm` answers a body that isn't a form with 400, not a 500.
  - Cover images are type-checked before anything is written, and a definition whose image fails to save is removed instead of left behind.
  - The idempotency store has a byte budget (`maxWeight`, 256 MB for API stores) on top of its key cap. A retry that joined an attempt ending in 499 runs again instead of inheriting it. Solve replays are keyed per response encoding and charged to the key's rate limit.
  - `assertScopeAnywhere`: cancelling a solve and opening the solve-event stream need the action on any resource, so a project-scoped key can stop and watch its own solves.
  - `POST /api/v1/compute/schema` answers refused access with 401, 403 or 404 instead of 500.

## 1.5.0-beta.12

### Minor Changes

- 69ff76a: - **Breaking:** OAuth consent offers and mints a key only in the session's acting org. `consentOrgs` returns at most that org and `mintConsentToken` refuses any other, since the token page can list and revoke keys only there.
  - `readForm` parses a request's form body once. The idempotency fingerprint and the upload handlers share it, so a definition upload is no longer buffered and parsed twice. On an idempotent route, read forms through it: `request.formData()` throws once the fingerprint has used the body.
  - The CSRF exemption reads the bearer as `resolveApiToken` does, so `Bearer selva_x extra` no longer skips the Origin check.
  - OAuth codes are opened with a fixed 16-byte GCM tag.
  - `@selvajs/mcp` exports `refuseEarly`, the origin and key checks `handle` runs first. Selva's `/mcp` runs it against the configured origins before building a server, so neither an anonymous request nor a page on a rebound name can trigger a build.
  - Step sizes count decimals at 15 significant digits: `16384.2` gets a step of 0.1, not 1e-12.

### Patch Changes

- Updated dependencies [69ff76a]
  - @selvajs/compute@5.0.0-beta.7

## 1.5.0-beta.11

### Minor Changes

- 5bf9949: - **Breaking:** `consentOffer` returns `{ levels: { choice, orgs }[] }`: each access level lists the orgs it may be granted in, so a narrower level can offer orgs the widest one can't.
  - `revokeUnredeemedConsentToken` and the OAuth server's `onRedeemed` option let a host revoke a consent key whose code is never exchanged.
  - `createHolderVerdictCache` lets `resolveApiToken` skip the holder check for a token that passed it recently. A withdrawn right then takes effect within the TTL (30s by default).

## 1.5.0-beta.10

### Patch Changes

- e39d929: chore(deps): bump the npm group across 1 directory with 34 updates
- Updated dependencies [e39d929]
  - @selvajs/compute@5.0.0-beta.6

## 1.5.0-beta.9

### Patch Changes

- Updated dependencies [7304b28]
- Updated dependencies [414e9bc]
- Updated dependencies [9a7d371]
  - @selvajs/compute@5.0.0-beta.2

## 1.5.0-beta.8

### Minor Changes

- 493612c: Upload-only API tokens and the Grasshopper plugin's sign-in.

  - A key whose scopes only read and upload may be held by anyone who can create a definition in one project of the token's org; anything broader still needs `manage_api_tokens`. Checked at mint and on every request.
  - **Breaking:** `ApiTokenHolderPolicy` is `(ctx, scopes) => boolean | Promise<boolean>`, and `canHoldApiTokens(ctx, scopes, { policy, deps })` is async. `ResolveApiTokenDeps.data` also needs `projects`, `platformProjectGrants` and `definitions`, plus an optional `flag`.
  - OAuth knows a built-in client, `selva-grasshopper`, which redirects only to `http://127.0.0.1/callback` on any port and is the only client that may be granted the new `upload` scope. Registered clients asking for it get read and solve at most. `consentChoices`, `consentOrgs` and `mintConsentToken` let a consent page mint in an org the user picks, through `mintApiToken`, the same core as the token endpoint.
  - `revokeOwnApiToken` lets a key revoke itself; `runHandler`'s `anyScope` opens a route to every key.
  - `GET /projects` items gain `canCreateDefinitions`, `GET /definitions/{guid}` gains `canEdit` and `sourceDocumentId`, list items gain `sourceDocumentId`, and `GET /definitions?documentId=` finds the definitions from one Grasshopper document the caller can upload to. `/me` reports the key's `expiresAt`.
  - Supabase: migration `20261021120000_selva_definition_source_document` adds `definitions.source_document_id`.

### Patch Changes

- Updated dependencies [594da9c]
- Updated dependencies [a0e6628]
- Updated dependencies [a0e6628]
- Updated dependencies [65786d5]
  - @selvajs/compute@4.3.0-beta.1
  - @selvajs/schemas@5.3.0-beta.0
  - @selvajs/platform@0.21.0-beta.3
  - @selvajs/notifications@0.3.0-beta.3

## 1.5.0-beta.7

### Minor Changes

- 873470a: `GET /api/v1/me` adds `apiToken: { id, scopes }` when the caller is an API token, so a client can tell what its key may do.
- 0aac511: - New `@selvajs/server/oauth`: an OAuth 2.1 authorization server for MCP clients that issues ordinary API tokens. Clients register through DCR or Client ID Metadata Documents, with no storage; codes are sealed, single-use, PKCE-bound and last a minute.
  - New `isCrossSiteFormSubmission` in `@selvajs/server/http`: the form-CSRF check, exempting requests that carry `Authorization` and a host's listed paths.

## 1.5.0-beta.6

### Minor Changes

- ef94b55: API tokens stay inside what they were minted for:

  - **Breaking:** `resolveApiToken` re-checks on every request that the owner may still hold keys. Without a host `mayHoldApiTokens` policy that means `manage_api_tokens`, so withdrawing the permission turns existing keys off (403 `API_TOKEN_HOLDER_REFUSED`). `ResolveApiTokenDeps.data` now needs `permissions`. `canHoldApiTokens(ctx, policy?)` in `@selvajs/server/tokens` is the one place that default lives.
  - Moving a definition with `PATCH /definitions/{guid}` needs `write` on the destination project too, so a project-scoped key can't carry a definition out of its project.
  - A scope refusal on a definition outside the key's org reads exactly like one on a missing guid: the 403 detail no longer confirms it exists or names its project.
  - Supabase: a new migration stops an owner from writing `revoked_at = null` to revive a revoked key. Run `selva-supabase` to sync it.
  - Supabase: the delegated session's lifetime is configurable (`delegatedSessionTtlSeconds` on `SupabaseAuthProvider`, or the third argument of `fromEnv`), so a long solve doesn't end with an expired JWT.
  - Local provider: token writes are serialized, so a `lastUsedAt` write racing a revoke can no longer restore the key, and concurrent mints no longer lose one.
  - `listOrgApiTokens` and `canManageApiTokenRoster` in `@selvajs/server/handlers` back both the list endpoint and a host's token page.
  - **Breaking:** `read_all_org_projects` is removed. Nothing enforced it yet.
  - **Breaking:** `requestFingerprint` takes the request `URL` instead of a path string, so every caller hashes the query too. `idempotencyKey`, `toStoredResponse`, `fromStoredResponse`, `IDEMPOTENCY_REPLAYED_HEADER` and `StoredResponse` are no longer exported from `@selvajs/server/compute`.

### Patch Changes

- Updated dependencies [ef94b55]
  - @selvajs/platform@0.21.0-beta.2
  - @selvajs/notifications@0.3.0-beta.2

## 1.5.0-beta.5

### Patch Changes

- Updated dependencies [90ba461]
  - @selvajs/compute@4.2.2-beta.0

## 1.5.0-beta.4

### Minor Changes

- 075919c: New `@selvajs/mcp`: serve a host's `/api/v1` as MCP tools over stdio or streamable HTTP, with key auth, error mapping, 429 handling and annotations from the spec.

  `@selvajs/server/api` exports `buildOpenApiDocument(endpoints, options)` and the `Endpoint` type, so every host publishes the same spec shape. `Endpoint.scope` is required and emitted as `x-scope`.

  Selva serves `GET /api/v1/openapi.json` and an MCP endpoint at `/mcp`: send an API key as `Authorization: Bearer <key>`. Tools: `selva_list_projects`, `selva_list_definitions`, `selva_describe_definition`, `selva_solve`.

## 1.5.0-beta.3

### Minor Changes

- bc92c90: Hosts can decide who may hold API tokens. Pass `mayHoldApiTokens: (ctx) => boolean` in `depsFromConfig`'s `tokens` and to `resolveApiToken`: it replaces the `manage_api_tokens` check at mint, and the resolver re-checks it on every request against the owner's live context in the token's org, refusing with 403 `API_TOKEN_HOLDER_REFUSED` once it turns false. Without it, behaviour is unchanged. New export: `ApiTokenHolderPolicy` from `@selvajs/server/tokens`.

## 1.5.0-beta.2

### Minor Changes

- c531085: Per-token rate limit and opt-in `Idempotency-Key` in `runHandler`.

  - `@selvajs/server/api`: `runHandler` charges every API-token request to a per-token bucket (`token:{id}`) before the scope check, answers 429 `RATE_LIMITED` with `Retry-After`, and stamps `RateLimit-Limit`/`RateLimit-Remaining` on token responses. Browser sessions are not charged. Configure through `SelvaDeps.apiRateLimiter` (absent: process-wide default of 600 per 60 s; `null`: off), `createApiRateLimiter`, `resolveApiRateLimitConfig` (`API_TOKEN_RATE_LIMIT_MAX`, `API_TOKEN_RATE_LIMIT_WINDOW_MS`), or your own `ApiRateLimiter`.
  - `@selvajs/server/api`: `RunHandlerOptions.idempotent` replays a repeated `Idempotency-Key` from the same token (or session user) with `Idempotency-Replayed: true`, refuses a key reused for a different method, path or body with 422, and keeps only responses below 400. `SelvaDeps.idempotency` overrides the default 5-minute in-memory store. `runIdempotent`, `idempotencyCallerId`, `readIdempotencyKey` and `requestFingerprint` serve routes that build their own response.
  - `@selvajs/server/api`: new `ApiErrorCode.RATE_LIMITED`; `codeForStatus(429)` returns it. `toErrorBody` and `ApiErrorBody` now live in `errors.ts` (same exports).
  - `@selvajs/selva`: compute and share-cap 429s carry `RATE_LIMITED` (the compute body moves `retryAfter` to `details.retryAfter`; the header is unchanged). Token solves also pay the per-token bucket. Project, definition, version and share-link creates opt into idempotency, and the solve route now namespaces keys per token and fingerprints the body.

## 1.5.0-beta.1

### Minor Changes

- b36ac7d: API tokens stay inside their org and their owner's membership.

  - **A token only reaches its own org.** A key's owner may belong to other orgs; the key no longer lists, reads, solves or edits anything there. Other orgs' projects and definitions answer 404. `@selvajs/platform` exports `outsideTokenOrg(ctx, orgId)` for host routes.
  - **No instance-admin rights under a key on Supabase.** Delegated sessions carry a `selva_org` claim, and `selva.is_instance_admin()` returns false for them, so an admin's key no longer passes the policies' admin bypass into other orgs. `selva.delegated_org()` exposes the claim to host policies. `IDelegatedSession.mint` now takes `{ orgId }`. **Run `npx selva-supabase` and `npx supabase db push` before updating the app.**
  - **Keys follow membership.** Removing a member revokes their keys in that org and disabling a user revokes all of theirs, so re-adding them doesn't revive old keys. `revokeUserApiTokens` is exported from `@selvajs/server/handlers` for host routes.
  - **Moving a definition needs edit rights on the destination.** `PATCH /definitions/{guid}` with a new `projectId` used to check only the source project.
  - The new-key email links to `SelvaDeps.apiTokenSettingsPath` (default `/settings/tokens`) instead of a hardcoded `/admin/tokens`.

### Patch Changes

- Updated dependencies [b36ac7d]
  - @selvajs/platform@0.21.0-beta.1
  - @selvajs/notifications@0.3.0-beta.1

## 1.5.0-beta.0

### Minor Changes

- d50c8fa: API tokens, resolution and enforcement (no minting UI yet).

  - `@selvajs/platform`: `ApiToken`, `IApiTokenStore` (optional `apiTokens` on `IDataProvider`), `scopeAllows`, `narrowApiTokenContext`, `apiScope` on `RequestContext`, the `manage_api_tokens` and `read_all_org_projects` permissions, `api_token.*` events, and `actorOf`, which adds `tokenId` to events written during a token request. `read_all_org_projects` is not in the owner/admin defaults.
  - `@selvajs/server`: `resolveApiToken` and `buildRequestContext` in `/http`; `createApiTokenCodec` (`selva_` keys with a checksum) in `/tokens`; `runHandler` checks API-token scopes, with `action` and `scopeTarget` options; `ApiError` gains `details`; new code `API_TOKENS_UNAVAILABLE`.
  - `@selvajs/local-provider`: `LocalApiTokenStore`, wired into the org-delete cascade and user erasure.
  - `@selvajs/selva`: the hook resolves `Authorization: Bearer selva_…` on `/api/v1/*` before the cookie, and a bad key never falls back to the session.

- 5a96097: Create, list and revoke API tokens.

  - `@selvajs/server`: `createApiToken`, `listApiTokens` and `revokeApiToken` handlers (session-only; minting needs `manage_api_tokens`); `SelvaDeps.tokens.apiTokens`; `scopeRefusalsToday`. Every operation in the spec now documents 403 and 503.
  - `@selvajs/platform`: `describeApiScope`, and the `api_token.created` notification kind.
  - `@selvajs/notifications`: `renderApiTokenCreatedEmail`, sent to the owner when a token is minted.
  - `@selvajs/selva`: `POST`/`GET /api/v1/orgs/{orgId}/tokens`, `DELETE /api/v1/orgs/{orgId}/tokens/{tokenId}`, and an `/admin/tokens` page in the admin side nav. `settings` is now a reserved org slug.

- 5a96097: API tokens on the Supabase provider.

  - `@selvajs/platform`: `IAuthProvider.delegatedSession` (`IDelegatedSession`): signs a short-lived session for a user so a token request runs under their row security.
  - `@selvajs/server`: `resolveApiToken` signs that session for the owner after re-checking them and puts it in `ctx.adapterContext.sessionToken`. While the provider reports the key broken, every key gets 503 `API_TOKENS_UNAVAILABLE` and `createApiToken` refuses to mint.
  - `@selvajs/supabase-provider`: `SupabaseApiTokenStore` and the `api_tokens` migration (RLS: own keys, the org roster for `manage_org_members`; sessions can only set `revoked_at` and never read the hash), plus `audit_events.token_id`. `SupabaseAuthProvider` signs ES256 with `SUPABASE_JWT_SIGNING_KEY` or HS256 with the legacy `SUPABASE_JWT_SECRET`, and checks once that PostgREST accepts the key. **Run `npx selva-supabase` and `npx supabase db push` before updating the app.**
  - `@selvajs/selva`: the admin health page reports whether API token sessions work; `.env.example` documents both keys.

### Patch Changes

- Updated dependencies [d50c8fa]
- Updated dependencies [5a96097]
- Updated dependencies [5a96097]
  - @selvajs/platform@0.21.0-beta.0
  - @selvajs/notifications@0.3.0-beta.0

## 1.4.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.
- Updated dependencies [7f0da02]
  - @selvajs/compute@4.2.1
  - @selvajs/schemas@5.1.1

## 1.4.0

### Minor Changes

- 5bff576: `createRouteClassifier` accepts `selfGatingPrefixes`, a list form of `selfGatingPrefix`.

### Patch Changes

- 08f32a3: chore(deps): bump the npm-major group across 1 directory with 2 updates
- 251d17b: chore(deps): bump the npm group with 18 updates
- Updated dependencies [b6f5796]
- Updated dependencies [251d17b]
- Updated dependencies [5bff576]
- Updated dependencies [5bff576]
  - @selvajs/compute@4.2.0
  - @selvajs/schemas@5.1.0

## 1.3.3

### Patch Changes

- 23cf1fb: Bump nodemailer to ^9.1.1 to clear four security advisories

  9.0.6 is affected by a high-severity quadratic-time DoS in `addressparser`
  (GHSA-2x7j-588g-ccc2) plus three moderate recipient-validation issues: an
  IDN/Punycode allow-list bypass (GHSA-wmmp-3585-3rmp), RFC 5322 comment
  mis-parsing (GHSA-cc9r-2j5m-2m83), and `resolveContent()` bypassing
  `disableFileAccess`/`disableUrlAccess` on the legacy signature
  (GHSA-8m3c-c648-2xjj). All four are fixed by 9.1.1; no API changes.

- Updated dependencies [cf41e54]
- Updated dependencies [ae5bcb6]
  - @selvajs/compute@4.1.3

## 1.3.2

### Patch Changes

- 87f2c6a: chore(deps): bump the npm group across 1 directory with 24 updates
- Updated dependencies [87f2c6a]
- Updated dependencies [f9c4c99]
  - @selvajs/compute@4.1.1
  - @selvajs/schemas@5.0.2

## 1.3.1

### Patch Changes

- 484ca51: Fix solve failures that surfaced as a bare HTTP 500 with no diagnosis, and tighten error handling across the compute stack.

  **Solve failures are now classified instead of collapsing to 500.** The solve pipeline only recognised a raw `AbortError` as a timeout or disconnect, but the scheduler rejects with `ComputeError` (`TIMEOUT_ERROR` / `ABORTED`) — so every real solve deadline and client disconnect fell through to a generic 500. The same mismatch hid an unreachable compute server: the route matched a raw `TypeError('fetch failed')`, which the transport wraps into `ComputeError` `NETWORK_ERROR` before it gets there. Deadlines now return 504, disconnects 499, and unreachable/rate-limited/rejected-credentials servers return 503 with a message naming which one it was. Only a genuine solve failure stays 500.

  **Server logs carry the compute server's own error body.** `renderThrown` dropped `code` and `statusCode`; it now appends a `[code=… status=…]` tag, and the solve failure log includes the raw (bounded) compute response body — often the only diagnostic that survives when the compute server scrubs exception messages in production mode.

  **The browser stopped discarding the server's explanation.** `createComputeFetchSolveFn` hard-coded "offline or unreachable" for any 503 without reading the body; it now shows the server's message on 503 and 504.

  **Wire-casing fixes in `@selvajs/compute`.** Three error-handling decisions read `values`/`errors` case-sensitively while the rest of the package reads them case-insensitively, so a PascalCase response from a stock mcneel server was misjudged: a partial success was discarded as a hard failure, `client.solve()` passed an errored response through as clean success, and `cacheErroredSolves: false` cached errored solves anyway. All three now use `readField`.

  **Other correctness and consistency fixes in `@selvajs/compute`:**

  - `fetchCompute` guards `JSON.stringify` — a circular or BigInt payload threw a raw `TypeError` instead of the documented `ComputeError`.
  - New `ComputeServerStats.probeServer()` reports probe status and connection error; `GrasshopperClient.create()` uses it so a 401/403 says the credentials were rejected rather than "server is not online".
  - `monitor()` and `TreeBuilder.parsePathString` throw `ComputeError` instead of `RangeError` / plain `Error`, so `instanceof ComputeError` holds across the whole public surface.
  - A ValueList default absent from its values map now reaches `parseErrors` instead of only the logger.
  - HTTP 400 maps to `VALIDATION_ERROR` (was `UNKNOWN_ERROR`); the missing-base64-codec throws use `ENVIRONMENT_ERROR` (was `INVALID_STATE`); 502 is labelled "Bad gateway".
  - Removed an unreachable catch in `extractFilesFromComputeResponse`, and corrected the `RATE_LIMIT` doc that claimed retries happen by default (`attempts` defaults to 0).

- Updated dependencies [484ca51]
  - @selvajs/compute@4.0.3

## 1.3.0

### Minor Changes

- 90e448d: The v1 API handlers now come from `@selvajs/server`

  Handlers, permission guards, the idempotency wire contract, the login rate limiter and paging helpers moved into `@selvajs/server` so the app mounts them instead of owning them. The re-export shells left behind in the app are gone.

### Patch Changes

- Updated dependencies [90e448d]
  - @selvajs/notifications@0.2.0

## 1.2.0

### Minor Changes

- 356834d: Admin health check now reports the reverse-proxy and upload-limit settings

  `ADDRESS_HEADER`, `XFF_DEPTH` and `BODY_SIZE_LIMIT` are read by adapter-node, not
  by Selva, so misconfiguring them fails nothing at boot and logs nothing at
  runtime — while every user shares one login rate-limit bucket, or every large
  upload 413s. `selva doctor` has always caught these on the host; the admin panel
  showed only runtime state, so an operator who never opened a shell read it as
  all clear.

  The rules move into `@selvajs/server/ops` (`checkDeploymentConfig`) and run in
  `/api/admin/system/health`. A `doctor` red maps to `error`, a yellow to
  `degraded`, so the panel's overall verdict matches the CLI's exit code.

  The CLI keeps its own copy — it is dependency-free by design, since it scaffolds
  the deployment that installs the runtime. Both sides now assert one shared
  fixture table, so a rule changed on one and not the other fails CI.

- 4d16b79: Outbound mail moves behind an `INotificationProvider` seam

  Selva had two mail systems that did not know about each other: GoTrue owned magic
  links, and `$lib/server/email/` owned invites — one renderer wired straight to
  nodemailer, living inside the app. Neither is wrong alone, but the next message
  (a failed solve, a shared project) had nowhere to go except a third path, and
  then every mail Selva sends looks different and obeys different rules.

  `@selvajs/platform/notifications` adds the transport interface —
  `INotificationProvider`, `OutboundMessage`, `SendResult`, `NotificationKind`, and
  a `NoopNotificationProvider` for instances that send nothing. `send` must not
  throw: by the time it runs the invite row is already committed and the caller
  still holds the accept URL, so a dead SMTP host must not turn a successful write
  into a failed request. `not-configured` stays distinct from `failed` because an
  instance with no mail server is a supported deployment, not a broken one.

  `@selvajs/server/notifications` adds `SmtpNotificationProvider`, a lift of the
  app's old mailer with nodemailer as an optional peer. `readSmtpConfig` now takes
  an env bag rather than importing SvelteKit's `$env/dynamic/private` — the
  provider lives outside the app, and under `vite dev` Vite does not mirror `.env`
  into `process.env`, so a provider reading it directly would ignore every
  override.

  Templates move to a new private `@selvajs/notifications`, where they are pure
  render with no I/O, no env and no transport. One shared layout wrapper and one
  `escapeHtml` replace the per-file copies.

  No behaviour change: same mail, same SMTP settings, same fallback to sharing an
  invite link by hand when mail is off.

### Patch Changes

- Updated dependencies [4d16b79]
  - @selvajs/platform@0.20.0

## 1.1.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [6fa6b27]
  - @selvajs/platform@0.19.1
  - @selvajs/schemas@5.0.1

## 1.0.4

### Patch Changes

- fe4cbec: Stop falling back to a hardcoded tagline when branding sets none.

  An unset `brand.tagline` defaulted to "Turn Grasshopper definitions into tools anyone can use.", so a deployment that deliberately wanted no tagline got Selva's marketing copy instead. It now resolves to an empty string, and consumers render nothing.

## 1.0.3

### Patch Changes

- Updated dependencies [e779034]
- Updated dependencies [e779034]
- Updated dependencies [e779034]
- Updated dependencies [e779034]
  - @selvajs/platform@0.19.0

## 1.0.2

### Patch Changes

- Updated dependencies [679a24f]
  - @selvajs/platform@0.18.0

## 1.0.1

### Patch Changes

- 6a2ed22: **Read a schema whose keys came back PascalCase, instead of rendering the definition with no inputs.**

  A compute server can return `/grasshopper/schema` with every key capitalized — `Inputs`,
  `Layout`, `SchemaVersion` — and answer 200 doing it. `Selva.gha` ILRepack-merges
  Newtonsoft, so the `[JsonProperty]` attributes on `UISchema` are a foreign type to a server
  serializing with its own Newtonsoft; it reads no attributes and falls back to raw CLR member
  names. Nothing threw — `schema.inputs` was just `undefined` everywhere, so the definition
  rendered with no inputs and the version gate silently went dead.

  `@selvajs/compute` gains `normalizeUISchemaCasing`:

  ```ts
  import { normalizeUISchemaCasing } from '@selvajs/compute/grasshopper';
  ```

  It reproduces Newtonsoft's `CamelCaseNamingStrategy` (`UVMapping` → `uvMapping`) and copies
  `options`, `defaultOptions` and `values` verbatim — those keys are the author's dropdown
  labels, and rewriting them changes what the definition solves with.

  `@selvajs/server` normalizes inside `postSchemaFormData`, so both the upload and render paths
  are covered, and adds `assertCamelCaseSchema` as a backstop for schemas persisted before this
  fix (a cached schema is re-read straight from the database). It throws `SchemaExtractionError`
  with the new `'malformed'` kind. The schema cache now also requires a readable `inputs` array,
  not just a matching version, and `mergeComputeDefaults` reports a classified error instead of
  dying on `schema.inputs.map(...)`.

  `@selvajs/selva` rejects an unreadable schema at upload (422), maps `'malformed'` to 503 as an
  operator-side problem, and no longer throws while counting inputs in the add-definition dialog.

- Updated dependencies [6a2ed22]
  - @selvajs/compute@4.0.1

## 1.0.0

### Major Changes

- 4512068: **Public vocabulary stops promising Rhino.** Coordinated pre-1.0 major — no deprecation shims, no
  aliases left behind. Every reference across the workspace was updated in the same commit.

  ```diff
  -import { fetchRhinoCompute, RhinoComputeError } from '@selvajs/compute/core';
  +import { fetchCompute, ComputeError } from '@selvajs/compute/core';
  ```

  ```diff
  -import type { GrasshopperParamType, GrasshopperInputStructure } from '@selvajs/schemas';
  +import type { ParamType, InputStructure } from '@selvajs/schemas';
  ```

  Both renamed schema types were already backend-agnostic in value (`ParamType` is
  `number|integer|boolean|text|valueList|dynamicValueList|file|color|generic`; `InputStructure` is
  just arity — `item|list|tree`). Only the names were Rhino-flavored. The rename does not touch wire
  data: `paramType` still serializes as its lowercase string value, never the type name. Regenerated
  via `pnpm generate` — the C# plugin types regenerate too (`Plugin/Selva.Schema/Models/UISchema.Generated.cs`),
  so this needs a plugin rebuild.

  **`@selvajs/compute`'s root barrel is gone** — subpaths only, matching `@selvajs/solve` (no root
  export) and `@selvajs/visualization` (root deliberately empty):

  ```diff
  -import { GrasshopperClient } from '@selvajs/compute';
  +import { GrasshopperClient } from '@selvajs/compute/grasshopper';
  ```

  **Env var renamed:** `MAX_GH_FILE_SIZE_BYTES` → `MAX_DEFINITION_FILE_SIZE_BYTES`. No dual-read —
  operators update `.env` on upgrade. Everything else in `.env.example` was already neutral
  (`COMPUTE_*`).

  Also reworded the Rhino-flavored doc strings in `ui-schema.json` that described backend-agnostic
  fields (e.g. a parameter identifier documented as "Grasshopper instance GUID" when the field
  itself is just a bare string, backend-specific by convention rather than by type).

- 4512068: One name, one value, for how long a solve may run. The deadline is now sourced
  from the server and carried unchanged to the browser's `AbortController`, rather
  than each layer keeping its own answer under its own name.

  **Fixed — the client could abort a solve the server would have finished.** The
  throttle defaulted to `60_000` while the server's deadline was `100_000`, so any
  host that embedded `<ComputeApp>` without passing a timeout aborted at 60 s a
  solve the server was still happily running. The user saw a failure for work that
  succeeded. `@selvajs/solve` can't read env, so the fix is to require the value
  rather than guess it — there is no client-side default left to drift.

  **Breaking — the per-solve deadline is now required:**

  - `createAsyncThrottle`: `options.timeout` → **`options.runDeadlineMs`**, required,
    and the options bag itself is no longer optional. The name says what elapses;
    the throttle is generic, so its field is named after a run, not a solve.
  - `createRequestResponseDriver`: `options.timeout` → **`options.solveDeadlineMs`**,
    required.
  - `ComputeApp`: `solveTimeoutMs?` → **`solveDeadlineMs`**, required. Pass the value
    the server enforces; omitting it is now a type error rather than a silent 60 s.
  - `ComputeLimits.maxSolveDurationMs` → **`solveDeadlineMs`**.

  **Renamed — `MAX_SOLVE_DURATION_MS` → `COMPUTE_SOLVE_DEADLINE_MS`.** It joins the
  `COMPUTE_*` namespace every other compute knob already uses, and says what it
  bounds — one solve — instead of a vague "duration". The old name still works for
  one minor version and warns at boot, so no deployment breaks on upgrade.

  **`selva migrate` now rewrites deprecated env keys in your `.env`**, so a tuned
  value survives the shim being dropped later instead of silently reverting to a
  default. Only the key changes — value, comments, ordering and spacing are left
  byte-identical, a commented-out old name is ignored, and the old line is dropped
  outright when the new name is already set. `.env.bak` is written alongside the
  existing backups and restored if the migration rolls back.

  `selva doctor` reports the same deprecations without changing anything, covering
  this rename plus the four that were previously silent
  (`COMPUTE_DEFINITION_BYTE_CACHE_MB`, `COMPUTE_RESPONSE_CACHE_MB`,
  `DEFINITION_CACHE_TTL_MS`, `SELVA_FLAG_COMPUTE_DEBUG_VERBOSE`). The last of those
  is reported but not auto-fixed: its replacement encodes a value
  (`SELVA_FLAG_COMPUTE_DEBUG=verbose`), so migrate won't guess at it.

  Migration: run `selva migrate` to rewrite the env var, and pass `solveDeadlineMs`
  wherever you mount `ComputeApp` or build a driver.

- 4512068: The solve core moves out of `@selvajs/server/compute` into `@selvajs/solve/server`, so the whole
  "input change → solve result" chain has one owner on both sides of the wire.

  ## Breaking — `@selvajs/server`

  **1. The solve core moved and is NOT re-exported.** Update the import path:

  ```diff
  -import { runSolvePipeline, createClientCache } from '@selvajs/server/compute';
  +import { runSolvePipeline, createClientCache } from '@selvajs/solve/server';
  ```

  Affected: `runSolvePipeline`, `adaptEnvelopeToEncoding`, `COMPUTE_CONTRACT_VERSION`,
  `COMPUTE_VERSION_HEADER`, `transformInputParameter`, `createClientCache`, `serverIdentity`,
  `createDefinitionByteCache`, `createMemorySolveResultCache`, `deriveSolveCacheInputKey`,
  `encodeSolveCacheEntry`, `decodeSolveCacheEntry`, `gunzipEntryBody`, `createSolveCacheSingleFlight`,
  and their types (`SolveOutcome`, `SolveEnvelope`, `SolvePipelineArgs`, `SolvePipelineCacheHook`,
  `SolvePhaseMetrics`, `PipelineInput`, `CachedClient`, `ByteCacheRef`, `ByteCacheStats`,
  `SolveCacheConfigSubset`, …). Add `@selvajs/solve` as a dependency.

  **2. The root export is gone.** `import … from '@selvajs/server'` no longer resolves; use a subpath:

  ```diff
  -import { resolveComputeLimits } from '@selvajs/server';
  +import { resolveComputeLimits } from '@selvajs/server/compute';
  ```

  The root barrel re-exported all nine subpaths into a single 41-symbol namespace, which hid which
  slice a consumer actually depended on. Nothing in this repo imported it.

  ## What each package owns now

  `@selvajs/server/compute` is **10 exports it owns**: `resolveComputeLimits`,
  `createComputeRateLimiter`, the SSRF guard (`isSafeRemoteDefinitionUrl` /
  `assertSafeRemoteDefinitionUrl`), `createRemoteDefinitionFetcher`, and their helpers/types. That is
  HTTP request policy — admission control and URL safety — which is a different job from running a
  solve. `@selvajs/server` no longer depends on `@selvajs/solve` at all.

  A compatibility shim was considered and rejected: it left `/compute` at 24 exports of which 14 were
  borrowed, so the package's surface no longer described what the package did — the exact problem this
  extraction exists to fix.

  ## `@selvajs/solve` — new `./server` sub-path

  Alongside `./client` and `./shared`, and still deliberately **no root barrel**. Also newly exported:
  `ByteRefOutcome` and `SolveCacheSingleFlightOptions`, which existed but were never public.

  The client/server boundary is enforced three ways: no root barrel, eslint `no-restricted-imports` on
  `src/client/**`, and a bundle test that checks the shipped `dist/client.js` for server modules,
  `process.env` reads and `node:*` imports.

### Minor Changes

- 4512068: The v1 API gets a definition-addressed solve, a generated OpenAPI contract that a test keeps
  honest, and one shared shape for every handler in the tree.

  ## `POST /api/v1/definitions/{guid}/solve`

  The flagship action, and what the CLI's `solve` command maps to. It shares the whole solve core
  with `POST /api/v1/compute`, which was extracted into `$lib/server/compute/solve.server.ts`.

  The core takes a `SolveAccess` discriminated union (`user` | `share`), and the definition-addressed
  route can only construct `user` — so it cannot inherit the anonymous share-token branch, even if
  someone later edits the core. Share-token resolution stays in `/api/v1/compute`'s handler.

  An unreachable definition returns **404, not 403**. A guid is guessable, so `requireCanSolve`'s 403
  on this path would tell a caller whether a definition they cannot see exists. `/api/v1/compute`
  keeps its 403 — its callers navigated to the definition rather than probing an id.

  ## Idempotency

  The endpoint accepts an optional `Idempotency-Key`. A repeat within the TTL replays the first
  response instead of solving again, and the replay carries `Idempotency-Replayed: true`.

  **The store holds a promise, reserved before the solve starts.** The common case is a client
  retrying while the first solve is still running, so the second request joins the first rather than
  starting a second one. A rejected reservation is dropped, so a failed solve stays retryable instead
  of replaying an error for the whole TTL. The key is namespaced by caller — `Idempotency-Key` is
  client-chosen, so two tenants can pick the same string.

  This absorbs retries; it is not a result cache. The TTL is a fixed 5 minutes, and the store is
  **per-process** — correct for a single-instance deployment, useless the day a second one runs.

  New in `@selvajs/server/compute`: `createIdempotencyStore`, `DEFAULT_IDEMPOTENCY_MAX_KEYS`, and the
  `IdempotencyStore` / `IdempotencyStoreConfig` / `IdempotencyOutcome` types. Bounded and timer-free
  (amortized sweep plus a hard cap, driven by the call path) so the module has no lifecycle its
  callers lack.

  ## The contract is generated and enforced

  `packages/selva/openapi/v1.yaml` describes every v1 endpoint — auth schemes, pagination, the full
  `ApiErrorCode` enum, `x-internal` tags. Regenerate with `pnpm openapi:generate`; `pnpm test` fails
  when the committed file drifts from the code.

  **Request schemas are derived from the actual Zod validators** via `z.toJSONSchema` (Zod 4 emits
  JSON Schema natively, so there is no `zod-openapi` dependency), which meant moving them somewhere a
  generator can import: `$lib/server/api/v1/bodies.ts`. Hand-transcribing them would have reproduced
  exactly the shape drift the spec exists to catch. Response schemas are deliberately **not** derived
  — handlers build payloads from store records with no validator on the way out, so the envelopes are
  described precisely and individual resource bodies left open rather than claiming precision that
  does not exist.

  A conformance test enforces the contract rather than its existence: method+path parity in both
  directions, no bare `error(...)` anywhere in the tree, every collection paginating through the
  shared parser, no documented 403 without a 404 on a guessable-id route, and a platform-permission
  guard on every `/api/admin/**` handler. That last one matters because the `/admin` layout guard
  never ran for endpoints — "all admin routes guard themselves" held only by review until now. The
  assertions were verified by breaking them: a bare `error()`, a removed admin guard, and an
  unregistered route each failed the suite by name.

  `/docs/api` renders the public subset, filtered in the load function rather than the markup so
  internal endpoints never reach the page payload. The spec itself is served at
  `/docs/api/openapi.yaml`. Both are public — an API reference behind a login is hidden from the
  people deciding whether to integrate.

  ## Every handler has the same shape

  The route tree was 2070 lines in which the interesting part sat a few lines deep, and the
  boilerplate had already drifted: path params were validated two ways (18 via `GuidSchema`, 13 via a
  manual `if (!id)`), the `try { … } catch (handleApiError) }` tail appeared 59 times, and five upload
  handlers each formatted their own "Max size: N MB".

  Shared helpers now carry it — `apiRoute`, `requireCaller`, `requireParams`, `parseParam`,
  `parseBody`, `requireUpload`, `formText`, `collection`, `created`, `noContent`, `shaped`. The tree
  is 1825 lines with none of those patterns left.

  Two of those cleanups were correctness fixes:

  **Four list endpoints ignored documented query params.** Share links, versions, invites and project
  members each hand-rolled the pagination clamp, and all four had drifted from `parseListOptions`:
  they hardcoded the default limit, dropped `Math.trunc` (so `limit=5.9` reached the store), and
  silently ignored the `orderBy`/`orderDir` the spec documents them as accepting. They now honour
  both. A conformance assertion rejects an inline clamp on any endpoint the registry calls a
  collection, so a fifth copy cannot be written.

  **Secret stripping is structural rather than conventional.** `ShareLink.tokenHash`,
  `Invite.tokenHash` and `OrgComputeServer.apiKey` were removed by destructuring, which holds until
  someone edits the line away or adds a field to the stored type — neither fails a build, and the
  result is a credential in a response. Those payloads now parse through explicit response schemas, so
  a new field on a stored record is invisible to clients until it is added deliberately.

  `PATCH /api/v1/orgs/{orgId}/compute` was the last handler validating its body by hand; it is now a
  Zod schema, so the spec derives that body too. Its `apiKey` stays `.nullable().optional()` and
  deliberately not `.nullish()` — omitted keeps the stored key, `null` clears it, a string replaces
  it, and collapsing the first two would wipe a live Rhino.Compute credential on any save that left
  the field out.

  `/docs/` joins the public route prefixes in `hooks.server.ts`.

- 4512068: `createDefinitionLoader` gains a `skipComputeDefaults` option for callers that read schema structure
  rather than rendering a form.

  The loader always opened a `GrasshopperClient` and called `getIO`, even when the version row already
  carried a fresh cached schema. That is not redundant work — `getIO` is what merges compute default
  _values_ into the schema, and those are not persisted at upload — but it is work a structure-only
  caller never uses.

  The cost lands on list pages. Anything reading only what upload already persisted — input ids,
  `source.key`, widget types — pays a compute **connect** per definition to fetch defaults it
  discards, and a page resolving several definitions pays it several times over. The connect is the
  expensive part, not the `getIO` call it carries.

  With `skipComputeDefaults: true`, a version whose cached schema matches `UI_SCHEMA_VERSION` returns
  before `getClient` runs, so compute is not contacted at all. The returned shape is unchanged
  (`version`, `definitionSource`, `computeServer`, `schema`) — only `schema.inputs[].default` is
  absent, which is precisely what the caller opted out of.

  The fast path is conservative in both directions. A version with **no** cached schema, or one whose
  `schemaVersion` does not match the app's, falls through to the full path — so the result is always a
  valid current-format schema, never a stale one, and the ADR 0005 staleness rule still holds. Omitting
  the option changes nothing.

  **Do not set it for anything that renders a form.** A form built without compute defaults shows the
  wrong initial values.

  New export: the `DefinitionLoadOptions` type, as a fifth optional parameter on `DefinitionLoader`.
  Additive — existing four-argument calls are unaffected.

- 4512068: **Every deprecated symbol in `@selvajs/compute` is gone.** Nothing is left as a stub — this is a
  coordinated pre-1.0 major, so there is nothing to ease.

  **`camelcaseKeys` and `toCamelCase` are removed from `@selvajs/compute/core`.** They were
  deprecated in favour of `readField`, which now takes their export slot alongside `hasField`:

  ```diff
  -import { camelcaseKeys } from '@selvajs/compute/core';
  -const { schemas } = camelcaseKeys(entry) as { schemas?: UISchema[] };
  +import { readField } from '@selvajs/compute/core';
  +const schemas = readField<UISchema[]>(entry, 'schemas');
  ```

  Blanket key-rewriting was the wrong tool for wire payloads: it corrupted user-authored keys
  (value-list labels, `Display3d` → `display3d`) while the actual problem — server branches
  disagreeing on casing for a handful of known fields — is what `readField` solves per-field.

  **If you were unwrapping compute's schema endpoint with it, you had the bug described below.**
  Use the new `readSchemaResults` instead of hand-rolling the unwrap:

  ```diff
  -const results = camelcaseKeys(Array.isArray(raw) ? raw : [raw]) as { schemas?: UISchema[] }[];
  +import { readSchemaResults } from '@selvajs/compute/grasshopper';
  +const results = readSchemaResults<UISchema>(raw);
  ```

  **`ComputeConfig.suppressClientSideWarning` is removed.** Use `suppressBrowserWarning`, which it
  has been an alias for.

  **New: `readSchemaResults` on `@selvajs/compute/grasshopper`** — the one correct way to unwrap
  `/grasshopper/schema`'s `[{ FileName, Schemas }]` body.

  It exists because everyone who hand-rolled that unwrap got it wrong the same way. The wrapper's
  casing varies by server branch (mcneel `FileName`/`Schemas`, our fork `fileName`/`schemas`), so a
  fixed-key read yields `undefined` against half of them — and the endpoint answers 200 either way,
  so the failure surfaces as "this definition has no schemas". Reaching for `camelcaseKeys` looked
  like the fix but passed the response **array** to a shallow key-rewriter, which returns arrays
  untouched: same `undefined`, now with a comment claiming it was handled.

  That was live in this repo: every upload through `/api/v1/compute/schema` 422'd with "No schemas
  found in definition". Fixed here, and `@selvajs/server/definitions` re-exports the helper typed to
  `UISchema` so the app layer keeps its concrete type.

  `readSchemaResults<TSchema>(raw)` returns `SchemaEndpointResult<TSchema>[]` — `{ schemas?, error? }`
  per file. `TSchema` is pass-through; the helper reads only the two wrapper keys and never looks
  inside a schema, so `@selvajs/compute` still doesn't depend on `@selvajs/schemas`. Pass your own
  schema type, or omit it for `unknown`.

  Also removed the unused legacy test builders (`createMockGrasshopperInput` and friends,
  `createMockThreeGeometry`) from the package's test helpers.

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

### Patch Changes

- 4512068: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.
- 4512068: Fixed two bugs:

  - `POST /api/v1/compute/schema` reimplemented compute's fetch/error-mapping logic instead of
    reusing it. Extracted the shared part into `postSchemaFormData` (new export of
    `@selvajs/server/definitions`), used by both the single-file `fetchSchemaFromCompute` and the
    multi-file schema-preview route.
  - The admin health check's compute-reachability probe hit `/healthcheck`, a route the
    rhino.compute proxy doesn't have, so it always reported the default server as unreachable. It
    now reuses `ComputeServerStats.isServerOnline()` from `@selvajs/compute`, which probes the
    correct liveness root (`GET /`).

- 4512068: Fix the library app page solving against a route that no longer exists.

  The `/api/v1` restructure moved `POST /api/compute` to `POST /api/v1/compute`, but
  `routes/library/[guid]/+page.svelte` still pointed at the old path. Every solve on a
  published definition failed with a 404 whose body was SvelteKit's HTML error page, so the
  client reported `non-JSON error body (HTTP 404)` rather than a usable message.

  The path escaped the rename because it is passed as an `endpoint` string to
  `createComputeFetchSolveFn` instead of appearing as a literal `fetch('/api/...')` call —
  worth knowing before the next route move, since a grep for fetch sites will miss it again.

  The definition-upload assertion in the `core-loop` E2E had the same stale path
  (`/api/definitions`). It waited on a response that could never arrive, so a broken upload
  would surface as a timeout instead of a failed assertion.

  Comment-only corrections to paths the restructure invalidated: the three limit fields in
  `@selvajs/server`'s `compute/limits.ts` (`/api/compute` → `/api/v1/compute`), the
  `orgDefaults` pointer in `/api/admin/compute` (`/api/org/compute` →
  `/api/v1/orgs/[orgId]/compute`), and the PATCH reference in the team-members page.

- 4512068: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
- Updated dependencies [4512068]
  - @selvajs/platform@0.17.0
  - @selvajs/schemas@5.0.0
  - @selvajs/compute@4.0.0

## 1.0.0-beta.10

### Minor Changes

- a886b85: `createDefinitionLoader` gains a `skipComputeDefaults` option for callers that read schema structure
  rather than rendering a form.

  The loader always opened a `GrasshopperClient` and called `getIO`, even when the version row already
  carried a fresh cached schema. That is not redundant work — `getIO` is what merges compute default
  _values_ into the schema, and those are not persisted at upload — but it is work a structure-only
  caller never uses.

  The cost lands on list pages. Anything reading only what upload already persisted — input ids,
  `source.key`, widget types — pays a compute **connect** per definition to fetch defaults it
  discards, and a page resolving several definitions pays it several times over. The connect is the
  expensive part, not the `getIO` call it carries.

  With `skipComputeDefaults: true`, a version whose cached schema matches `UI_SCHEMA_VERSION` returns
  before `getClient` runs, so compute is not contacted at all. The returned shape is unchanged
  (`version`, `definitionSource`, `computeServer`, `schema`) — only `schema.inputs[].default` is
  absent, which is precisely what the caller opted out of.

  The fast path is conservative in both directions. A version with **no** cached schema, or one whose
  `schemaVersion` does not match the app's, falls through to the full path — so the result is always a
  valid current-format schema, never a stale one, and the ADR 0005 staleness rule still holds. Omitting
  the option changes nothing.

  **Do not set it for anything that renders a form.** A form built without compute defaults shows the
  wrong initial values.

  New export: the `DefinitionLoadOptions` type, as a fifth optional parameter on `DefinitionLoader`.
  Additive — existing four-argument calls are unaffected.

### Patch Changes

- Updated dependencies [a886b85]
  - @selvajs/compute@4.0.0-beta.7

## 1.0.0-beta.9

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

### Patch Changes

- Updated dependencies [39db6f5]
  - @selvajs/compute@4.0.0-beta.6
  - @selvajs/platform@0.17.0-beta.3
  - @selvajs/schemas@5.0.0-beta.3

## 1.0.0-beta.8

### Patch Changes

- a011c5e: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

- Updated dependencies [0629321]
- Updated dependencies [a011c5e]
  - @selvajs/schemas@5.0.0-beta.2
  - @selvajs/platform@0.16.1-beta.2
  - @selvajs/compute@4.0.0-beta.5

## 1.0.0-beta.7

### Patch Changes

- 0e2c428: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.
- Updated dependencies [0e2c428]
  - @selvajs/platform@0.16.1-beta.1
  - @selvajs/schemas@5.0.0-beta.1
  - @selvajs/compute@4.0.0-beta.4

## 1.0.0-beta.6

### Patch Changes

- 28944ae: Fixed two bugs:

  - `POST /api/v1/compute/schema` reimplemented compute's fetch/error-mapping logic instead of
    reusing it. Extracted the shared part into `postSchemaFormData` (new export of
    `@selvajs/server/definitions`), used by both the single-file `fetchSchemaFromCompute` and the
    multi-file schema-preview route.
  - The admin health check's compute-reachability probe hit `/healthcheck`, a route the
    rhino.compute proxy doesn't have, so it always reported the default server as unreachable. It
    now reuses `ComputeServerStats.isServerOnline()` from `@selvajs/compute`, which probes the
    correct liveness root (`GET /`).

## 1.0.0-beta.5

### Major Changes

- 5292563: **Public vocabulary stops promising Rhino.** Coordinated pre-1.0 major — no deprecation shims, no
  aliases left behind. Every reference across the workspace was updated in the same commit.

  ```diff
  -import { fetchRhinoCompute, RhinoComputeError } from '@selvajs/compute/core';
  +import { fetchCompute, ComputeError } from '@selvajs/compute/core';
  ```

  ```diff
  -import type { GrasshopperParamType, GrasshopperInputStructure } from '@selvajs/schemas';
  +import type { ParamType, InputStructure } from '@selvajs/schemas';
  ```

  Both renamed schema types were already backend-agnostic in value (`ParamType` is
  `number|integer|boolean|text|valueList|dynamicValueList|file|color|generic`; `InputStructure` is
  just arity — `item|list|tree`). Only the names were Rhino-flavored. The rename does not touch wire
  data: `paramType` still serializes as its lowercase string value, never the type name. Regenerated
  via `pnpm generate` — the C# plugin types regenerate too (`Plugin/Selva.Schema/Models/UISchema.Generated.cs`),
  so this needs a plugin rebuild.

  **`@selvajs/compute`'s root barrel is gone** — subpaths only, matching `@selvajs/solve` (no root
  export) and `@selvajs/visualization` (root deliberately empty):

  ```diff
  -import { GrasshopperClient } from '@selvajs/compute';
  +import { GrasshopperClient } from '@selvajs/compute/grasshopper';
  ```

  **Env var renamed:** `MAX_GH_FILE_SIZE_BYTES` → `MAX_DEFINITION_FILE_SIZE_BYTES`. No dual-read —
  operators update `.env` on upgrade. Everything else in `.env.example` was already neutral
  (`COMPUTE_*`).

  Also reworded the Rhino-flavored doc strings in `ui-schema.json` that described backend-agnostic
  fields (e.g. a parameter identifier documented as "Grasshopper instance GUID" when the field
  itself is just a bare string, backend-specific by convention rather than by type).

### Patch Changes

- Updated dependencies [5292563]
  - @selvajs/compute@4.0.0-beta.3
  - @selvajs/schemas@5.0.0-beta.0
  - @selvajs/platform@0.16.1-beta.0

## 1.0.0-beta.4

### Minor Changes

- 9f60b66: **Every deprecated symbol in `@selvajs/compute` is gone.** Nothing is left as a stub — this is a
  coordinated pre-1.0 major, so there is nothing to ease.

  **`camelcaseKeys` and `toCamelCase` are removed from `@selvajs/compute/core`.** They were
  deprecated in favour of `readField`, which now takes their export slot alongside `hasField`:

  ```diff
  -import { camelcaseKeys } from '@selvajs/compute/core';
  -const { schemas } = camelcaseKeys(entry) as { schemas?: UISchema[] };
  +import { readField } from '@selvajs/compute/core';
  +const schemas = readField<UISchema[]>(entry, 'schemas');
  ```

  Blanket key-rewriting was the wrong tool for wire payloads: it corrupted user-authored keys
  (value-list labels, `Display3d` → `display3d`) while the actual problem — server branches
  disagreeing on casing for a handful of known fields — is what `readField` solves per-field.

  **If you were unwrapping compute's schema endpoint with it, you had the bug described below.**
  Use the new `readSchemaResults` instead of hand-rolling the unwrap:

  ```diff
  -const results = camelcaseKeys(Array.isArray(raw) ? raw : [raw]) as { schemas?: UISchema[] }[];
  +import { readSchemaResults } from '@selvajs/compute/grasshopper';
  +const results = readSchemaResults<UISchema>(raw);
  ```

  **`ComputeConfig.suppressClientSideWarning` is removed.** Use `suppressBrowserWarning`, which it
  has been an alias for.

  **New: `readSchemaResults` on `@selvajs/compute/grasshopper`** — the one correct way to unwrap
  `/grasshopper/schema`'s `[{ FileName, Schemas }]` body.

  It exists because everyone who hand-rolled that unwrap got it wrong the same way. The wrapper's
  casing varies by server branch (mcneel `FileName`/`Schemas`, our fork `fileName`/`schemas`), so a
  fixed-key read yields `undefined` against half of them — and the endpoint answers 200 either way,
  so the failure surfaces as "this definition has no schemas". Reaching for `camelcaseKeys` looked
  like the fix but passed the response **array** to a shallow key-rewriter, which returns arrays
  untouched: same `undefined`, now with a comment claiming it was handled.

  That was live in this repo: every upload through `/api/v1/compute/schema` 422'd with "No schemas
  found in definition". Fixed here, and `@selvajs/server/definitions` re-exports the helper typed to
  `UISchema` so the app layer keeps its concrete type.

  `readSchemaResults<TSchema>(raw)` returns `SchemaEndpointResult<TSchema>[]` — `{ schemas?, error? }`
  per file. `TSchema` is pass-through; the helper reads only the two wrapper keys and never looks
  inside a schema, so `@selvajs/compute` still doesn't depend on `@selvajs/schemas`. Pass your own
  schema type, or omit it for `unknown`.

  Also removed the unused legacy test builders (`createMockGrasshopperInput` and friends,
  `createMockThreeGeometry`) from the package's test helpers.

### Patch Changes

- Updated dependencies [9f60b66]
- Updated dependencies [9f60b66]
  - @selvajs/compute@4.0.0-beta.2

## 1.0.0-beta.3

### Patch Changes

- 2cc44d3: Fix the library app page solving against a route that no longer exists.

  The `/api/v1` restructure moved `POST /api/compute` to `POST /api/v1/compute`, but
  `routes/library/[guid]/+page.svelte` still pointed at the old path. Every solve on a
  published definition failed with a 404 whose body was SvelteKit's HTML error page, so the
  client reported `non-JSON error body (HTTP 404)` rather than a usable message.

  The path escaped the rename because it is passed as an `endpoint` string to
  `createComputeFetchSolveFn` instead of appearing as a literal `fetch('/api/...')` call —
  worth knowing before the next route move, since a grep for fetch sites will miss it again.

  The definition-upload assertion in the `core-loop` E2E had the same stale path
  (`/api/definitions`). It waited on a response that could never arrive, so a broken upload
  would surface as a timeout instead of a failed assertion.

  Comment-only corrections to paths the restructure invalidated: the three limit fields in
  `@selvajs/server`'s `compute/limits.ts` (`/api/compute` → `/api/v1/compute`), the
  `orgDefaults` pointer in `/api/admin/compute` (`/api/org/compute` →
  `/api/v1/orgs/[orgId]/compute`), and the PATCH reference in the team-members page.

## 1.0.0-beta.2

### Minor Changes

- 3485634: The v1 API gets a definition-addressed solve, a generated OpenAPI contract that a test keeps
  honest, and one shared shape for every handler in the tree.

  ## `POST /api/v1/definitions/{guid}/solve`

  The flagship action, and what the CLI's `solve` command maps to. It shares the whole solve core
  with `POST /api/v1/compute`, which was extracted into `$lib/server/compute/solve.server.ts`.

  The core takes a `SolveAccess` discriminated union (`user` | `share`), and the definition-addressed
  route can only construct `user` — so it cannot inherit the anonymous share-token branch, even if
  someone later edits the core. Share-token resolution stays in `/api/v1/compute`'s handler.

  An unreachable definition returns **404, not 403**. A guid is guessable, so `requireCanSolve`'s 403
  on this path would tell a caller whether a definition they cannot see exists. `/api/v1/compute`
  keeps its 403 — its callers navigated to the definition rather than probing an id.

  ## Idempotency

  The endpoint accepts an optional `Idempotency-Key`. A repeat within the TTL replays the first
  response instead of solving again, and the replay carries `Idempotency-Replayed: true`.

  **The store holds a promise, reserved before the solve starts.** The common case is a client
  retrying while the first solve is still running, so the second request joins the first rather than
  starting a second one. A rejected reservation is dropped, so a failed solve stays retryable instead
  of replaying an error for the whole TTL. The key is namespaced by caller — `Idempotency-Key` is
  client-chosen, so two tenants can pick the same string.

  This absorbs retries; it is not a result cache. The TTL is a fixed 5 minutes, and the store is
  **per-process** — correct for a single-instance deployment, useless the day a second one runs.

  New in `@selvajs/server/compute`: `createIdempotencyStore`, `DEFAULT_IDEMPOTENCY_MAX_KEYS`, and the
  `IdempotencyStore` / `IdempotencyStoreConfig` / `IdempotencyOutcome` types. Bounded and timer-free
  (amortized sweep plus a hard cap, driven by the call path) so the module has no lifecycle its
  callers lack.

  ## The contract is generated and enforced

  `packages/selva/openapi/v1.yaml` describes every v1 endpoint — auth schemes, pagination, the full
  `ApiErrorCode` enum, `x-internal` tags. Regenerate with `pnpm openapi:generate`; `pnpm test` fails
  when the committed file drifts from the code.

  **Request schemas are derived from the actual Zod validators** via `z.toJSONSchema` (Zod 4 emits
  JSON Schema natively, so there is no `zod-openapi` dependency), which meant moving them somewhere a
  generator can import: `$lib/server/api/v1/bodies.ts`. Hand-transcribing them would have reproduced
  exactly the shape drift the spec exists to catch. Response schemas are deliberately **not** derived
  — handlers build payloads from store records with no validator on the way out, so the envelopes are
  described precisely and individual resource bodies left open rather than claiming precision that
  does not exist.

  A conformance test enforces the contract rather than its existence: method+path parity in both
  directions, no bare `error(...)` anywhere in the tree, every collection paginating through the
  shared parser, no documented 403 without a 404 on a guessable-id route, and a platform-permission
  guard on every `/api/admin/**` handler. That last one matters because the `/admin` layout guard
  never ran for endpoints — "all admin routes guard themselves" held only by review until now. The
  assertions were verified by breaking them: a bare `error()`, a removed admin guard, and an
  unregistered route each failed the suite by name.

  `/docs/api` renders the public subset, filtered in the load function rather than the markup so
  internal endpoints never reach the page payload. The spec itself is served at
  `/docs/api/openapi.yaml`. Both are public — an API reference behind a login is hidden from the
  people deciding whether to integrate.

  ## Every handler has the same shape

  The route tree was 2070 lines in which the interesting part sat a few lines deep, and the
  boilerplate had already drifted: path params were validated two ways (18 via `GuidSchema`, 13 via a
  manual `if (!id)`), the `try { … } catch (handleApiError) }` tail appeared 59 times, and five upload
  handlers each formatted their own "Max size: N MB".

  Shared helpers now carry it — `apiRoute`, `requireCaller`, `requireParams`, `parseParam`,
  `parseBody`, `requireUpload`, `formText`, `collection`, `created`, `noContent`, `shaped`. The tree
  is 1825 lines with none of those patterns left.

  Two of those cleanups were correctness fixes:

  **Four list endpoints ignored documented query params.** Share links, versions, invites and project
  members each hand-rolled the pagination clamp, and all four had drifted from `parseListOptions`:
  they hardcoded the default limit, dropped `Math.trunc` (so `limit=5.9` reached the store), and
  silently ignored the `orderBy`/`orderDir` the spec documents them as accepting. They now honour
  both. A conformance assertion rejects an inline clamp on any endpoint the registry calls a
  collection, so a fifth copy cannot be written.

  **Secret stripping is structural rather than conventional.** `ShareLink.tokenHash`,
  `Invite.tokenHash` and `OrgComputeServer.apiKey` were removed by destructuring, which holds until
  someone edits the line away or adds a field to the stored type — neither fails a build, and the
  result is a credential in a response. Those payloads now parse through explicit response schemas, so
  a new field on a stored record is invisible to clients until it is added deliberately.

  `PATCH /api/v1/orgs/{orgId}/compute` was the last handler validating its body by hand; it is now a
  Zod schema, so the spec derives that body too. Its `apiKey` stays `.nullable().optional()` and
  deliberately not `.nullish()` — omitted keeps the stored key, `null` clears it, a string replaces
  it, and collapsing the first two would wipe a live Rhino.Compute credential on any save that left
  the field out.

  `/docs/` joins the public route prefixes in `hooks.server.ts`.

## 1.0.0-beta.1

### Major Changes

- b9c9d6a: One name, one value, for how long a solve may run. The deadline is now sourced
  from the server and carried unchanged to the browser's `AbortController`, rather
  than each layer keeping its own answer under its own name.

  **Fixed — the client could abort a solve the server would have finished.** The
  throttle defaulted to `60_000` while the server's deadline was `100_000`, so any
  host that embedded `<ComputeApp>` without passing a timeout aborted at 60 s a
  solve the server was still happily running. The user saw a failure for work that
  succeeded. `@selvajs/solve` can't read env, so the fix is to require the value
  rather than guess it — there is no client-side default left to drift.

  **Breaking — the per-solve deadline is now required:**

  - `createAsyncThrottle`: `options.timeout` → **`options.runDeadlineMs`**, required,
    and the options bag itself is no longer optional. The name says what elapses;
    the throttle is generic, so its field is named after a run, not a solve.
  - `createRequestResponseDriver`: `options.timeout` → **`options.solveDeadlineMs`**,
    required.
  - `ComputeApp`: `solveTimeoutMs?` → **`solveDeadlineMs`**, required. Pass the value
    the server enforces; omitting it is now a type error rather than a silent 60 s.
  - `ComputeLimits.maxSolveDurationMs` → **`solveDeadlineMs`**.

  **Renamed — `MAX_SOLVE_DURATION_MS` → `COMPUTE_SOLVE_DEADLINE_MS`.** It joins the
  `COMPUTE_*` namespace every other compute knob already uses, and says what it
  bounds — one solve — instead of a vague "duration". The old name still works for
  one minor version and warns at boot, so no deployment breaks on upgrade.

  **`selva migrate` now rewrites deprecated env keys in your `.env`**, so a tuned
  value survives the shim being dropped later instead of silently reverting to a
  default. Only the key changes — value, comments, ordering and spacing are left
  byte-identical, a commented-out old name is ignored, and the old line is dropped
  outright when the new name is already set. `.env.bak` is written alongside the
  existing backups and restored if the migration rolls back.

  `selva doctor` reports the same deprecations without changing anything, covering
  this rename plus the four that were previously silent
  (`COMPUTE_DEFINITION_BYTE_CACHE_MB`, `COMPUTE_RESPONSE_CACHE_MB`,
  `DEFINITION_CACHE_TTL_MS`, `SELVA_FLAG_COMPUTE_DEBUG_VERBOSE`). The last of those
  is reported but not auto-fixed: its replacement encodes a value
  (`SELVA_FLAG_COMPUTE_DEBUG=verbose`), so migrate won't guess at it.

  Migration: run `selva migrate` to rewrite the env var, and pass `solveDeadlineMs`
  wherever you mount `ComputeApp` or build a driver.

## 1.0.0-beta.0

### Major Changes

- 49cac15: The solve core moves out of `@selvajs/server/compute` into `@selvajs/solve/server`, so the whole
  "input change → solve result" chain has one owner on both sides of the wire.

  ## Breaking — `@selvajs/server`

  **1. The solve core moved and is NOT re-exported.** Update the import path:

  ```diff
  -import { runSolvePipeline, createClientCache } from '@selvajs/server/compute';
  +import { runSolvePipeline, createClientCache } from '@selvajs/solve/server';
  ```

  Affected: `runSolvePipeline`, `adaptEnvelopeToEncoding`, `COMPUTE_CONTRACT_VERSION`,
  `COMPUTE_VERSION_HEADER`, `transformInputParameter`, `createClientCache`, `serverIdentity`,
  `createDefinitionByteCache`, `createMemorySolveResultCache`, `deriveSolveCacheInputKey`,
  `encodeSolveCacheEntry`, `decodeSolveCacheEntry`, `gunzipEntryBody`, `createSolveCacheSingleFlight`,
  and their types (`SolveOutcome`, `SolveEnvelope`, `SolvePipelineArgs`, `SolvePipelineCacheHook`,
  `SolvePhaseMetrics`, `PipelineInput`, `CachedClient`, `ByteCacheRef`, `ByteCacheStats`,
  `SolveCacheConfigSubset`, …). Add `@selvajs/solve` as a dependency.

  **2. The root export is gone.** `import … from '@selvajs/server'` no longer resolves; use a subpath:

  ```diff
  -import { resolveComputeLimits } from '@selvajs/server';
  +import { resolveComputeLimits } from '@selvajs/server/compute';
  ```

  The root barrel re-exported all nine subpaths into a single 41-symbol namespace, which hid which
  slice a consumer actually depended on. Nothing in this repo imported it.

  ## What each package owns now

  `@selvajs/server/compute` is **10 exports it owns**: `resolveComputeLimits`,
  `createComputeRateLimiter`, the SSRF guard (`isSafeRemoteDefinitionUrl` /
  `assertSafeRemoteDefinitionUrl`), `createRemoteDefinitionFetcher`, and their helpers/types. That is
  HTTP request policy — admission control and URL safety — which is a different job from running a
  solve. `@selvajs/server` no longer depends on `@selvajs/solve` at all.

  A compatibility shim was considered and rejected: it left `/compute` at 24 exports of which 14 were
  borrowed, so the package's surface no longer described what the package did — the exact problem this
  extraction exists to fix.

  ## `@selvajs/solve` — new `./server` sub-path

  Alongside `./client` and `./shared`, and still deliberately **no root barrel**. Also newly exported:
  `ByteRefOutcome` and `SolveCacheSingleFlightOptions`, which existed but were never public.

  The client/server boundary is enforced three ways: no root barrel, eslint `no-restricted-imports` on
  `src/client/**`, and a bundle test that checks the shipped `dist/client.js` for server modules,
  `process.env` reads and `node:*` imports.

### Patch Changes

- Updated dependencies [53da168]
- Updated dependencies [7751bd0]
  - @selvajs/compute@4.0.0-beta.0

## 0.2.1

### Patch Changes

- Updated dependencies [efb003a]
  - @selvajs/platform@0.16.0

## 0.2.0

### Minor Changes

- aa2abf6: Beta release covering the pre-open-source hardening pass and follow-on work across the app stack:

  - **Audit/erasure**: user-deletion erasure now scrubs `audit_events`, `invites`, and redacts embedded emails from surviving `invite.created` payloads; `solve_metrics` is anonymized rather than cascaded.
  - **Logging**: structured logging via Pino with request-ID correlation, replacing ad hoc console logging across the server.
  - **Caching**: durable L2 solve-result cache with a memory backend, client-side result memoization (LRU), warm-client caching per server, backpressure controls, and definition byte caching; response wire-size tracking feeds caching efficiency metrics.
  - **Definitions**: extracted definitions server slice (`@selvajs/server/definitions`) with schema-version-aware extraction/caching and hardened schema-version parsing/error handling.
  - **Tests**: new e2e core-loop tests against a fake compute server, and per-file test isolation to fix flaky mocks.

- 5077fe9: Adding advanced caching
- 594b5ad: Adding advanced caching
- 2673995: Extract the definitions server slice into `@selvajs/server/definitions` (embeddable-server-layer K4) and implement the ADR 0005 schema-versioning story:

  - **`@selvajs/server/definitions`** — new subpath exporting `DefinitionService` (write orchestration across data + storage), `fetchSchemaFromCompute` / `SchemaExtractionError` (the upload validate-and-cache gate), `assertSupportedSchemaVersion` (rejects schemas authored with a newer plugin than the app supports), and `createDefinitionLoader` (the render loader, all wiring injected via `DefinitionLoaderDeps`). The loader treats a stored schema as a disposable cache: used only when its `schemaVersion` matches the app's `UI_SCHEMA_VERSION`, otherwise re-extracted from compute (which runs the C# migrator) and persisted back best-effort.
  - Fixed a latent bug in schema extraction: shallow `camelcaseKeys` is a no-op on arrays, so the PascalCase `Schemas` wrapper key from compute was never normalized; each wrapper element is now camelcased individually.
  - **`@selvajs/supabase-provider`** — new migration adding a `schema_version` GENERATED column on `definition_versions` (derived from `schema->>'schemaVersion'`, ops/diagnostics only).
  - **`@selvajs/selva`** — `DefinitionService`, `schemaExtraction.server`, and `loadForRender.server` are now thin bindings over `@selvajs/server/definitions`.

- 2673995: Extract the configurable provider wiring into `@selvajs/server/providers` (embeddable-server-layer K5):

  - **`createSelvaProviders(env, options)`** — the reusable core of the app's composition root: env-driven provider selection (`SELVA_AUTH_PROVIDER` / `SELVA_DATA_PROVIDER` / `SELVA_STORAGE_PROVIDER`) over a caller-supplied `ProviderRegistry` of `fromEnv`-style factories, the external `selva.config.js` override (pass `configPath`), lazy memoized instantiation (nothing touches provider secrets at import/build time), flags (`SELVA_FLAG_*`, compile-time-exhaustive over `SelvaFlags`), branding with defaults, tenancy parsing, and the solve-metrics duck-type pick. Provider implementations are NOT bundled — the registry keeps this package free of dependencies on `@selvajs/local-provider` / `@selvajs/supabase-provider`.
  - **`@selvajs/selva`** — `providers.server.ts` is now the app's composition root only: the bundled-provider registry, service singletons, and Sentry/process-hook error reporting; all wiring logic delegates to the package runtime.
  - The shared `readBool`/`readPositiveInt` env parsers now warn with a `[selva]` prefix (previously `[computeLimits]`), since they serve provider flags too.

- 8860c4b: Second-wave reusable utilities extracted from the Selva app into `@selvajs/server` (tracker items E1–E6), each as a new subpath:

  - `@selvajs/server/tokens` — `createTokenCodec({ prefix, secret })`, the HMAC capability-token primitive behind share links and invites (mint 32-byte base64url tokens, HMAC-SHA256 hash at rest, constant-time hash compare, prefix recognition). The factory enforces a ≥32-character secret so a short dev secret can't reach production silently; the app's share-link and invite token modules are now thin env bindings over one codec each.
  - `@selvajs/server/errors` — `SentryErrorReporter`, the `IErrorReporter` implementation backed by a dynamically-imported `@sentry/node` (now an optional peer dependency). Literal move from the app.
  - `@selvajs/server/http` — `safeRedirectTarget` (open-redirect guard), `declaredBodySizeExceeds` (transport-agnostic Content-Length guard; the app maps it to its 413), `applySecurityHeaders` (nosniff / Referrer-Policy / Permissions-Policy / opt-in HSTS; CSP and frame headers deliberately omitted for iframe embedding — cache-control stays app policy), and `createRouteClassifier` (deny-by-default route classification: exact public pages, public prefixes, public APIs, one self-gating prefix, static assets — the app supplies its route values).
  - `@selvajs/server/access` — `createProjectAccessInputBuilder(deps)`, the marshalling layer between an app's providers and platform's pure access rules: it owns the "which rows does each project visibility need" knowledge (`platform`→grants, `private`→member, `org`/`public`→member+orgMember with the cross-org-public skip) plus the zero-I/O `projectAccessInputFromRows` for batched listing pages. Row lookups and flag reads are injected as functions.
  - `@selvajs/server/ops` — channel-aware `parseSemver`/`isNewer` (stable ignores pre-release tails; beta orders `-beta.N` and ranks a stable core above its betas) and the `ReleaseChannel` type.
  - `ComputeRateLimiter` gains `peek(key)` and `clear(key)`, making it usable for failure-counting flows; the app's hand-rolled admin login rate limiter is deleted in favor of a limiter instance from this package.

### Patch Changes

- 79b1c7d: Local version bump for @selvajs/server (not yet published to npm).
- Updated dependencies [aa2abf6]
- Updated dependencies [5077fe9]
- Updated dependencies [b0d8bd8]
- Updated dependencies [b8607d4]
- Updated dependencies [243ae19]
- Updated dependencies [21124cb]
- Updated dependencies [2673995]
- Updated dependencies [a8e1b47]
- Updated dependencies [2f787d9]
- Updated dependencies [5b37862]
  - @selvajs/compute@3.1.0
  - @selvajs/platform@0.15.0
  - @selvajs/schemas@4.7.0

## 0.2.0-beta.6

### Minor Changes

- Adding advanced caching

### Patch Changes

- Updated dependencies
  - @selvajs/compute@3.1.0-beta.15
  - @selvajs/platform@0.15.0-beta.4
  - @selvajs/schemas@4.7.0-beta.2

## 0.2.0-beta.5

### Minor Changes

- aa2abf6: Beta release covering the pre-open-source hardening pass and follow-on work across the app stack:

  - **Audit/erasure**: user-deletion erasure now scrubs `audit_events`, `invites`, and redacts embedded emails from surviving `invite.created` payloads; `solve_metrics` is anonymized rather than cascaded.
  - **Logging**: structured logging via Pino with request-ID correlation, replacing ad hoc console logging across the server.
  - **Caching**: durable L2 solve-result cache with a memory backend, client-side result memoization (LRU), warm-client caching per server, backpressure controls, and definition byte caching; response wire-size tracking feeds caching efficiency metrics.
  - **Definitions**: extracted definitions server slice (`@selvajs/server/definitions`) with schema-version-aware extraction/caching and hardened schema-version parsing/error handling.
  - **Tests**: new e2e core-loop tests against a fake compute server, and per-file test isolation to fix flaky mocks.

### Patch Changes

- Updated dependencies [aa2abf6]
  - @selvajs/compute@3.1.0-beta.12

## 0.2.0-beta.4

### Patch Changes

- Updated dependencies
  - @selvajs/platform@0.15.0-beta.1

## 0.2.0-beta.3

### Minor Changes

- 594b5ad: Adding advanced caching

## 0.2.0-beta.2

### Minor Changes

- 8860c4b: Second-wave reusable utilities extracted from the Selva app into `@selvajs/server` (tracker items E1–E6), each as a new subpath:

  - `@selvajs/server/tokens` — `createTokenCodec({ prefix, secret })`, the HMAC capability-token primitive behind share links and invites (mint 32-byte base64url tokens, HMAC-SHA256 hash at rest, constant-time hash compare, prefix recognition). The factory enforces a ≥32-character secret so a short dev secret can't reach production silently; the app's share-link and invite token modules are now thin env bindings over one codec each.
  - `@selvajs/server/errors` — `SentryErrorReporter`, the `IErrorReporter` implementation backed by a dynamically-imported `@sentry/node` (now an optional peer dependency). Literal move from the app.
  - `@selvajs/server/http` — `safeRedirectTarget` (open-redirect guard), `declaredBodySizeExceeds` (transport-agnostic Content-Length guard; the app maps it to its 413), `applySecurityHeaders` (nosniff / Referrer-Policy / Permissions-Policy / opt-in HSTS; CSP and frame headers deliberately omitted for iframe embedding — cache-control stays app policy), and `createRouteClassifier` (deny-by-default route classification: exact public pages, public prefixes, public APIs, one self-gating prefix, static assets — the app supplies its route values).
  - `@selvajs/server/access` — `createProjectAccessInputBuilder(deps)`, the marshalling layer between an app's providers and platform's pure access rules: it owns the "which rows does each project visibility need" knowledge (`platform`→grants, `private`→member, `org`/`public`→member+orgMember with the cross-org-public skip) plus the zero-I/O `projectAccessInputFromRows` for batched listing pages. Row lookups and flag reads are injected as functions.
  - `@selvajs/server/ops` — channel-aware `parseSemver`/`isNewer` (stable ignores pre-release tails; beta orders `-beta.N` and ranks a stable core above its betas) and the `ReleaseChannel` type.
  - `ComputeRateLimiter` gains `peek(key)` and `clear(key)`, making it usable for failure-counting flows; the app's hand-rolled admin login rate limiter is deleted in favor of a limiter instance from this package.

## 0.2.0-beta.1

### Patch Changes

- Local version bump for @selvajs/server (not yet published to npm).

## 0.2.0-beta.0

### Minor Changes

- 2673995: Extract the definitions server slice into `@selvajs/server/definitions` (embeddable-server-layer K4) and implement the ADR 0005 schema-versioning story:

  - **`@selvajs/server/definitions`** — new subpath exporting `DefinitionService` (write orchestration across data + storage), `fetchSchemaFromCompute` / `SchemaExtractionError` (the upload validate-and-cache gate), `assertSupportedSchemaVersion` (rejects schemas authored with a newer plugin than the app supports), and `createDefinitionLoader` (the render loader, all wiring injected via `DefinitionLoaderDeps`). The loader treats a stored schema as a disposable cache: used only when its `schemaVersion` matches the app's `UI_SCHEMA_VERSION`, otherwise re-extracted from compute (which runs the C# migrator) and persisted back best-effort.
  - Fixed a latent bug in schema extraction: shallow `camelcaseKeys` is a no-op on arrays, so the PascalCase `Schemas` wrapper key from compute was never normalized; each wrapper element is now camelcased individually.
  - **`@selvajs/supabase-provider`** — new migration adding a `schema_version` GENERATED column on `definition_versions` (derived from `schema->>'schemaVersion'`, ops/diagnostics only).
  - **`@selvajs/selva`** — `DefinitionService`, `schemaExtraction.server`, and `loadForRender.server` are now thin bindings over `@selvajs/server/definitions`.

- 2673995: Extract the configurable provider wiring into `@selvajs/server/providers` (embeddable-server-layer K5):

  - **`createSelvaProviders(env, options)`** — the reusable core of the app's composition root: env-driven provider selection (`SELVA_AUTH_PROVIDER` / `SELVA_DATA_PROVIDER` / `SELVA_STORAGE_PROVIDER`) over a caller-supplied `ProviderRegistry` of `fromEnv`-style factories, the external `selva.config.js` override (pass `configPath`), lazy memoized instantiation (nothing touches provider secrets at import/build time), flags (`SELVA_FLAG_*`, compile-time-exhaustive over `SelvaFlags`), branding with defaults, tenancy parsing, and the solve-metrics duck-type pick. Provider implementations are NOT bundled — the registry keeps this package free of dependencies on `@selvajs/local-provider` / `@selvajs/supabase-provider`.
  - **`@selvajs/selva`** — `providers.server.ts` is now the app's composition root only: the bundled-provider registry, service singletons, and Sentry/process-hook error reporting; all wiring logic delegates to the package runtime.
  - The shared `readBool`/`readPositiveInt` env parsers now warn with a `[selva]` prefix (previously `[computeLimits]`), since they serve provider flags too.

### Patch Changes

- Updated dependencies [2673995]
  - @selvajs/schemas@4.7.0-beta.0
  - @selvajs/platform@0.14.3-beta.0
