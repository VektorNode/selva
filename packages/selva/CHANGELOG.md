# @selvajs/selva

## 4.23.0

### Minor Changes

- 1aa144a: The schema says which inputs take a list or a tree. The plugin saved `inputStructure: "item"` for every input; from schema 2.24.0 it follows the param, and `atMost` is saved for every input. Comparing with a version saved before that reports no structure change, since the older schema never knew. Update Selva before the Selva plugin on the Compute server: an older Selva refuses a schema from the newer plugin.

  The MCP form text names inputs that take a list, with their limit, or a data tree. In the solve view, checklists and lists holding one value keep their control. A number or text list holding several values no longer gets one, since solving from the view sent it as one broken value.

- 1aa144a: A solve no longer sees a value from an earlier solve. Rhino.Compute keeps a definition open between requests and changes only the inputs a request names, so an input left empty kept whatever the previous caller, possibly another user, had sent. Selva now names every input of the stored schema in every solve, and sends an empty tree for one that has neither a value nor a default. This works with the Compute servers already deployed.

  An empty input falls back to the value saved in the file. One case loses it: a Get Geometry, Get Point, Get Line or Get Plane whose default is computed by a component wired into it. Selva cannot read such a default, so the input now solves empty when nobody fills it.

  `@selvajs/compute`: `TreeBuilder.fromValues` and `TreeBuilder.fromInputParams` return a tree for every entry, empty when it has no value, instead of dropping the entry. A caller that wants an input left as it is must leave the entry out.

  `@selvajs/server`: `applySavedValues` and `savedValuesFromRecord` are exported from `/definitions`.

- 4fffdb4: A definition page says when results are missing because the Compute server lacks a plugin, and names the plugin. Before, the page could stay blank with only a warning count in the footer. The notice goes away once the plugin is installed and the definition solves again.

  `@selvajs/ui`: `ComputeApp` takes `missingPlugins`, the names in a version's `inventorySummary.missingPlugins`.

- 1aa144a: A definition can name the units Selva solves it in. The author picks them under **Solve in** in the builder's app settings, and the 3D view, measuring and drawn inputs follow. Without a choice it solves in millimeters, as before. A definition drawn in meters keeps solving in millimeters until its author picks meters, saves and uploads a new version. Comparing versions lists a change of units.

  `@selvajs/schemas`: the schema gains an optional `modelUnits`.

  `@selvajs/compute`: `modelunits` can be set per solve, on `GrasshopperClient.solve` and the scheduler, and is part of the solve cache key (`withModelUnits`). A response reports the units that were sent, because Rhino.Compute answers `Millimeters` whatever it solved in.

  `@selvajs/solve`: `SolveEngine.solve` takes `modelUnits`.

- 5394346: Accept `tailwind-variants` 4 next to 3.3 in `@selvajs/ui`, and update Selva to `tailwind-variants` 4 and `nodemailer` 11.

  `nodemailer` 11 refuses malformed addresses it used to repair. If mail stops sending with `EENVELOPE`, check that `SMTP_FROM` is a plain address or `Name <address>`.

### Patch Changes

- 4303059: Call the required Rhino.Compute fork "the Selva compute fork" in docs, type comments and the Compute admin page.
- b83e0eb: A crashed server exits again, so pm2 restarts it. Selva's own `uncaughtException` listener had turned off Node's exit, and the process kept serving requests in an unknown state. The error is logged first and has up to 2 seconds to reach Sentry. An unhandled promise rejection is still only logged and reported.

  `@selvajs/platform`: `IErrorReporter` gains an optional `flush(timeoutMs)`. `@selvajs/server`: `SentryErrorReporter` implements it.

- bbd07af: Generate the Entra CLI bundle during packaging so migration and recovery commands ship with the bundle built from the release source.
- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.
- 909a9f6: Single-org instances now have one Projects page: instance admins see and create platform projects there instead of on a separate page. With several orgs, Admin → Platform projects still lists them across all orgs, and Team → Projects no longer repeats them. The delete button only appears on projects you may delete, and project links open the right project when two orgs use the same slug.
- 121b77b: Tell operators to run `npx supabase db push --linked`. From Supabase CLI 3 a bare `db push` migrates the local stack and leaves the hosted project untouched. `--linked` targets the hosted project on versions 2 and 3.

## 4.23.0-beta.6

No changes in this release.

## 4.23.0-beta.5

### Patch Changes

- 909a9f6: Single-org instances now have one Projects page: instance admins see and create platform projects there instead of on a separate page. With several orgs, Admin → Platform projects still lists them across all orgs, and Team → Projects no longer repeats them. The delete button only appears on projects you may delete, and project links open the right project when two orgs use the same slug.

## 4.23.0-beta.4

### Minor Changes

- 4fffdb4: A definition page says when results are missing because the Compute server lacks a plugin, and names the plugin. Before, the page could stay blank with only a warning count in the footer. The notice goes away once the plugin is installed and the definition solves again.

  `@selvajs/ui`: `ComputeApp` takes `missingPlugins`, the names in a version's `inventorySummary.missingPlugins`.

## 4.23.0-beta.3

### Patch Changes

- 4303059: Call the required Rhino.Compute fork "the Selva compute fork" in docs, type comments and the Compute admin page.

## 4.23.0-beta.2

### Minor Changes

- 5394346: Accept `tailwind-variants` 4 next to 3.3 in `@selvajs/ui`, and update Selva to `tailwind-variants` 4 and `nodemailer` 11.

  `nodemailer` 11 refuses malformed addresses it used to repair. If mail stops sending with `EENVELOPE`, check that `SMTP_FROM` is a plain address or `Name <address>`.

### Patch Changes

- b83e0eb: A crashed server exits again, so pm2 restarts it. Selva's own `uncaughtException` listener had turned off Node's exit, and the process kept serving requests in an unknown state. The error is logged first and has up to 2 seconds to reach Sentry. An unhandled promise rejection is still only logged and reported.

  `@selvajs/platform`: `IErrorReporter` gains an optional `flush(timeoutMs)`. `@selvajs/server`: `SentryErrorReporter` implements it.

- bbd07af: Generate the Entra CLI bundle during packaging so migration and recovery commands ship with the bundle built from the release source.
- 121b77b: Tell operators to run `npx supabase db push --linked`. From Supabase CLI 3 a bare `db push` migrates the local stack and leaves the hosted project untouched. `--linked` targets the hosted project on versions 2 and 3.

## 4.23.0-beta.1

### Patch Changes

- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.

## 4.23.0-beta.0

### Minor Changes

- 1aa144a: The schema says which inputs take a list or a tree. The plugin saved `inputStructure: "item"` for every input; from schema 2.24.0 it follows the param, and `atMost` is saved for every input. Comparing with a version saved before that reports no structure change, since the older schema never knew. Update Selva before the Selva plugin on the Compute server: an older Selva refuses a schema from the newer plugin.

  The MCP form text names inputs that take a list, with their limit, or a data tree. In the solve view, checklists and lists holding one value keep their control. A number or text list holding several values no longer gets one, since solving from the view sent it as one broken value.

- 1aa144a: A solve no longer sees a value from an earlier solve. Rhino.Compute keeps a definition open between requests and changes only the inputs a request names, so an input left empty kept whatever the previous caller, possibly another user, had sent. Selva now names every input of the stored schema in every solve, and sends an empty tree for one that has neither a value nor a default. This works with the Compute servers already deployed.

  An empty input falls back to the value saved in the file. One case loses it: a Get Geometry, Get Point, Get Line or Get Plane whose default is computed by a component wired into it. Selva cannot read such a default, so the input now solves empty when nobody fills it.

  `@selvajs/compute`: `TreeBuilder.fromValues` and `TreeBuilder.fromInputParams` return a tree for every entry, empty when it has no value, instead of dropping the entry. A caller that wants an input left as it is must leave the entry out.

  `@selvajs/server`: `applySavedValues` and `savedValuesFromRecord` are exported from `/definitions`.

- 1aa144a: A definition can name the units Selva solves it in. The author picks them under **Solve in** in the builder's app settings, and the 3D view, measuring and drawn inputs follow. Without a choice it solves in millimeters, as before. A definition drawn in meters keeps solving in millimeters until its author picks meters, saves and uploads a new version. Comparing versions lists a change of units.

  `@selvajs/schemas`: the schema gains an optional `modelUnits`.

  `@selvajs/compute`: `modelunits` can be set per solve, on `GrasshopperClient.solve` and the scheduler, and is part of the solve cache key (`withModelUnits`). A response reports the units that were sent, because Rhino.Compute answers `Millimeters` whatever it solved in.

  `@selvajs/solve`: `SolveEngine.solve` takes `modelUnits`.

## 4.22.0

### Minor Changes

- 7ca825b: Checking on a compute server no longer starts its children, which bill until they idle out. The liveness probe (`probeServer`, `isServerOnline`, `GrasshopperClient.create`) asked rhino.compute for `GET /`, which starts the child pool and resets the idle clock that shuts children down; it now asks `/idlespan`, which the proxy answers itself, and falls back to `/` only on a server without it. `getServerStats` reads `/version` only while children run. Opening a definition page or `/admin/system` no longer wakes a sleeping server either.

  `/admin/compute` watches each server while the page is visible, reading only what the proxy answers itself: whether children run (and bill), how long the server has been idle, and a warning when children are still up after an hour without a request. Check reads versions and plugins only while children run, once per deployment, and the page shows the last ones read while the server sleeps. A sleeping server gets a **Start children** button, and Shutdown children no longer starts them again straight away.

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.
- fb20d15: Manage team groups from dedicated pages. Add or remove members in manually managed groups, rename or delete groups, and manage project access and roles for each group.

  Search fields show a single clear button in browsers that also provide a built-in one.

### Patch Changes

- 1de7514: Shorter, accurate UI text. Descriptions that repeated a title or button are gone, and text that promised features Selva doesn't have is corrected, such as an org switcher, a solve and edit activity feed, and a retention window before deletion.

  An error for a URL file that is too large no longer suggests uploading it instead: uploads have the same size limit.

- a4c7ff6: Chart outputs render in the web app again. The Content-Security-Policy did not allow `cdn.plot.ly`, so the browser blocked Plotly and every chart failed, showing "Cannot read properties of undefined (reading 'react')" from the second render on. The policy now allows that host, and Plotly stays pinned by its integrity hash.

  A script that fails to load no longer counts as loaded on the next try, and a chart whose Plotly is missing after loading reports that it could not render instead of a JavaScript error.

- 101ac44: Entra: `ENTRA_DEV_AUTHORITY` points sign-in at a fake tenant on this machine, for local testing. Only loopback and `host.docker.internal` origins are accepted.
- 48087f3: The `selva_solve` 3D view now shows its form and geometry in Claude even when the client's declared capabilities leave out MCP Apps. Before, the server dropped the view's data for such clients, and Claude still drew the view, which then showed only the result text.
- bbd54e4: A panel now opens on its first visible tab even when that tab only becomes visible after the first render. Before, a tab hidden by a visibility rule at load was skipped for good: the next tab stayed active once the first one appeared.

  A tab picked from the collapsed panel strip no longer overrides a tab the user picks afterwards.

- 00d3d53: MCP clients can sign in again, and remote definitions load again. Both fetches passed undici 8's SSRF-guarded dispatcher to Node's built-in `fetch`, which is undici 7 on Node 24 and failed every request with "invalid onRequestStart method". They now use undici's own `fetch` through the new `fetchPinned` from `@selvajs/server/compute`.
- 5329552: `selva update --channel beta|stable` switches the release channel from a shell, writing the same file the admin page's switch does, then updates.

  The admin page says when the channel's release is older than the installed one, instead of offering it as an available update.

## 4.22.0-beta.9

### Minor Changes

- 7ca825b: Checking on a compute server no longer starts its children, which bill until they idle out. The liveness probe (`probeServer`, `isServerOnline`, `GrasshopperClient.create`) asked rhino.compute for `GET /`, which starts the child pool and resets the idle clock that shuts children down; it now asks `/idlespan`, which the proxy answers itself, and falls back to `/` only on a server without it. `getServerStats` reads `/version` only while children run. Opening a definition page or `/admin/system` no longer wakes a sleeping server either.

  `/admin/compute` watches each server while the page is visible, reading only what the proxy answers itself: whether children run (and bill), how long the server has been idle, and a warning when children are still up after an hour without a request. Check reads versions and plugins only while children run, once per deployment, and the page shows the last ones read while the server sleeps. A sleeping server gets a **Start children** button, and Shutdown children no longer starts them again straight away.

## 4.22.0-beta.8

### Patch Changes

- 00d3d53: MCP clients can sign in again, and remote definitions load again. Both fetches passed undici 8's SSRF-guarded dispatcher to Node's built-in `fetch`, which is undici 7 on Node 24 and failed every request with "invalid onRequestStart method". They now use undici's own `fetch` through the new `fetchPinned` from `@selvajs/server/compute`.

## 4.22.0-beta.7

### Patch Changes

- 48087f3: The `selva_solve` 3D view now shows its form and geometry in Claude even when the client's declared capabilities leave out MCP Apps. Before, the server dropped the view's data for such clients, and Claude still drew the view, which then showed only the result text.

## 4.22.0-beta.6

### Patch Changes

- bbd54e4: A panel now opens on its first visible tab even when that tab only becomes visible after the first render. Before, a tab hidden by a visibility rule at load was skipped for good: the next tab stayed active once the first one appeared.

  A tab picked from the collapsed panel strip no longer overrides a tab the user picks afterwards.

## 4.22.0-beta.5

### Patch Changes

- a4c7ff6: Chart outputs render in the web app again. The Content-Security-Policy did not allow `cdn.plot.ly`, so the browser blocked Plotly and every chart failed, showing "Cannot read properties of undefined (reading 'react')" from the second render on. The policy now allows that host, and Plotly stays pinned by its integrity hash.

  A script that fails to load no longer counts as loaded on the next try, and a chart whose Plotly is missing after loading reports that it could not render instead of a JavaScript error.

## 4.22.0-beta.4

### Patch Changes

- fc4b912: `selva update --channel beta|stable` switches the release channel from a shell, writing the same file the admin page's switch does, then updates.

  The admin page says when the channel's release is older than the installed one, instead of offering it as an available update.

## 4.22.0-beta.3

### Patch Changes

- 1de7514: Shorter, accurate UI text. Descriptions that repeated a title or button are gone, and text that promised features Selva doesn't have is corrected, such as an org switcher, a solve and edit activity feed, and a retention window before deletion.

  An error for a URL file that is too large no longer suggests uploading it instead: uploads have the same size limit.

- 5329552: The admin page's update works on an install that runs under its own `PM2_HOME`. It used to drop the variable, reach the default pm2 daemon, find another install's app there and cancel with `PM2_NAME_TAKEN`. That refusal now names the daemon it asked, and no longer tells an install with its own daemon to rename its app. Recovery commands the update prints carry `PM2_HOME`.

  The admin page's update installs from the registry and through the proxy set in `.env` (`NPM_CONFIG_REGISTRY`, `HTTPS_PROXY`, `NODE_EXTRA_CA_CERTS`). It used to check a mirror and install from the public registry.

  `selva update` installs `@selvajs/cli` and `@selvajs/selva` at the release channel's tag, as the admin page does. It used to run `npm update`, which moved a beta install to the latest stable release instead of the next beta. Before it stops the app it now refuses a release that cannot read the stored data, asks before a downgrade, waits for npm to serve a fresh release, and does nothing when already up to date. It uses the registry and proxy from `.env`.

  An update to a release that pins an older pm2 keeps the newer one, instead of leaving the daemon newer than the CLI.

  Without a stored release channel, a beta install stays on beta, in the admin page and in `selva update`. The admin page used to offer it the older stable release.

  `selva doctor --fix` installs a separate boot unit for a pm2 daemon under its own `PM2_HOME`, instead of overwriting the default daemon's.

## 4.22.0-beta.2

### Minor Changes

- fb20d15: Manage team groups from dedicated pages. Add or remove members in manually managed groups, rename or delete groups, and manage project access and roles for each group.

  Search fields show a single clear button in browsers that also provide a built-in one.

## 4.22.0-beta.1

### Patch Changes

- 101ac44: Entra: `ENTRA_DEV_AUTHORITY` points sign-in at a fake tenant on this machine, for local testing. Only loopback and `host.docker.internal` origins are accepted.

## 4.22.0-beta.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

## 4.21.3

### Patch Changes

- 7dafb8b: A curve fades out once it is under about 10 px across on screen and is gone at 4 px, instead of folding into a dark speck. Engraved part labels seen from across a model no longer cover it in black dots. Close up they draw as before.

## 4.21.2

### Patch Changes

- 9251a1f: Curves under a surface no longer show through it from a distance, such as engraving on a part covered by another sheet. Curves now draw 1 px wide by default, as in Rhino, unless the item sets its own width. Surfaces are also pushed back in depth only while edge lines are shown.

## 4.21.1

### Patch Changes

- f8d9480: Metal no longer renders black after the layout swaps viewers (e.g. resizing the Rhino panel across the narrow breakpoint): a mesh still pointing at the previous viewer's disposed studio probe now gets the current one.

## 4.21.0

### Minor Changes

- ac7c225: Long solves no longer depend on proxy timeouts. The solve routes take `Prefer: respond-async`: they answer `202` with a solve id at once, and `GET /api/v1/solves/{id}?wait=25` long-polls for the result (`DELETE` cancels it). A solve nobody polls for 60 s is cancelled. The web app solves this way. `createComputeFetchSolveFn` takes `respondAsync`, and `@selvajs/solve/server` exports `AsyncSolveStore` and `wantsAsync`. Selva now waits 60 s past the Compute server's timeout instead of 5 s, so Compute ends a solve, not Selva.
- 41a4c29: A solve can now come back as a binary frame that carries each display mesh as raw bytes, not base64 inside JSON. The server no longer gzips megabytes of base64, and the browser no longer holds the whole body as text and decodes it on the main thread. Only a client that sends `Accept: application/vnd.selva.solve+binary` gets it; everything else keeps getting JSON. `createComputeFetchSolveFn` asks for it whenever `meshes` is set. `SolveEngine.solve` takes `accept`, and `@selvajs/solve/server` exports `responseVariant`. Mesh normals are now normalized `Int16Array`s, half the memory on the CPU and the GPU. The solve debug log now reports bytes on the wire, parse and mesh time, and triangle, vertex and geometry-memory totals. A signed-in caller now also gets the VektorNode fork's `X-Compute-Profile` (the slowest Grasshopper components), and the debug log prints it; a share-link caller does not, since component names describe the definition. `ServerTiming` gains `wait`, the fork proxy's wait for a free child, and the log shows it inside `queue+link`. `@selvajs/solve/server` exports `computeProfileHeader` and `COMPUTE_PROFILE_HEADER`.
- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

- 28e2b9a: The updater refuses a release that cannot read the deployment's data, before it stops the app. Each release declares a data format (`selva.dataFormat` in `package.json`; 4.21.0 is format 2, releases without the field are format 1), and a target on a lower format than the installed one is refused with exit code 10. The System page shows the block instead of the Update button. Before, switching from a 4.21.0 beta back to 4.20.0 left stored Compute API keys unreadable. [Going back to an older release](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/admin.md#going-back-to-an-older-release) has the manual steps.

  A boot whose database schema handshake fails no longer re-seals Compute API keys. The updater rolls that boot back to the previous version, which could not read keys already re-sealed.

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

- 37f3062: Definition versions show what is inside the file, not only its form. Checking or uploading a version lists the plugins it was saved with and which the Compute server lacks or runs at another version, obsolete components, and scripts or panels that look like they hold a secret. A plugin the server lacks blocks the upload, because its components would be dropped and solves would succeed with outputs missing; the uploader can override it, and the version list then shows "needs <plugin>" until the version is read again with the plugin installed. Comparing two versions shows, to editors only, plugins added or updated, components added and removed by type, scripts edited with lines added and removed and their code diff on request, values set on the canvas that changed, and rewiring. Script code is never stored: the inventory keeps per-line fingerprints and the diff reads both stored files through Compute.

  - `@selvajs/schemas`: `DocumentInventory` and its parts in `wire-schema.json`; `inventoryWarnings`, `inventoryWarningText`, `summarizeInventory`, `diffInventories`, `inventoryDiffToMarkdown`, `countLineChanges` and `diffLines`.
  - `@selvajs/compute`: `readSchemaResults` passes `inventory` through.
  - `@selvajs/platform`: `DefinitionVersion.inventory` and `inventorySummary`, and `IDefinitionStore.setVersionInventory`. Lists carry the summary, never the inventory.
  - `@selvajs/supabase-provider`: migration `20261116120000_selva_definition_version_inventory` adds `definition_versions.inventory` and `inventory_summary`.
  - `@selvajs/server`: `extractSchemaForUpload` returns `{ schema, inventory }`; `fetchExtraction`, `fetchScriptSources`; handlers `refreshVersionInventory` and `getVersionScriptDiff`. Check, upload and changes responses carry `inventory`.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/{versionId}/inventory`, `GET /api/v1/definitions/{guid}/versions/{versionId}/scripts/{scriptId}`, and `acceptMissingPlugins` on definition and version uploads.

  Needs the VektorNode Compute fork with FORK_CHANGES §26 and a Selva plugin that has `InventoryExtractor`. Older servers keep working without the inventory.

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

- 3bbc0fe: The MCP server can do what an agent setting up a definition needs, without falling back to the REST API:

  - `selva_check_definition` lists the plugins a definition was saved with beside the versions its Compute server loaded, and names what will break: a missing plugin, a component the installed release lacks, obsolete components. `selva_recheck_definition` reads it again after an install. A solve that reports errors points at it.
  - `selva_update_definition` edits the name, description, category and tags, and moves a definition to another project, by id or name.
  - `selva_capture_preview` solves and renders the result in Selva's viewer, headless on the server, and returns the picture. `selva_set_cover_image` makes a preview (or a given image) the cover and shows the stored result; `selva_get_cover_image` shows the current one. Rendering needs a Chromium: `npx playwright install --with-deps chromium`, or `MCP_PREVIEW_BROWSER`.
  - `selva_list_project_members` and `selva_create_project`.
  - `selva_solve` returns a download link per output file instead of only its name, and clients that show MCP Apps draw the geometry in a 3D view.
  - Listing and describing a definition say whether it can be solved (it has a live version) apart from whether the library lists it, instead of a `draft` status that read as "can't run".

  `GET /api/v1/definitions/{guid}/image` returns the cover to an API key; `coverImage` is a browser URL that needs a session. A version's inventory records components the Compute server could not load, and its report gains `plugins` and `extractedWith`.

- 1bff6e0: Previews cost less compute and show more:

  - `selva_capture_preview` takes `views` (up to four) and returns a picture and preview id per view, all from one solve. It replaces `view`.
  - `selva_solve` returns a solve id, held for an hour. `selva_capture_preview` with `solve` draws that result without solving again.
  - `selva_capture_preview` takes a `look`, e.g. `night` to see a model's lamps, instead of always the definition's own.
  - `captureSolve` takes `views` and resolves `pngs`, a PNG per view; `view` and `png` still work for one.

- 31874ec: The MCP solve view lights and reads like Selva's own viewer, and `selva_solve` reads the outputs it used to report as a type count:

  - The 3D view opens in the definition's look and background (`SolveViewData.look`, `background`). After each solve it fits the sun's shadows to the new geometry and lights glowing parts, so `night` shows a model's lamps. A look picker in the header switches look, and "Hide inputs" leaves only the model.
  - `mountSolveViewer` takes `{ look, background }`; `SolveViewer` gains `setLook` and `redraw`; `toLook` and `LOOKS` are exported from `@selvajs/mcp/view`.
  - A Dynamic Value List output is listed as the options it computed, under the label of the input they fill, and an Options Table as its valid combinations. The view's form offers those options instead of the author's defaults.
  - A Plotly chart output is listed as its title and each trace's labels and values.
  - `selva_capture_preview` no longer fails in a production build with `read_asset_missing` for the viewer's environment map.
  - `selva_describe_definition` says a dynamic list's options come from the solve, and gives its defaults.

- 3bbc0fe: More MCP tools, and what they needed underneath:

  - `selva_check_upload`, `selva_upload_version` and `selva_create_definition` take a `.gh` or `.ghx` as base64. `selva_solve`, `selva_describe_definition` and `selva_capture_preview` take `version: 'draft'` or a version id, to try an upload before publishing it.
  - `selva_list_versions` and `selva_compare_versions` show the history and what each version changed, in the form and inside the file. Rolling back is `selva_publish_definition` with an older id.
  - `selva_describe_definition` lays the form out by group, with each group's description, number units, the conditions that show or hide an input, and output descriptions.
  - The 3D view in MCP Apps clients draws the definition's inputs beside the geometry, to change and solve again.
  - `selva_capture_preview` renders with the look and background the definition opens in, lit by the app's HDR.
  - File links, geometry and previews are kept in the storage provider, so they survive a restart and work across instances.
  - An upload whose file uses a component the Compute server's plugin release lacks is refused like one with a missing plugin, unless `acceptMissingPlugins`; the version summary lists such components as `unloadedComponents`.
  - `GET /api/v1/projects/{id}/members` returns each member's `displayName`. Uploads are marked `x-long-running`, so MCP clients give them the solve timeout.

- d7ae508: **Finding people and seeing their access is now in one place.**

  - **People replaces Admin → Users.** Each row shows the person's role, instance permissions, projects and last sign-in. Search matches name, email, ID, organization and project, and you can filter by organization, instance permission and status.
  - **Every person has their own page** with a link you can share. It shows their organizations, projects and platform project grants.
  - **Manage access from that page.** Change instance permissions, and their role, permissions or membership in your current organization. Add them to projects, remove them, or change what they can do in each. Instance admins can do this for any project listed; others only for projects they own.
  - **Invites moved to People.** Team → Members now redirects there for anyone who can manage instance users. Organization admins without that permission keep Team → Members.
  - **Private projects stay private.** If you aren't a member of one, People counts it but doesn't show its name or let you change it.
  - **One Settings area on single-organization instances** (`tenancy: 'single'`). Admin and Team merge into one menu, and organization filters and labels are hidden. Multi-organization instances keep both areas.

  For integrators: `GET /api/admin/users/{id}/access` returns a person's access, and `@selvajs/server/organizations` adds `getUserAccess`, `listMembershipsByUser` and `listProjectsByUser`.

- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

- 692d4dc: Retention for audit events and solve metrics. `SELVA_AUDIT_RETENTION_DAYS` and `SELVA_SOLVE_METRICS_RETENTION_DAYS` (default 0: kept forever) set how long rows are kept; a janitor purges older ones at start and then daily. `IDataProvider.purgeExpired` is new and optional (`SupabaseDataProvider` implements it); `startRetentionJanitor` and `resolveRetentionPolicy` are exported from `@selvajs/server/ops`.
- 62435f1: The `/setup` password form now needs the setup link. `npx selva setup-url` prints it on the server, and the scaffold prints it at the end; the link carries a token derived from `SELVA_HMAC_KEY` and stops working once an admin exists. Before, the form accepted any visitor on an unpinned instance, and on a pinned one it accepted whoever typed `BOOTSTRAP_INSTANCE_ADMIN_EMAIL`, which the page itself served. **Scripted first-run setups must post the token** (`token` form field). The page no longer serves the pinned email outside proxy-only auth, and two setups posted together now mint one admin. `@selvajs/platform/config` gains `setupToken`, `isSetupToken` and `setupUrl`.

  **OAuth, email-link and proxy sign-ins need the setup link too when `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` is unset.** Before, the first of them to arrive became instance admin on a single-tenant instance. Now an unpinned instance goes only to a sign-in from a browser that opened the setup link, which `/setup` remembers in a cookie for an hour, so an email link has to be opened in that browser. The same holds multi-tenant, where an unpinned instance could not be claimed at all before. A pinned email works as before. **Unpinned OAuth or proxy installs must open `npx selva setup-url` before the first sign-in.**

- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

- 62435f1: **Supabase: signed-in sessions can no longer write to `selva` tables.** The anon key is publishable, so a user could call PostgREST with their own session JWT, and the RLS write policies allowed more than the app does: a version row naming another tenant's `.gh` (which Selva then solved or deleted with the service role), a project moved into another org or made public, a user added to an org without an invite, a removed project creator re-seated as owner, org compute servers written past the feature flag and the URL guard, and self-minted API tokens. Migration `20261113120000` revokes INSERT, UPDATE and DELETE from `anon` and `authenticated`, drops the write policies, and revokes EXECUTE on the functions that write. The stores now write with the service role after the app's checks; reads still run as the caller under RLS.

  Fixed along the way, because they came from the same split: deleting a project left its definitions live with working share links; revoking an invite an admin could not have issued answered 204 and did nothing; org branding changed the stored image before a refused update; a project slug clash was never retried with a suffix; a deleted org's slug could not be reused.

  Migration `20261113130000` takes tenant content away from `instance_admin` at the database: a staff session could read every tenant's private projects, definitions and schemas through PostgREST with no audit event, although the access rules give staff no bypass on content. Management data (orgs, rosters, invites, the share-link roster) stays readable, and the management guards now load a project as system for an instance admin.

  New in the schema: a version's `file_key` must be `definitions/{guid}/versions/v{n}.{ext}` (existing rows are not checked), a project cannot change org, and new tables start with no grants.

  **Upgrade order: update the app, then `npx supabase db push`.** The new app runs on the old schema and shows the migrations as pending in `/admin/system` until they are pushed. An older app on the new schema has every write refused, so `selva.dataFormat` goes to 3 and the updater will not install an earlier release afterwards. Host apps that write `selva` tables through the stores need no change; one that wrote them with a user-scoped client must use the stores or the service role.

- 1bc53ef: Definition versions show what they change. Uploading a new version checks the file through Compute before anything is saved and lists its changes against the version it follows: inputs and outputs added, removed or changed, sorted into breaking, notable and cosmetic. Breaking changes (a removed input, a changed type, a removed option or a narrower range) need a confirmation before the upload. Release notes take Markdown up to 10,000 characters, with a preview and a one-click insert of the detected changes, and every version in the list opens to its notes and its changes against the version before, or any other version.

  - `@selvajs/schemas`: `diffSchemas(before, after)` and `schemaDiffToMarkdown(diff)`. Inputs and outputs match by parameter id, so a rename is a change and a recreated parameter is a removal plus an addition.
  - `@selvajs/platform`: `MAX_CHANGE_NOTE_LENGTH`.
  - `@selvajs/server`: `checkVersion` and `getVersionChanges` handlers. `uploadVersion` returns `base` and `changes` beside `version`, refuses a note over the limit instead of cutting it at 1,000 characters, and stores notes with LF line endings.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/check` and `GET /api/v1/definitions/{guid}/versions/{versionId}/changes?against=`.

### Patch Changes

- d424587: `/api/admin/compute` answers with the status its checks raise instead of a 500: 409 when a save would move a server to a new URL without its key re-entered, or would overwrite a key that can't be decrypted; 400 for an invalid server; 403 without `manage_compute`. `/api/admin/compute/actions` and `/api/admin/compute/status` answer 403 instead of 500 without `manage_compute` too. `@selvajs/server/compute` gains `mergeApiKeys`, the whole apiKey merge for one scope's write, which the admin route and `/api/v1/orgs/{orgId}/compute` now share.
- d424587: Creating a user at `/admin/users` with platform permissions now stores them on the local and header-auth providers. The grant needed a data-layer row that only the user's first sign-in created, so it was silently dropped while the request still answered 201. If the permission store refuses the grant, the request now fails with 500 and says so; the user is still created and added to the org, so the permissions can be granted again from the user list.

  `GET`, `PATCH` and `DELETE /api/admin/projects/{id}` answer 404 while `ENABLE_PLATFORM_PROJECTS` is off, like the other platform-project routes. Turning the flag off now hides these projects from instance admins too.

- 81a6dd2: API error bodies under `/api/*` carry `requestId`, the same value as the `x-request-id` header, so a client that logs only the body can quote it to an operator. `/api/v1` responses default to `Cache-Control: private, no-store`. The team invite form no longer tells header-auth invitees they will set credentials, and `.env.example` no longer says to copy itself into `.env`.
- 853051a: A signed-in user's solves of a stored definition carry `X-Session-Id`, so a compute server running the VektorNode fork's session affinity sends them back to the child holding that user's warm document. The id is an HMAC of the user and definition under `SELVA_HMAC_KEY`; share-link and remote-URL solves send none, and other servers ignore it. From a browser, the server must allow `X-Session-Id` in CORS. `ComputeConfig`, `SolveOptions` and `SchedulerSolveOptions` gain `sessionId`, which throws `INVALID_CONFIG` unless it is 1 to 128 characters from `!` to `~`, before the solve queues or loads its definition; `SolveEngineSolveArgs` gains `sessionId`. None of the caches key on it. `ServerTiming` gains `affinity`, the fork's routing outcome (`hit`, `claimed`, `spilled`, `none`), which Selva forwards as `rhino_affinity` and prints in its compute debug log.

  `SolveOptions` and `SchedulerSolveOptions` gain per-solve `headers`, which replace a client config header of any casing. Selva sends `X-Selva-Definition` with each solve, so a warm client no longer stamps every solve with the first definition it served. `SolveEngine.getClient` and `ClientCache.getClient` drop their `definitionGuid` option, and `getIO` requests no longer carry the header.

- d424587: A definition cover the caller can't view answers 404, not 403, so the file route no longer confirms that another tenant's definition exists.

  Header-auth: a sign-in now claims its allowlist row for its UPN (`claimedByUpn` in `header-allowlist.json`), and the email-header fallback admits only that UPN. Before, the fallback matched any row whose UPN was the forwarded address, so a proxy that didn't strip the email header let an unlisted user sign in as anyone, admins included. A UPN equal to the row's own `upn` always gets in and takes the claim over, so a UPN cleanup onto allowlisted addresses needs no edit. Rows from earlier versions are claimed on their next sign-in. If a user's UPN changes to anything else, set `upn` on their row to the new one. A duplicated email header is now ignored and logged, like a duplicated UPN. If the allowlist file is not writable, sign-in still works and a warning is logged; rows then stay unclaimed.

- 345c59c: chore(deps): bump the npm group across 1 directory with 41 updates
- bb77068: Controls in a form row line up again when one label wraps onto more lines than the labels beside it.
- 049fa4c: The admin, setup, login and OAuth pages refuse framing for a percent-encoded path too. The check matched the raw URL while SvelteKit routes on the decoded one, so `/%61dmin/...` rendered the admin pages without `X-Frame-Options`.
- 02f41e4: An invite whose permissions or membership could not be applied after it was claimed is handed back, so the invitee can open the link again instead of needing a new invite. `IInviteStore` gains an optional `reopen`, implemented by the local and Supabase stores; the conformance suite tests it under the `reopen` option.
- 62435f1: An invite stops working once its sender could no longer send it. Acceptance used to check only that the sender was enabled and still in the org, so an owner or instance admin could park that authority in an invite to a second address, be demoted, and take it back within the invite's 7 days. `inviterStillVouches` now re-runs the mint gates: `manage_org_members`, the owner boundary for owner and admin invites, and `instance_admin` for platform permissions. A resent invite now names the resender as its sender, so resending after the original sender left produces a link that works. The self-update launcher writes its runner with `mktemp` instead of the fixed `/tmp/selva-update-runner.sh`, which another local account could plant and have run as the app user.
- b38182e: Accepting an invite claims it before granting anything, so an invite revoked while the account is being created no longer grants its permissions or membership. The OpenAPI document now describes the request bodies of PATCH `/definitions/{guid}`, POST `/publish` and POST `/share-links`; `@selvajs/server/api` exports them as `UpdateDefinitionBodySchema`, `PublishVersionBodySchema` and `CreateShareLinkBodySchema`.
- d424587: `GET /api/v1/orgs/{orgId}/invites` refuses an API key with 403, as creating and resending invites already did: the list holds invitee email addresses. Revoking an invite and changing org branding still work with a key, since neither grants access.
- 4cfafc9: A solve behind Caddy no longer fails at random with "The connection dropped while waiting for the result". `/api/v1/compute` sent its keep-alive 200 before reading the request, and Caddy stops forwarding a request body once the response starts, so a request still in flight arrived cut off. The request is now read first. A host calling `respondWithKeepalive` must do the same.
- 1781cb5: `selva_capture_preview` falls back to an installed Chrome, Edge or distro Chromium when Playwright's own Chromium is missing.
- 81a6dd2: `IOrgStore.countOrgMembers` and `IProjectStore.countProjectMembers` return live member counts for many ids in one call. Custom store implementations must add both. Member counts on `/team`, `/team/projects`, `/team/reclaim` and `/admin/organizations` no longer stop at the roster page limit, and the admin organizations page no longer lists every org's roster to count it.
- 692d4dc: `revokeUnredeemedConsentToken` reads the consent key as system. It runs after the code's lifetime, when the consenting session's JWT may have expired, so on Supabase the RLS read failed and the abandoned key stayed live. A failed revoke is now logged instead of swallowed.
- cf8715c: `createOAuthServer` takes `registeredClientScopes`, all a DCR or CIMD client can be granted, drawn from `REGISTERABLE_SCOPES` (`read`, `solve`, `write`) and defaulting to `['read', 'solve']`. It throws on a scope outside that list or a list without `read`. `OAUTH_SCOPES` gains `write`, mapped to `write:all`. `write:all` covers `upload` and `create_projects` at `/api/v1` and can delete projects and definitions, so enabling `write` hands a look-alike client both.

  The server exposes `registeredScopes` for the MCP 401 challenge, and its discovery documents advertise only scopes some client can be granted. `consentChoices` offers `write` with and without `solve` (`write_and_solve`), and `consentOffer` looks up the acting org once for all levels.

  Selva serves the discovery documents from its OAuth server, answering 503 when OAuth isn't configured. The consent page never preselects a level that can delete.

- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.
- 5c0adaf: A definition page no longer waits on Rhino.Compute when its version has a stored schema. The loader serves the stored schema at once and reads the file's saved input values (`/io`) behind it, so a large definition no longer holds the page past a reverse proxy's timeout (504). Concurrent loads share one read, and a failed read waits a minute before the next.

  A version with no renderable stored schema waits at most `renderWaitMs` (default 20 s), then fails as `connect` (503) while the read finishes for the retry.

  Uploads store the file's saved values as input defaults (`extractSchemaForUpload` in `@selvajs/server/definitions`). A version uploaded before this release shows the defaults from its last schema sync on its first render, until the background read lands.

- 692d4dc: `SolveFailureKind` gains `request_too_large`, for a solve whose request body the compute server refused. The Selva app records it instead of dropping the metric.
- 43a9046: `COMPUTE_CACHE_ERRORED_SOLVES` is listed as retired: boot and `selva config show` name it instead of calling it an unknown key, and `selva migrate` removes it.
- a8fa171: A definition page waiting for Rhino.Compute to read the file's saved values now keeps checking for as long as the read runs, instead of giving up after two minutes. A large definition could finish reading just after the page gave up, which left its inputs at 0 until a reload. `createDefinitionLoader`'s result gains `defaultsReading`: true while a Compute read of the saved values is running.
- 9cb820f: A definition page that opens before Rhino.Compute has read the file's saved values now says so. It keeps checking for about two minutes, then puts the values into every input the user has not changed and solves again. `createDefinitionLoader`'s result gains `defaultsPending`.

  The Selva app built a new definition loader for every page load, so the loader forgot the saved values it had read, sent the file to Compute on each load, and never paused after a failed read. Forms then opened with stale or empty defaults whenever the stored schema lacked them. The app now keeps one loader.

- 62435f1: The in-app update no longer dies halfway under pm2 7, and the app stops when asked. Two faults, both found by running a real update on a Linux host:

  - The update runner called `pm2 stop` while still a child of the app. pm2 7 lists the app's descendants at that moment and SIGKILLs whatever outlives its kill timeout, so the runner was killed after stopping the app and before installing anything: the app stayed down on the old version until someone ran `selva update` by hand. It only showed when the registry answered within a second. The runner is now orphaned before it runs a line.
  - The app never exited on SIGINT or SIGTERM. adapter-node closes the HTTP server and waits for the event loop to empty, which timers kept from happening, so every stop, restart and update waited out pm2's 10 second kill timeout and ended in SIGKILL, losing the solve-metric sink's last batch. The app now flushes and exits once the server has closed: a stop takes about a second.

- d7502c0: A solve the Compute server stops at its own time limit now reads as a timeout that names `RHINO_COMPUTE_TIMEOUT`, not as "Compute server is unreachable".
- b38182e: An input whose `source.kind` is `server` solves with its schema default, and a solve that posts a value for it is refused with 400. No binding resolver is wired, so before this such an input took whatever a caller posted. The client no longer sends a value for these inputs. New on `@selvajs/solve/server`: `postedServerSourcedIds`; `SolveInput` gains `serverSourced`.
- 8602332: A share-link solve refused for posting a value to a server-sourced input no longer counts against the link's solve cap.
- d424587: Share links work without an account. The app's session gate let no anonymous request reach the two routes that accept a share token, so a link opened by someone signed out went to the login page, and its solves were refused. The gate now lets a request carrying a share token through to those two routes, which accept or refuse the token themselves. The login redirect no longer copies a share token into `redirectTo`.

  `createComputeFetchSolveFn` takes a `bearerToken` option, sent as `Authorization: Bearer …`. The library page passes its share token there, in a header rather than the URL, so it stays out of access logs.

- d7ae508: Fixes layout glitches:

  - The side menu no longer moves between settings pages, and the selected entry lines up with the others.
  - Content no longer jumps sideways between short and long pages.
  - Table headers no longer stick out past a table's rounded corners.

- f91c33f: With `debug` on, each solve's console line is followed by where the server's time went: the Rhino.Compute call (split into solve, Grasshopper, decode, encode and queue plus network when the server reports it), the steps before the solve, and serializing and compressing the result.
- a8fa171: `createComputeFetchSolveFn` takes `inputs` as optional and leaves it out of the request body when it is not given. A stored (`local:`) definition's server reads its own inputs, so only a remote `definitionUrl` needs them. The library page and the MCP `selva_solve` tool no longer send their whole input schema with every solve.
- 5c0adaf: A solve from the web app no longer depends on the reverse proxy's read timeout. With `keepalive: true`, `createComputeFetchSolveFn` sends `Prefer: selva-keepalive`, and `/api/v1/compute` answers 200 at once, holds the connection with a space every 15 s, then sends the real status, headers and body inside it. `@selvajs/solve/server` gains `wantsKeepalive` and `respondWithKeepalive` for other hosts. A server without support ignores the header.

  Selva's solve request cap now follows the compute servers: the largest `RHINO_COMPUTE_MAX_REQUEST_SIZE` a reached server reports, 256 MB before one is reached. `SolveEngine.largestReportedRequestBytes()` exposes it. `BODY_SIZE_LIMIT` must be at least that; `/admin/system` warns when it is lower.

- e341b01: `createComputeFetchSolveFn` sends a detached solve once more when a poll finds the server no longer knows it, as after a restart or an update. Before, the page showed "Compute error (HTTP 404)".
- c644acf: The solve status no longer blinks when a solve turns slow: the step, count and Abort appear inside the row already showing "Solving" and the elapsed time, instead of replacing it.
- e341b01: A slow solve's status stays one line in `AppLayout`'s action row: the step, count, elapsed time and Abort sit beside each other instead of growing into a two-row card over the fields. The Esc hint inside Abort hides when the row is narrow.
- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

- 62435f1: The admin update check asks the registry in `NPM_CONFIG_REGISTRY` when it is set. It always asked registry.npmjs.org, while the install went through npm and so through a configured mirror: behind a private registry the page could offer a version the install would not fetch.
- 4a5ac32: An update no longer reports success for an app it never restarted, and no longer acts on another deployment's pm2 app.

  The in-app update and `selva update` now cancel, with nothing installed, when something still answers the app's port after `pm2 stop`: a process this deployment's pm2 does not run would have kept serving on replaced files, with every page missing its scripts and styles, while the health check took its answer for the new version.

  The pm2 app name is read from the deployment's `ecosystem.config.cjs` instead of being fixed to `selva-compute`, so a second deployment under the same OS user can have its own. `selva start`, `stop`, `restart`, `update`, `migrate` and the in-app update refuse to run when pm2's app of that name belongs to another directory, and `selva doctor` reports it. See "Running two Selva deployments on one server" in the CLI guide.

- c644acf: The self-update waits, with the app still running, until npm serves the new release's files. npm lists a fresh version a few minutes before its tarball downloads, so an update started in that window stopped the app, failed the install with a 404 and rolled back. If the files are still missing after five minutes, it cancels without stopping the app.
- f91c33f: Uploading a large definition no longer lists every input as `default X → none`. An upload waited 5 seconds for Compute to read the file's saved values, and a large file takes longer. It now waits up to 45 seconds, and the check and the upload that follows share one read, so a file too slow for the check is read by the time it is uploaded.

  When the values still are not read, the changes leave defaults out and the dialog says so. `extractSchemaForUpload` and the check and upload responses gain `defaultsPending`.

- 62435f1: Deleting or disabling a user no longer leaves a gap nobody can repair. Disable now refuses an org's only owner, as delete does, and neither they nor an owner stepping down or being removed count a disabled co-owner as the one who stays. Both run their owner check inside the org's member-change queue, so an owner stepping down while their co-owner is deleted cannot leave the org without one. A disable or delete that fails gives the target their `instance_admin` grant back. Delete erases the user's data before the identity, so a retry after a failed erasure finishes the job instead of answering 404 with the data still there, then erases again for what the user's live session wrote meanwhile. `@selvajs/server/handlers` exports `serializeOwnerChanges` and `orgHasAnotherOwner`.

  Supabase: a sign-out, disable or delete on one instance now ends that user's sessions there on their next request, instead of up to 60 seconds later. Other instances still take up to `revalidateMs`.

## 4.21.0-beta.31

### Patch Changes

- 345c59c: chore(deps): bump the npm group across 1 directory with 41 updates

## 4.21.0-beta.30

### Minor Changes

- d7ae508: **Finding people and seeing their access is now in one place.**

  - **People replaces Admin → Users.** Each row shows the person's role, instance permissions, projects and last sign-in. Search matches name, email, ID, organization and project, and you can filter by organization, instance permission and status.
  - **Every person has their own page** with a link you can share. It shows their organizations, projects and platform project grants.
  - **Manage access from that page.** Change instance permissions, and their role, permissions or membership in your current organization. Add them to projects, remove them, or change what they can do in each. Instance admins can do this for any project listed; others only for projects they own.
  - **Invites moved to People.** Team → Members now redirects there for anyone who can manage instance users. Organization admins without that permission keep Team → Members.
  - **Private projects stay private.** If you aren't a member of one, People counts it but doesn't show its name or let you change it.
  - **One Settings area on single-organization instances** (`tenancy: 'single'`). Admin and Team merge into one menu, and organization filters and labels are hidden. Multi-organization instances keep both areas.

  For integrators: `GET /api/admin/users/{id}/access` returns a person's access, and `@selvajs/server/organizations` adds `getUserAccess`, `listMembershipsByUser` and `listProjectsByUser`.

### Patch Changes

- d7ae508: Fixes layout glitches:

  - The side menu no longer moves between settings pages, and the selected entry lines up with the others.
  - Content no longer jumps sideways between short and long pages.
  - Table headers no longer stick out past a table's rounded corners.

## 4.21.0-beta.29

### Patch Changes

- c644acf: The solve status no longer blinks when a solve turns slow: the step, count and Abort appear inside the row already showing "Solving" and the elapsed time, instead of replacing it.
- c644acf: The self-update waits, with the app still running, until npm serves the new release's files. npm lists a fresh version a few minutes before its tarball downloads, so an update started in that window stopped the app, failed the install with a 404 and rolled back. If the files are still missing after five minutes, it cancels without stopping the app.

## 4.21.0-beta.28

### Patch Changes

- e341b01: `createComputeFetchSolveFn` sends a detached solve once more when a poll finds the server no longer knows it, as after a restart or an update. Before, the page showed "Compute error (HTTP 404)".
- e341b01: A slow solve's status stays one line in `AppLayout`'s action row: the step, count, elapsed time and Abort sit beside each other instead of growing into a two-row card over the fields. The Esc hint inside Abort hides when the row is narrow.

## 4.21.0-beta.27

### Patch Changes

- a8fa171: A definition page waiting for Rhino.Compute to read the file's saved values now keeps checking for as long as the read runs, instead of giving up after two minutes. A large definition could finish reading just after the page gave up, which left its inputs at 0 until a reload. `createDefinitionLoader`'s result gains `defaultsReading`: true while a Compute read of the saved values is running.
- a8fa171: `createComputeFetchSolveFn` takes `inputs` as optional and leaves it out of the request body when it is not given. A stored (`local:`) definition's server reads its own inputs, so only a remote `definitionUrl` needs them. The library page and the MCP `selva_solve` tool no longer send their whole input schema with every solve.

## 4.21.0-beta.26

### Minor Changes

- 41a4c29: A solve can now come back as a binary frame that carries each display mesh as raw bytes, not base64 inside JSON. The server no longer gzips megabytes of base64, and the browser no longer holds the whole body as text and decodes it on the main thread. Only a client that sends `Accept: application/vnd.selva.solve+binary` gets it; everything else keeps getting JSON. `createComputeFetchSolveFn` asks for it whenever `meshes` is set. `SolveEngine.solve` takes `accept`, and `@selvajs/solve/server` exports `responseVariant`. Mesh normals are now normalized `Int16Array`s, half the memory on the CPU and the GPU. The solve debug log now reports bytes on the wire, parse and mesh time, and triangle, vertex and geometry-memory totals. A signed-in caller now also gets the VektorNode fork's `X-Compute-Profile` (the slowest Grasshopper components), and the debug log prints it; a share-link caller does not, since component names describe the definition. `ServerTiming` gains `wait`, the fork proxy's wait for a free child, and the log shows it inside `queue+link`. `@selvajs/solve/server` exports `computeProfileHeader` and `COMPUTE_PROFILE_HEADER`.

## 4.21.0-beta.25

### Minor Changes

- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

## 4.21.0-beta.24

### Patch Changes

- d7502c0: A solve the Compute server stops at its own time limit now reads as a timeout that names `RHINO_COMPUTE_TIMEOUT`, not as "Compute server is unreachable".

## 4.21.0-beta.23

### Minor Changes

- ac7c225: Long solves no longer depend on proxy timeouts. The solve routes take `Prefer: respond-async`: they answer `202` with a solve id at once, and `GET /api/v1/solves/{id}?wait=25` long-polls for the result (`DELETE` cancels it). A solve nobody polls for 60 s is cancelled. The web app solves this way. `createComputeFetchSolveFn` takes `respondAsync`, and `@selvajs/solve/server` exports `AsyncSolveStore` and `wantsAsync`. Selva now waits 60 s past the Compute server's timeout instead of 5 s, so Compute ends a solve, not Selva.

## 4.21.0-beta.22

### Minor Changes

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

### Patch Changes

- 1781cb5: `selva_capture_preview` falls back to an installed Chrome, Edge or distro Chromium when Playwright's own Chromium is missing.

## 4.21.0-beta.21

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

## 4.21.0-beta.20

### Minor Changes

- 1bff6e0: Previews cost less compute and show more:

  - `selva_capture_preview` takes `views` (up to four) and returns a picture and preview id per view, all from one solve. It replaces `view`.
  - `selva_solve` returns a solve id, held for an hour. `selva_capture_preview` with `solve` draws that result without solving again.
  - `selva_capture_preview` takes a `look`, e.g. `night` to see a model's lamps, instead of always the definition's own.
  - `captureSolve` takes `views` and resolves `pngs`, a PNG per view; `view` and `png` still work for one.

## 4.21.0-beta.19

### Minor Changes

- 31874ec: The MCP solve view lights and reads like Selva's own viewer, and `selva_solve` reads the outputs it used to report as a type count:

  - The 3D view opens in the definition's look and background (`SolveViewData.look`, `background`). After each solve it fits the sun's shadows to the new geometry and lights glowing parts, so `night` shows a model's lamps. A look picker in the header switches look, and "Hide inputs" leaves only the model.
  - `mountSolveViewer` takes `{ look, background }`; `SolveViewer` gains `setLook` and `redraw`; `toLook` and `LOOKS` are exported from `@selvajs/mcp/view`.
  - A Dynamic Value List output is listed as the options it computed, under the label of the input they fill, and an Options Table as its valid combinations. The view's form offers those options instead of the author's defaults.
  - A Plotly chart output is listed as its title and each trace's labels and values.
  - `selva_capture_preview` no longer fails in a production build with `read_asset_missing` for the viewer's environment map.
  - `selva_describe_definition` says a dynamic list's options come from the solve, and gives its defaults.

## 4.21.0-beta.18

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

## 4.21.0-beta.17

### Patch Changes

- bb77068: Controls in a form row line up again when one label wraps onto more lines than the labels beside it.

## 4.21.0-beta.16

### Patch Changes

- f91c33f: With `debug` on, each solve's console line is followed by where the server's time went: the Rhino.Compute call (split into solve, Grasshopper, decode, encode and queue plus network when the server reports it), the steps before the solve, and serializing and compressing the result.
- f91c33f: Uploading a large definition no longer lists every input as `default X → none`. An upload waited 5 seconds for Compute to read the file's saved values, and a large file takes longer. It now waits up to 45 seconds, and the check and the upload that follows share one read, so a file too slow for the check is read by the time it is uploaded.

  When the values still are not read, the changes leave defaults out and the dialog says so. `extractSchemaForUpload` and the check and upload responses gain `defaultsPending`.

## 4.21.0-beta.15

### Patch Changes

- 4a5ac32: An update no longer reports success for an app it never restarted, and no longer acts on another deployment's pm2 app.

  The in-app update and `selva update` now cancel, with nothing installed, when something still answers the app's port after `pm2 stop`: a process this deployment's pm2 does not run would have kept serving on replaced files, with every page missing its scripts and styles, while the health check took its answer for the new version.

  The pm2 app name is read from the deployment's `ecosystem.config.cjs` instead of being fixed to `selva-compute`, so a second deployment under the same OS user can have its own. `selva start`, `stop`, `restart`, `update`, `migrate` and the in-app update refuse to run when pm2's app of that name belongs to another directory, and `selva doctor` reports it. See "Running two Selva deployments on one server" in the CLI guide.

## 4.21.0-beta.14

### Patch Changes

- 4cfafc9: A solve behind Caddy no longer fails at random with "The connection dropped while waiting for the result". `/api/v1/compute` sent its keep-alive 200 before reading the request, and Caddy stops forwarding a request body once the response starts, so a request still in flight arrived cut off. The request is now read first. A host calling `respondWithKeepalive` must do the same.
- 9cb820f: A definition page that opens before Rhino.Compute has read the file's saved values now says so. It keeps checking for about two minutes, then puts the values into every input the user has not changed and solves again. `createDefinitionLoader`'s result gains `defaultsPending`.

  The Selva app built a new definition loader for every page load, so the loader forgot the saved values it had read, sent the file to Compute on each load, and never paused after a failed read. Forms then opened with stale or empty defaults whenever the stored schema lacked them. The app now keeps one loader.

## 4.21.0-beta.13

### Minor Changes

- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

### Patch Changes

- 81a6dd2: API error bodies under `/api/*` carry `requestId`, the same value as the `x-request-id` header, so a client that logs only the body can quote it to an operator. `/api/v1` responses default to `Cache-Control: private, no-store`. The team invite form no longer tells header-auth invitees they will set credentials, and `.env.example` no longer says to copy itself into `.env`.
- 81a6dd2: `IOrgStore.countOrgMembers` and `IProjectStore.countProjectMembers` return live member counts for many ids in one call. Custom store implementations must add both. Member counts on `/team`, `/team/projects`, `/team/reclaim` and `/admin/organizations` no longer stop at the roster page limit, and the admin organizations page no longer lists every org's roster to count it.

## 4.21.0-beta.12

### Minor Changes

- 692d4dc: Retention for audit events and solve metrics. `SELVA_AUDIT_RETENTION_DAYS` and `SELVA_SOLVE_METRICS_RETENTION_DAYS` (default 0: kept forever) set how long rows are kept; a janitor purges older ones at start and then daily. `IDataProvider.purgeExpired` is new and optional (`SupabaseDataProvider` implements it); `startRetentionJanitor` and `resolveRetentionPolicy` are exported from `@selvajs/server/ops`.

### Patch Changes

- 692d4dc: `revokeUnredeemedConsentToken` reads the consent key as system. It runs after the code's lifetime, when the consenting session's JWT may have expired, so on Supabase the RLS read failed and the abandoned key stayed live. A failed revoke is now logged instead of swallowed.
- 692d4dc: `SolveFailureKind` gains `request_too_large`, for a solve whose request body the compute server refused. The Selva app records it instead of dropping the metric.

## 4.21.0-beta.11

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

## 4.21.0-beta.10

### Minor Changes

- 62435f1: The `/setup` password form now needs the setup link. `npx selva setup-url` prints it on the server, and the scaffold prints it at the end; the link carries a token derived from `SELVA_HMAC_KEY` and stops working once an admin exists. Before, the form accepted any visitor on an unpinned instance, and on a pinned one it accepted whoever typed `BOOTSTRAP_INSTANCE_ADMIN_EMAIL`, which the page itself served. **Scripted first-run setups must post the token** (`token` form field). The page no longer serves the pinned email outside proxy-only auth, and two setups posted together now mint one admin. `@selvajs/platform/config` gains `setupToken`, `isSetupToken` and `setupUrl`.

  **OAuth, email-link and proxy sign-ins need the setup link too when `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` is unset.** Before, the first of them to arrive became instance admin on a single-tenant instance. Now an unpinned instance goes only to a sign-in from a browser that opened the setup link, which `/setup` remembers in a cookie for an hour, so an email link has to be opened in that browser. The same holds multi-tenant, where an unpinned instance could not be claimed at all before. A pinned email works as before. **Unpinned OAuth or proxy installs must open `npx selva setup-url` before the first sign-in.**

- 62435f1: **Supabase: signed-in sessions can no longer write to `selva` tables.** The anon key is publishable, so a user could call PostgREST with their own session JWT, and the RLS write policies allowed more than the app does: a version row naming another tenant's `.gh` (which Selva then solved or deleted with the service role), a project moved into another org or made public, a user added to an org without an invite, a removed project creator re-seated as owner, org compute servers written past the feature flag and the URL guard, and self-minted API tokens. Migration `20261113120000` revokes INSERT, UPDATE and DELETE from `anon` and `authenticated`, drops the write policies, and revokes EXECUTE on the functions that write. The stores now write with the service role after the app's checks; reads still run as the caller under RLS.

  Fixed along the way, because they came from the same split: deleting a project left its definitions live with working share links; revoking an invite an admin could not have issued answered 204 and did nothing; org branding changed the stored image before a refused update; a project slug clash was never retried with a suffix; a deleted org's slug could not be reused.

  Migration `20261113130000` takes tenant content away from `instance_admin` at the database: a staff session could read every tenant's private projects, definitions and schemas through PostgREST with no audit event, although the access rules give staff no bypass on content. Management data (orgs, rosters, invites, the share-link roster) stays readable, and the management guards now load a project as system for an instance admin.

  New in the schema: a version's `file_key` must be `definitions/{guid}/versions/v{n}.{ext}` (existing rows are not checked), a project cannot change org, and new tables start with no grants.

  **Upgrade order: update the app, then `npx supabase db push`.** The new app runs on the old schema and shows the migrations as pending in `/admin/system` until they are pushed. An older app on the new schema has every write refused, so `selva.dataFormat` goes to 3 and the updater will not install an earlier release afterwards. Host apps that write `selva` tables through the stores need no change; one that wrote them with a user-scoped client must use the stores or the service role.

### Patch Changes

- 62435f1: An invite stops working once its sender could no longer send it. Acceptance used to check only that the sender was enabled and still in the org, so an owner or instance admin could park that authority in an invite to a second address, be demoted, and take it back within the invite's 7 days. `inviterStillVouches` now re-runs the mint gates: `manage_org_members`, the owner boundary for owner and admin invites, and `instance_admin` for platform permissions. A resent invite now names the resender as its sender, so resending after the original sender left produces a link that works. The self-update launcher writes its runner with `mktemp` instead of the fixed `/tmp/selva-update-runner.sh`, which another local account could plant and have run as the app user.
- 62435f1: The in-app update no longer dies halfway under pm2 7, and the app stops when asked. Two faults, both found by running a real update on a Linux host:

  - The update runner called `pm2 stop` while still a child of the app. pm2 7 lists the app's descendants at that moment and SIGKILLs whatever outlives its kill timeout, so the runner was killed after stopping the app and before installing anything: the app stayed down on the old version until someone ran `selva update` by hand. It only showed when the registry answered within a second. The runner is now orphaned before it runs a line.
  - The app never exited on SIGINT or SIGTERM. adapter-node closes the HTTP server and waits for the event loop to empty, which timers kept from happening, so every stop, restart and update waited out pm2's 10 second kill timeout and ended in SIGKILL, losing the solve-metric sink's last batch. The app now flushes and exits once the server has closed: a stop takes about a second.

- 62435f1: The admin update check asks the registry in `NPM_CONFIG_REGISTRY` when it is set. It always asked registry.npmjs.org, while the install went through npm and so through a configured mirror: behind a private registry the page could offer a version the install would not fetch.
- 62435f1: Deleting or disabling a user no longer leaves a gap nobody can repair. Disable now refuses an org's only owner, as delete does, and neither they nor an owner stepping down or being removed count a disabled co-owner as the one who stays. Both run their owner check inside the org's member-change queue, so an owner stepping down while their co-owner is deleted cannot leave the org without one. A disable or delete that fails gives the target their `instance_admin` grant back. Delete erases the user's data before the identity, so a retry after a failed erasure finishes the job instead of answering 404 with the data still there, then erases again for what the user's live session wrote meanwhile. `@selvajs/server/handlers` exports `serializeOwnerChanges` and `orgHasAnotherOwner`.

  Supabase: a sign-out, disable or delete on one instance now ends that user's sessions there on their next request, instead of up to 60 seconds later. Other instances still take up to `revalidateMs`.

## 4.21.0-beta.9

### Minor Changes

- 28e2b9a: The updater refuses a release that cannot read the deployment's data, before it stops the app. Each release declares a data format (`selva.dataFormat` in `package.json`; 4.21.0 is format 2, releases without the field are format 1), and a target on a lower format than the installed one is refused with exit code 10. The System page shows the block instead of the Update button. Before, switching from a 4.21.0 beta back to 4.20.0 left stored Compute API keys unreadable. [Going back to an older release](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/admin.md#going-back-to-an-older-release) has the manual steps.

  A boot whose database schema handshake fails no longer re-seals Compute API keys. The updater rolls that boot back to the previous version, which could not read keys already re-sealed.

### Patch Changes

- 28e2b9a: A Compute API key sealed by a newer Selva than the one running is no longer reported as plaintext. Both compute-server stores return the server without a key and log what happened, `verifySecrets` reports the new reason `unknown_envelope`, and system health and `selva update` name the downgrade. `@selvajs/platform/computeServer` gains `isUnknownEnvelope`.

  `/admin/compute` can replace a key the local store cannot read. Reading keys for a save used to throw on a plaintext key, so the save that the error message asked for failed with a 500. Reads that use the key still throw on plaintext.

  The CLI help and docs say that `npx selva` outside a deployment directory resolves to an unrelated npm package.

## 4.21.0-beta.8

### Patch Changes

- 5c0adaf: A definition page no longer waits on Rhino.Compute when its version has a stored schema. The loader serves the stored schema at once and reads the file's saved input values (`/io`) behind it, so a large definition no longer holds the page past a reverse proxy's timeout (504). Concurrent loads share one read, and a failed read waits a minute before the next.

  A version with no renderable stored schema waits at most `renderWaitMs` (default 20 s), then fails as `connect` (503) while the read finishes for the retry.

  Uploads store the file's saved values as input defaults (`extractSchemaForUpload` in `@selvajs/server/definitions`). A version uploaded before this release shows the defaults from its last schema sync on its first render, until the background read lands.

- 5c0adaf: A solve from the web app no longer depends on the reverse proxy's read timeout. With `keepalive: true`, `createComputeFetchSolveFn` sends `Prefer: selva-keepalive`, and `/api/v1/compute` answers 200 at once, holds the connection with a space every 15 s, then sends the real status, headers and body inside it. `@selvajs/solve/server` gains `wantsKeepalive` and `respondWithKeepalive` for other hosts. A server without support ignores the header.

  Selva's solve request cap now follows the compute servers: the largest `RHINO_COMPUTE_MAX_REQUEST_SIZE` a reached server reports, 256 MB before one is reached. `SolveEngine.largestReportedRequestBytes()` exposes it. `BODY_SIZE_LIMIT` must be at least that; `/admin/system` warns when it is lower.

## 4.21.0-beta.7

### Patch Changes

- cf8715c: `createOAuthServer` takes `registeredClientScopes`, all a DCR or CIMD client can be granted, drawn from `REGISTERABLE_SCOPES` (`read`, `solve`, `write`) and defaulting to `['read', 'solve']`. It throws on a scope outside that list or a list without `read`. `OAUTH_SCOPES` gains `write`, mapped to `write:all`. `write:all` covers `upload` and `create_projects` at `/api/v1` and can delete projects and definitions, so enabling `write` hands a look-alike client both.

  The server exposes `registeredScopes` for the MCP 401 challenge, and its discovery documents advertise only scopes some client can be granted. `consentChoices` offers `write` with and without `solve` (`write_and_solve`), and `consentOffer` looks up the acting org once for all levels.

  Selva serves the discovery documents from its OAuth server, answering 503 when OAuth isn't configured. The consent page never preselects a level that can delete.

## 4.21.0-beta.6

### Minor Changes

- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

## 4.20.1-beta.5

### Patch Changes

- 853051a: A signed-in user's solves of a stored definition carry `X-Session-Id`, so a compute server running the VektorNode fork's session affinity sends them back to the child holding that user's warm document. The id is an HMAC of the user and definition under `SELVA_HMAC_KEY`; share-link and remote-URL solves send none, and other servers ignore it. From a browser, the server must allow `X-Session-Id` in CORS. `ComputeConfig`, `SolveOptions` and `SchedulerSolveOptions` gain `sessionId`, which throws `INVALID_CONFIG` unless it is 1 to 128 characters from `!` to `~`, before the solve queues or loads its definition; `SolveEngineSolveArgs` gains `sessionId`. None of the caches key on it. `ServerTiming` gains `affinity`, the fork's routing outcome (`hit`, `claimed`, `spilled`, `none`), which Selva forwards as `rhino_affinity` and prints in its compute debug log.

  `SolveOptions` and `SchedulerSolveOptions` gain per-solve `headers`, which replace a client config header of any casing. Selva sends `X-Selva-Definition` with each solve, so a warm client no longer stamps every solve with the first definition it served. `SolveEngine.getClient` and `ClientCache.getClient` drop their `definitionGuid` option, and `getIO` requests no longer carry the header.

## 4.20.1-beta.4

### Patch Changes

- 049fa4c: The admin, setup, login and OAuth pages refuse framing for a percent-encoded path too. The check matched the raw URL while SvelteKit routes on the decoded one, so `/%61dmin/...` rendered the admin pages without `X-Frame-Options`.

## 4.20.1-beta.3

### Patch Changes

- d424587: `/api/admin/compute` answers with the status its checks raise instead of a 500: 409 when a save would move a server to a new URL without its key re-entered, or would overwrite a key that can't be decrypted; 400 for an invalid server; 403 without `manage_compute`. `/api/admin/compute/actions` and `/api/admin/compute/status` answer 403 instead of 500 without `manage_compute` too. `@selvajs/server/compute` gains `mergeApiKeys`, the whole apiKey merge for one scope's write, which the admin route and `/api/v1/orgs/{orgId}/compute` now share.
- d424587: Creating a user at `/admin/users` with platform permissions now stores them on the local and header-auth providers. The grant needed a data-layer row that only the user's first sign-in created, so it was silently dropped while the request still answered 201. If the permission store refuses the grant, the request now fails with 500 and says so; the user is still created and added to the org, so the permissions can be granted again from the user list.

  `GET`, `PATCH` and `DELETE /api/admin/projects/{id}` answer 404 while `ENABLE_PLATFORM_PROJECTS` is off, like the other platform-project routes. Turning the flag off now hides these projects from instance admins too.

- d424587: A definition cover the caller can't view answers 404, not 403, so the file route no longer confirms that another tenant's definition exists.

  Header-auth: a sign-in now claims its allowlist row for its UPN (`claimedByUpn` in `header-allowlist.json`), and the email-header fallback admits only that UPN. Before, the fallback matched any row whose UPN was the forwarded address, so a proxy that didn't strip the email header let an unlisted user sign in as anyone, admins included. A UPN equal to the row's own `upn` always gets in and takes the claim over, so a UPN cleanup onto allowlisted addresses needs no edit. Rows from earlier versions are claimed on their next sign-in. If a user's UPN changes to anything else, set `upn` on their row to the new one. A duplicated email header is now ignored and logged, like a duplicated UPN. If the allowlist file is not writable, sign-in still works and a warning is logged; rows then stay unclaimed.

- d424587: `GET /api/v1/orgs/{orgId}/invites` refuses an API key with 403, as creating and resending invites already did: the list holds invitee email addresses. Revoking an invite and changing org branding still work with a key, since neither grants access.
- d424587: Share links work without an account. The app's session gate let no anonymous request reach the two routes that accept a share token, so a link opened by someone signed out went to the login page, and its solves were refused. The gate now lets a request carrying a share token through to those two routes, which accept or refuse the token themselves. The login redirect no longer copies a share token into `redirectTo`.

  `createComputeFetchSolveFn` takes a `bearerToken` option, sent as `Authorization: Bearer …`. The library page passes its share token there, in a header rather than the URL, so it stays out of access logs.

## 4.20.1-beta.2

### Patch Changes

- 02f41e4: An invite whose permissions or membership could not be applied after it was claimed is handed back, so the invitee can open the link again instead of needing a new invite. `IInviteStore` gains an optional `reopen`, implemented by the local and Supabase stores; the conformance suite tests it under the `reopen` option.
- 8602332: A share-link solve refused for posting a value to a server-sourced input no longer counts against the link's solve cap.

## 4.20.1-beta.1

### Patch Changes

- b38182e: Accepting an invite claims it before granting anything, so an invite revoked while the account is being created no longer grants its permissions or membership. The OpenAPI document now describes the request bodies of PATCH `/definitions/{guid}`, POST `/publish` and POST `/share-links`; `@selvajs/server/api` exports them as `UpdateDefinitionBodySchema`, `PublishVersionBodySchema` and `CreateShareLinkBodySchema`.
- b38182e: Env settings parse by one set of rules, so the config report and the running server agree. A whitespace-only value counts as unset; ints must be plain digits (`0x10`, `1e3` and `0.5` are refused); `url` settings must be `http:` or `https:`, and `ORIGIN` and `SELVA_EVENT_CALLBACK_ORIGIN` refuse a path, query or credentials. The compute and API rate limits and `SIGN_IN_MAX_AGE_DAYS` now read the manifest through the new `readSetting`, so an invalid tunable falls back to its default instead of being floored. `<KEY>_PREVIOUS_EXPIRES` accepts only an ISO date that exists, at most 90 days out. A malformed config snapshot no longer stops the server booting, and the snapshot stores a marker instead of a guessable hash for secrets Selva did not generate: each such secret reports "changed" once after upgrading. `readPositiveInt` and `readNonNegativeInt` in `@selvajs/server` are deprecated.
- b38182e: An input whose `source.kind` is `server` solves with its schema default, and a solve that posts a value for it is refused with 400. No binding resolver is wired, so before this such an input took whatever a caller posted. The client no longer sends a value for these inputs. New on `@selvajs/solve/server`: `postedServerSourcedIds`; `SolveInput` gains `serverSourced`.

## 4.20.1-beta.0

### Patch Changes

- 43a9046: `COMPUTE_CACHE_ERRORED_SOLVES` is listed as retired: boot and `selva config show` name it instead of calling it an unknown key, and `selva migrate` removes it.

## 4.20.0

### Minor Changes

- edb568d: API tokens, a public `/api/v1`, MCP with OAuth sign-in, Grasshopper plugin upload, and deployment config you can inspect and rotate safely.

  **Action needed when upgrading**

  - Supabase deployments: run `npx selva-supabase`, then `npx supabase db push`, before starting the new version. This release ships several migrations.
  - Retired env vars are ignored and logged at boot; `selva migrate` removes them. Among them: `COMPUTE_SOLVE_DEADLINE_MS`, `COMPUTE_REUSE_DEFINITION_CACHE`, `COMPUTE_CACHE_ERRORED_SOLVES`, `COMPUTE_REQUEST_MAX_BYTES` (fixed 256 MB), `COMPUTE_RESPONSE_MAX_BYTES` (fixed 300 MB) and `MAX_IMAGE_FILE_SIZE_BYTES` (fixed 10 MB).
  - A solve's deadline and definition-cache reuse come from the compute server's `GET /limits`. A server that doesn't answer gets a 100 s deadline and a definition re-upload on every solve.
  - A bad value on a security setting now stops boot instead of falling back: `SELVA_HMAC_KEY` missing or under 32 characters (checked under every auth provider, header auth included), an `SELVA_AT_REST_KEY` that isn't 32 bytes, booleans outside `true|false|1|0|yes|no|on|off`, malformed URLs and out-of-range ports. Run `selva config show` or `selva migrate --dry-run` to check `.env`.
  - Header auth: the email fallback no longer matches the allowlist's `email` column. API tokens, MCP and plugin upload need Caddy routes that skip `forward_auth` (see the header-auth guide).
  - A hand-written compute server id that isn't a UUID has to become one before compute config can be saved again. Compute server ids must also be unique across orgs and the platform.
  - `POST /api/v1/definitions/{guid}/solve` solves a stored definition's inputs from the version's schema. `inputs` in the body is deprecated and ignored; omitting it solves the stored inputs, not the file's defaults. Number widget bounds are enforced on the server.
  - 429 bodies carry the code `RATE_LIMITED`; the compute route moves `retryAfter` to `details.retryAfter` (the `Retry-After` header is unchanged).
  - Share links minted without `expiresAt` expire after 90 days. An explicit `expiresAt: null` still means never.
  - `docs`, `mcp` and `oauth` are reserved org slugs.
  - A definition with only Local render on (`viewerOptions.enableLocal`) opens without a viewer: Selva's viewer follows Compute render (`enableRemote`) alone.

  **API tokens and `/api/v1`**

  - Org-scoped API keys (`selva_…`) with `read`, `upload`, `create_projects` and `write` actions, managed at `/team/tokens` and through `POST`/`GET /api/v1/orgs/{orgId}/tokens` and `DELETE /api/v1/orgs/{orgId}/tokens/{tokenId}`. Minting a full key needs `manage_api_tokens`; an upload-only key can be held by anyone who may create a definition. The owner gets an email when a key is minted.
  - A key reaches only its own org and its owner's current rights: removing a member or disabling a user revokes their keys, and the holder rule is re-checked on every request.
  - Per-key rate limit (600 per 60 s by default, `API_TOKEN_RATE_LIMIT_MAX`, `API_TOKEN_RATE_LIMIT_WINDOW_MS`) with `RateLimit-*` headers, and `Idempotency-Key` on project, definition, version, share-link and solve creates.
  - `SIGN_IN_MAX_AGE_DAYS` limits how long one identity-provider sign-in lasts for keys, consent and session refresh. `API_TOKEN_SIGN_IN_WINDOW_DAYS` retires keys whose owner stops coming through a header-auth proxy. Both are off unless set.
  - `GET /api/v1/openapi.json` publishes the spec. `GET /api/v1/me` reports the caller's key, scopes, expiry and `capabilities`. `DELETE /api/v1/me/token` lets a key revoke itself.
  - Changing or removing org members, and invites, need a browser session; an API key gets 403.
  - A `SELVA_HMAC_KEY` shorter than 32 characters turns API tokens off (503) instead of failing every request.

  **MCP and OAuth**

  - `/mcp` serves the API as MCP tools: `selva_list_projects`, `selva_list_definitions`, `selva_describe_definition`, `selva_solve` and `selva_publish_definition`, filtered by the key's scopes. `MCP_ALLOWED_ORIGINS` lists extra browser origins it accepts.
  - MCP clients sign in through the browser: OAuth discovery, registration, a consent page at `/oauth/authorize` and a token endpoint. Approval mints a 30-day key in the acting org.
  - The Grasshopper plugin signs in through the same flow and uploads definitions, optionally into a new private project. Uploading fills the definition's category from the schema.

  **Deployment and operations**

  - `/admin/system` shows the resolved configuration: what `.env` sets, defaults, invalid values and unknown keys. See `selva config` in `@selvajs/cli`.
  - Key rotation keeps the old key working for 30 days through `SELVA_HMAC_KEY_PREVIOUS` / `SELVA_AT_REST_KEY_PREVIOUS` (`selva keys rotate`). Boot re-seals stored compute API keys under the new at-rest key.
  - Share-link, invite and API tokens are stored as unkeyed SHA-256; existing tokens keep resolving.
  - An `http://` `ORIGIN` drops the `Secure` cookie flag, so sign-in over plain HTTP works without `ALLOW_INSECURE_COOKIES`.
  - Restarts no longer wait out PM2's `kill_timeout`, and open tabs show a "Selva has been updated" notice with Reload.
  - `SENTRY_TRACES_SAMPLE_RATE` sets trace sampling; Sentry events are scrubbed of cookies, auth headers, bodies and query strings before they leave. Requests are timed with `Server-Timing` and sampled `[timing]` logs.
  - Built on SvelteKit 3. `.env`, the start command and the proxy setup are unchanged; Selva applies `ORIGIN` itself.

  **Security**

  - One user can no longer choose what another user's solve returns: the shared solve cache keys on SHA-256 instead of a collidable 32-bit hash.
  - The Rhino.Compute API key no longer follows a redirect from the compute server; a redirecting server URL fails with a message naming the address to configure.
  - Changing a compute server's URL requires re-entering or clearing its API key (409 otherwise), so a stored key can't be redirected to another host. Org compute config can no longer be changed with an API key.
  - Stored compute API keys are bound to their server id, so ciphertext can't be replayed to decrypt another tenant's key. An org admin can no longer reuse another tenant's server id.
  - Access-rule fixes: commons uploads need `canView`; two admins or owners removing each other can't leave none; invite resend runs the same gates as invite creation; accepting an invite adds permissions instead of replacing them and checks the inviter still vouches; `safeRedirectTarget` refuses control characters.
  - Form-CSRF moves into the hook, so the OAuth token endpoint and key-authenticated multipart uploads aren't refused in production.

  **Solving**

  - `generic` inputs reach Grasshopper. A number or boolean that can't be coerced is left out so Grasshopper keeps its own value, instead of sending `0` or `false`. Text, colour and file values are sent as entered.
  - Compute responses past `COMPUTE_RESPONSE_MAX_BYTES` are cut off mid-download. Solves of 300 s or more work. A cached solve reuses its gzipped body, and responses gzip at level 1.
  - Concurrent requests with an expired session share one token exchange, so a provider that rotates refresh tokens no longer signs the user out.
  - Fewer sequential reads on the solve, team, members, user-admin and token pages.

  **UI**

  - Hanken Grotesk typeface, one content width, one dropdown component, a new surface system for light and dark, and a phone layout: icon-only nav, one header menu, a project picker on `/projects`, and tables that drop secondary columns.
  - The admin health page reports whether API token sessions work. The admin compute pages show an unusable stored server URL or key instead of failing with a 500.
  - `selva update` and `selva doctor` catch a database that is behind the app (`build/runtime-meta.json` records the expected migration head).

  **Erasure**

  - Supabase: erasing a user no longer deletes orgs or projects they created; ownership goes to the erased actor. `DELETE /api/admin/users/[id]` answers 409 for an org's only owner.
  - Deleting an org or project removes its stored blobs.

  Dependencies updated.

### Patch Changes

- 5ced834: The in-app update and `selva update` move pm2 to the version the new release pins and swap the daemon, so a pm2 bump needs no `selva migrate`. Under systemd the in-app update can't swap the daemon: it finishes with a warning to run `npx pm2 update` from a shell. `selva doctor` now fails when `selva-compute` is missing from pm2 or not online, which an interrupted `pm2 update` leaves behind while every other check passes.

## 4.20.0-beta.30

### Patch Changes

- 5ced834: The in-app update and `selva update` move pm2 to the version the new release pins and swap the daemon, so a pm2 bump needs no `selva migrate`. Under systemd the in-app update can't swap the daemon: it finishes with a warning to run `npx pm2 update` from a shell. `selva doctor` now fails when `selva-compute` is missing from pm2 or not online, which an interrupted `pm2 update` leaves behind while every other check passes.

## 4.20.0-beta.29

No changes in this release.

## 4.20.0-beta.28

### Patch Changes

- dae2ea8: Restarts and updates no longer wait out PM2's full `kill_timeout`: open solve-event streams close on shutdown and browsers reconnect to the new process. Open tabs show a "Selva has been updated" notice with a Reload button once a new version is deployed.

## 4.20.0-beta.27

### Minor Changes

- 0b4e51e: Built on SvelteKit 3.

  - `@selvajs/selva`: nothing changes for a running deployment; `.env`, the start command and the proxy setup stay as they are. adapter-node 6 no longer reads `ORIGIN`, so Selva applies it itself: links, OAuth metadata and the form-CSRF check use `ORIGIN` when it is set, as before.
  - `@selvajs/server`: `isCrossSiteFormSubmission` takes an `origin` option for hosts that know their public origin better than `request.url` does.
  - `@selvajs/ui`: packaged with `@sveltejs/package` 3. The published output is unchanged and still supports SvelteKit 2 and 3.

## 4.20.0-beta.26

### Patch Changes

- a565aae: chore(deps): bump the npm group across 1 directory with 20 updates

## 4.20.0-beta.25

### Patch Changes

- a723f1a: Telemetry seams a host wires once: error reports that group and scrub, request and upstream timing, and MCP tool-call records.

  - `@selvajs/platform`: `ErrorContext` takes `level` (`fatal`, `error`, `warning`) and `kind`, which groups reports of one fault whose message varies.
  - `@selvajs/server/errors`: `scrubEvent`, `scrubBreadcrumb`, `withoutQuery` and `sampleRate` keep cookies, auth headers, bodies, query strings and anything but a user's id out of Sentry-shaped events, server or browser, without importing Sentry. `SentryErrorReporter.create` installs them and takes `tracesSampleRate`. `SentryErrorReporter.fromClient` wraps an SDK the host initialized itself, such as a framework SDK that also traces requests. `capture` sends `level`, tags `kind`, and fingerprints by it.
  - `@selvajs/server/http`: `createRequestTiming` times a request's spans and every outbound fetch by upstream, stamps `Server-Timing`, and logs a `[timing]` record for a slow, sampled (`sampleRate`, default 0.1) or first request, with each upstream's call count, total, median and max. The first request also logs `[coldstart]` with the boot time `markBooted` recorded. Every record carries a per-process `instance` and the host's `labels`.
  - `@selvajs/supabase-provider`: `supabaseUpstream` names a Supabase call's service (`db`, `auth`, `storage`) and table or RPC for `createRequestTiming`.
  - `@selvajs/server/api`: an endpoint with `longRunning` (it runs Compute without the `solve` scope) is emitted with `x-long-running`.
  - `@selvajs/mcp`: an `x-long-running` operation gets `solveTimeoutMs`, not the default timeout. `ApiClientOptions.onCall` is told of each settled call (operation, status, error code, attempts, duration). `McpServerOptions.onToolCall` is told of each tool call: outcome (`ok`, `error`, `timeout`, `invalid_arguments`), the API calls it made, argument names with their sizes, never values, and the response size.
  - `@selvajs/selva`: requests are timed through `createRequestTiming`, MCP tool calls log an `[mcp]` record, and `SENTRY_TRACES_SAMPLE_RATE` sets Sentry's trace sampling. Sentry events are scrubbed before they leave.

## 4.20.0-beta.24

### Patch Changes

- 95dbab4: Fewer sequential round trips per request, and helpers so a host gets them too.

  - `@selvajs/platform`: `IDefinitionStore.getDefinitionsFor` reads several definitions in one query, and `listVersionsFor` reads every version of several definitions in one query, newest first and without the schema. A page listing many definitions no longer issues one `get` or `listVersions` per definition. Both providers implement them, and the conformance suite covers them.
  - `@selvajs/server/http`: `createSessionResolver` turns a session token into a host's session. It reads the user's rows while the token is checked, shares one resolution between requests carrying the same token, and with `freshForMs` reuses a session, re-checking it behind the request once the window has passed. A session is never answered past its token's expiry. `createRequestMemo` shares repeated reads within one GET or HEAD request.
  - `@selvajs/server/http`: `resolveApiToken` takes a `resolutionCache` (`createApiTokenResolutionCache`, 60 seconds by default). A key seen within the window is answered without reading it or its owner again, and its delegated session is still minted fresh. Pass the same cache as `SelvaDeps.tokens.resolutionCache`: the revoke handlers, a member's removal and `revokeUserApiTokens` then drop the key from it at once. Another instance stops accepting a revoked key within the window.
  - `@selvajs/server/compute`: `createServerResolver` remembers each caller's resolved compute server for 30 seconds. `SelvaDeps.onComputeConfigSaved` runs after the org compute handler saves, so a host clears it there.
  - `@selvajs/selva`: a solve reads its definition's version and resolves its compute server while access is checked. The team, members, user-admin and token pages read in parallel. The solve page reads the org logo beside the definition. The session hook reads a JWT session's rows beside its check and shares one resolution between concurrent requests. API keys and compute server choices use the caches above. The hook no longer loads the MCP server at boot.

## 4.20.0-beta.23

### Patch Changes

- 42fd0e8: `selva update` and `selva doctor` now catch a database that is behind the app. Before, `selva update` moved `@selvajs/selva` past the installed `@selvajs/supabase-provider`, the package that carries the migration SQL, and doctor compared the database only against that stale provider. Both reported success while `/api/health` returned 503 and saves that needed the new schema failed.

  - `@selvajs/selva` writes `build/runtime-meta.json` with the migration head it expects, and doctor checks the database against that.
  - `selva update` installs the provider on the runtime's channel, polls `/api/health` after the restart, and exits non-zero with the cause and the migration commands when the app comes up degraded.

## 4.20.0-beta.22

### Patch Changes

- 056cb01: One typeface, one content width, one dropdown.

  - **Hanken Grotesk is the UI typeface.** `base.css` loads it from `@fontsource-variable/hanken-grotesk` and sets `--font-sans`, so every app importing it (including the plugin UI embedded in the `.gha`) gets it self-hosted, no network fetch.
  - **`PageContent` is the shared page frame:** centred, `max-w-6xl`, page padding. It now renders a `<div>` instead of a `<main>`, because `AppShell` already provides the `<main>`. A consumer relying on full width can override it with `class`.
  - **`FilterableDropdown` gains `name`** (hidden input for a plain form post), **`size`** (`'default' | 'sm'`), **`aria-label`** and a per-item **`disabled`**.
  - **Selva:** settings, team, Library and Projects share one content width. The Projects page is a single scrolling column titled with the selected project, and new projects are created in a dialog. Every native `<select>` is now a `FilterableDropdown`, and lint rejects new ones. The landing page wires are easier to see and its hero is tighter.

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

### Minor Changes

- a409b68: A new API scope action, `create_projects`: create private projects that nobody joins on upload, org-wide only. `write` includes it. `POST /projects` now asks for it, so a 403 there names `create_projects:org:<id>` instead of `write:`. The built-in Grasshopper OAuth client may request it; registered clients can't. A key holding it may be held by anyone who may create a project in the org, so an org admin with no projects can sign in the plugin.

  Creating a project checks the same visibility rules as `PATCH`: only org owners and admins create public projects. Project creation through API keys has a per-owner limit (20 an hour by default, `projectCreateLimiter` in deps). `GET /me` returns `capabilities.createProjects`. `DELETE /me/token` works for a key whose owner no longer qualifies to hold it.

  Upload to Selva in the plugin: the connection moves to its own dialog, Upload shows only for a key Selva accepted in this Rhino session, the first connection to an instance is confirmed in Rhino, a pasted key is refused as an address, and an upload can go into a new private project.

## 4.20.0-beta.19

### Minor Changes

- 5a42d64: `SIGN_IN_MAX_AGE_DAYS`: how long one sign-in at the identity provider lasts, on every auth provider. Past it, an API token whose owner hasn't signed in again is revoked (reason `sign_in_lapsed`) and answered like an invalid key, minting answers 401 `SIGN_IN_REQUIRED`, the OAuth consent page sends the person to sign in again, and a browser session Selva manages can't be refreshed. Off unless set; a value that isn't a whole number stops the boot. `@selvajs/server/http` exports `resolveSignInMaxAgeMs` and `signInIsStale`; `createSessionRefresher` and `resolveApiToken` take `signInMaxAgeMs`.

  Changing or removing an org member now needs a browser session, like invites and API tokens: an API key gets 403. Accepting an invite checks that the person who sent it is still enabled and in the org, or an instance admin (`inviterStillVouches`). `/login?reauth=1` ends the current session and asks the person to sign in again.

  `AuthUser.lastLoginAt` is documented as the last real sign-in, never a session refresh, and the shared auth suite pins it with `signInContract`.

## 4.20.0-beta.18

### Minor Changes

- ebae55e: `API_TOKEN_SIGN_IN_WINDOW_DAYS` retires API tokens whose owner stops signing in. Behind a header-auth proxy, a token gets 401 once its owner hasn't come through the proxy for that many days, so someone disabled at the identity provider loses their tokens too. Off unless set. `resolveApiToken` takes it as `signInWindowMs`, and `resolveApiTokenSignInWindowMs` reads it from the env.

### Patch Changes

- ebae55e: One surface system for light and dark. Cards, rows, menus and fields sit on a fixed set of roles (canvas, surface, raised, well, field), hover and selection are overlays that work on any surface, and every field edge and slider track reaches 3:1 in both modes. Corners follow one concentric radius scale.

  New tokens: `raised`, `field`, `hover`, `selected`, `border-strong`, `faint-foreground`, `shadow-raised`, `shadow-popover`, `rounded-inner`. Removed: `accent` and `accent-foreground` (use `hover` or `selected`), the `sidebar-*` tokens, `inputparam`, `outputparam` and the `--radius` base variable. The alternate themes are gone too: the `@selvajs/ui/styles/themes/*` export, `ThemeSwitcher` and the theme store.

## 4.20.0-beta.17

### Minor Changes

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

- a7c12ee: Shared helpers for what every host was writing itself.

  - `@selvajs/platform`: `walkPages` and `listAll` read a cursor-paged list to its end. One call stops at `MAX_PAGE_LIMIT` without saying so.
  - `@selvajs/server`: `createBoundedTtlCache` and `createSessionRefresher` in `/http`, and `isUsableCachedSchema` in `/definitions`. `runHandler` now sends a thrown error's `details.retryAfter` as `Retry-After`.
  - `@selvajs/solve`: `SolvePhaseMetrics` carries everything in the `Server-Timing` header (`defLoadMs`, `rhino`, `settle`, `defBytes`), so a host logs the data rather than parsing the header.
  - `@selvajs/selva`: requests that arrive together with an expired session share one token exchange. A provider that rotates refresh tokens could otherwise refuse all but the first, which cleared the cookie and signed the user out.

## 4.20.0-beta.16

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

- 6efcd98: Erasing a user no longer takes shared data with them, and a compute save can no longer lose servers, keys or defaults.

  Erasure on Supabase: `owner_id` on orgs, projects and definitions and `uploaded_by` on versions now go null when the user is deleted, and the stores read that as the erased actor. An org, or a project someone else works in, used to be deleted along with its creator, and the uploader of someone else's live version couldn't be erased at all. `DELETE /api/admin/users/[id]` now answers 409 for the only owner of an org: make someone else an owner, or delete the org, first.

  Compute saves:

  - On Supabase, `savePlatformServers` and `saveOrgServers` run in one transaction, through the new `save_platform_compute_servers` and `save_org_compute_servers` RPCs. A failed save leaves the stored set alone, and an unchanged server keeps its org defaults.
  - `validateIncomingServers` refuses a server id that isn't a UUID, a repeated id, a `timeoutMs` outside 1000 to 300000 and a `retryCount` outside 0 to 5. An id already used by another org or the platform answers 409 on Supabase.
  - A save that leaves `apiKey` out for a key that can't be decrypted answers 409 instead of overwriting the ciphertext. Restore `SELVA_AT_REST_KEY`, or send a new key.

  Apply this release's migrations: run `npx selva-supabase`, then `npx supabase db push`. Local deployments with a hand-written, non-UUID server id have to give it a UUID before they can save compute config.

- cc081b1: Two admins demoting each other on Supabase no longer deadlock. One now gets `last_admin` rather than a 500. Apply this release's migration: run `npx selva-supabase`, then `npx supabase db push`.

  New in `@selvajs/platform`, none of it breaking:

  - `COMPUTE_TIMEOUT_DEFAULT_MS`, `COMPUTE_TIMEOUT_MIN_MS`, `COMPUTE_TIMEOUT_MAX_MS` and `COMPUTE_RETRY_MAX`, plus `clampTimeoutMs` and `clampRetryCount`, so the settings forms and the server agree on one set of limits.
  - `pickServer`, for a caller that holds an already-filtered server list.
  - `decodeOffsetCursor`, `encodeOffsetCursor` and `clampPageLimit`, which both providers now use. A `NaN` limit reads as the default.
  - `assertCanAccessProfile` and `MAX_RECENT_RUNS` from `@selvajs/platform/userProfile`, for adapter authors.
  - `runOAuthAuthConformance` and `runAuditQueryConformance` in `@selvajs/platform/testing`.
  - `defineConfig` keeps the type you pass it.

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

## 4.20.0-beta.15

### Patch Changes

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

## 4.20.0-beta.14

### Patch Changes

- 69ff76a: - **Breaking:** OAuth consent offers and mints a key only in the session's acting org. `consentOrgs` returns at most that org and `mintConsentToken` refuses any other, since the token page can list and revoke keys only there.
  - `readForm` parses a request's form body once. The idempotency fingerprint and the upload handlers share it, so a definition upload is no longer buffered and parsed twice. On an idempotent route, read forms through it: `request.formData()` throws once the fingerprint has used the body.
  - The CSRF exemption reads the bearer as `resolveApiToken` does, so `Bearer selva_x extra` no longer skips the Origin check.
  - OAuth codes are opened with a fixed 16-byte GCM tag.
  - `@selvajs/mcp` exports `refuseEarly`, the origin and key checks `handle` runs first. Selva's `/mcp` runs it against the configured origins before building a server, so neither an anonymous request nor a page on a rebound name can trigger a build.
  - Step sizes count decimals at 15 significant digits: `16384.2` gets a step of 0.1, not 1e-12.

## 4.20.0-beta.13

### Patch Changes

- 5bf9949: - **Breaking:** `consentOffer` returns `{ levels: { choice, orgs }[] }`: each access level lists the orgs it may be granted in, so a narrower level can offer orgs the widest one can't.
  - `revokeUnredeemedConsentToken` and the OAuth server's `onRedeemed` option let a host revoke a consent key whose code is never exchanged.
  - `createHolderVerdictCache` lets `resolveApiToken` skip the holder check for a token that passed it recently. A withdrawn right then takes effect within the TTL (30s by default).

## 4.20.0-beta.12

### Patch Changes

- e39d929: chore(deps): bump the npm group across 1 directory with 34 updates

## 4.20.0-beta.11

### Patch Changes

- 4125e70: Phones get one header menu with the nav links, the Team and Admin links, the theme switch and log out, in place of the separate user, settings and theme buttons. The light/dark toggle moves into the header's right-hand actions. The desktop nav, the settings menu and the phone menu read their links from one list, so a link gated by permission shows in all of them or none.

## 4.20.0-beta.10

### Patch Changes

- 2322937: When an update rolls back because the database migrations are behind, the fix it prints now installs `@selvajs/supabase-provider` from the channel being updated. On the beta channel it said `@latest`, which installs the stable provider: that ships none of the beta's migrations, so `db push` reported "up to date" and the next update failed the same way.
- 2322937: Hardening from `@selvajs/compute` and `@selvajs/solve`, for a running instance:

  - One user can no longer choose what another user's solve returns. The shared solve cache keyed inputs by a 32-bit hash, which a crafted input could collide with in milliseconds.
  - The Rhino.Compute API key no longer follows a redirect from the compute server. A server URL that redirects now fails with a message naming the address to configure instead.
  - A compute response past `COMPUTE_RESPONSE_MAX_BYTES` is cut off mid-download instead of being held in memory in full first.

## 4.20.0-beta.9

### Minor Changes

- 458d561: Built against `@selvajs/compute` 5 and `@selvajs/solve` 2. What changes for a running instance:

  - What a solve sends to Grasshopper:
    - `generic` inputs reach Grasshopper; they were dropped.
    - A number or boolean value that can't be coerced is left out, so Grasshopper keeps its own value. It used to send `0`, the minimum, or `false`.
    - Text, color and file values are sent as entered.
  - The `selva_cache`, `def_reupload` and `rhino_*` Server-Timing entries stay correct when solves overlap; they used to be dropped. A definition's first solve reports `def_reupload` as an upload, not a server cache hit.
  - Hashing a definition for a solve is about 2.8× faster.

## 4.20.0-beta.8

### Minor Changes

- e0c1a56: The MCP server gains `selva_publish_definition`, which makes a version live and marks the definition published. Only keys with `write` or `upload` scope see it.

### Patch Changes

- 3890e17: Phone layout fixes:

  - The main nav is icon-only below 640px, and the version/draft preview badge drops the word "preview", so the header's settings, logout and theme buttons fit.
  - `/projects` swaps its project sidebar for a project picker on phones, wraps its header actions and search bar, and drops the project, updated and runs columns from the list view, which kept the row's open button off-screen.
  - The library list drops tags and run count on phones. The star, "Open" and "Resume" affordances, hover-only before, are visible on touch devices.
  - The login, setup, invite, OAuth and email-sent pages centre against `dvh` instead of `100vh`.
  - The signed-out landing page shows one "Sign in" button: the header's copy is hidden there, since the page body already offers it.
  - Admin → Users: a user with Instance admin shows that one chip, not every platform permission it already implies. On phones the chips get their own full-width line under the name instead of wrapping one word per line.
  - The admin and team tables (organizations, projects, grants, reclaim, share links, API tokens) drop their secondary columns on phones, which pushed the name column to nothing. The team pages' cards no longer double their top padding.

## 4.20.0-beta.7

### Minor Changes

- 2ae4347: The Grasshopper plugin can sign in and upload. The consent page shows built-in apps as such, lets someone in several organizations pick one, and mints through the server core rather than calling back into the app, which fixes approval behind a forward-auth proxy. `/team/tokens` shows to anyone who can create a definition, offering them an "Upload definitions" key, and `DELETE /api/v1/me/token` lets a key revoke itself.

### Patch Changes

- a0e6628: Uploading a definition fills its category from the schema, as it already did its name, description and tags.
- a0e6628: A definition's viewer and its display meshes follow Compute render (`viewerOptions.enableRemote`) alone. Local render only drives the plugin's preview, so a definition with only Local render on opens without a viewer.

## 4.20.0-beta.6

### Minor Changes

- 873470a: MCP tools: `selva_describe_definition` and `selva_solve` take `definition`, a guid or an exact display name. A read-only key no longer sees `selva_solve`. Long number outputs show their first 50 values. `MCP_ALLOWED_ORIGINS` lists extra browser origins `/mcp` accepts.
- 0aac511: - MCP clients can sign in through the browser: OAuth discovery, registration, a consent page at `/oauth/authorize` and a token endpoint. Approving mints a 30-day API token named after the client. `/mcp`'s 401 points clients at it.
  - The form-CSRF check moves from SvelteKit into the hook, so the OAuth token endpoint and API-token multipart uploads (which send no `Origin`) are no longer refused in production.

## 4.20.0-beta.5

### Minor Changes

- ef94b55: - The API token page moves to `/team/tokens`. Its tab shows only for people who may hold keys, and the new-key email links there.
  - `/api/v1/compute/schema`, `/api/v1/solve-events` and `/api/v1/solve/{solveId}/cancel` now count against the per-token rate limit and send `RateLimit-*` headers.
  - A `SELVA_HMAC_KEY` shorter than 32 characters turns API tokens off (503) instead of failing every request.
  - `selva_solve` takes `detail: 'full'` for the raw solve response, and its geometry summary counts mesh vertices.
  - The MCP server is built once instead of on every `/mcp` request.

## 4.20.0-beta.4

### Patch Changes

- bc2d943: The design system now styles only through theme tokens, and its lint rules are errors in `@selvajs/ui`: a raw palette color, an arbitrary value, an inline style or a restyled primitive fails the build.

  - New tokens in `styles/base.css`: `text-2xs`, `max-w-screen-inset`, `max-h-dialog`, `no-scrollbar`, `no-spinner`, `rounded-inherit`, `shadow-sheet` for bottom sheets, `bg-overlay` for modal scrims, and `destructive-foreground`.
  - New shadcn components: `Popover`, `Command`, `DropdownMenu`, `ToggleGroup`, `Empty`, `Spinner` and `InputGroup`, which matches `Input`'s height and surface. The slider's value box is now an input group instead of hand-written CSS. `FilterableDropdown` is now a shadcn combobox, `ViewToggle` a toggle group, `StateDisplay` an empty state, and the viewer's tools menu uses checkbox and radio items.
  - `SeverityIcon`, `IssueList` and the `severity` map give errors, warnings and notes one icon and one color everywhere: `Callout`, the solve messages, the message centre and preset validation.
  - New variants instead of class overrides: `Card` `flush`, `Dialog.Content` `flush`, `Dialog.Title` `size="sm"`, `Tabs` `line`, `Button` `size="xs"`, `AlertDialog.Action` `variant`, and `Resizable.Handle` `line={false}`.
  - Removed `Alert` (use `Callout`) and `Card.Action`. `FilterableDropdown` items take `iconClass` only; `iconStyle` is gone.
  - Fixed: the solving indicator's slide-in and the viewer's fade-in now animate, the scene manager's scrollbar color applies, and `StateDisplay` text is readable in light mode.

## 4.20.0-beta.3

### Minor Changes

- 075919c: New `@selvajs/mcp`: serve a host's `/api/v1` as MCP tools over stdio or streamable HTTP, with key auth, error mapping, 429 handling and annotations from the spec.

  `@selvajs/server/api` exports `buildOpenApiDocument(endpoints, options)` and the `Endpoint` type, so every host publishes the same spec shape. `Endpoint.scope` is required and emitted as `x-scope`.

  Selva serves `GET /api/v1/openapi.json` and an MCP endpoint at `/mcp`: send an API key as `Authorization: Bearer <key>`. Tools: `selva_list_projects`, `selva_list_definitions`, `selva_describe_definition`, `selva_solve`.

## 4.20.0-beta.2

### Minor Changes

- c531085: Per-token rate limit and opt-in `Idempotency-Key` in `runHandler`.

  - `@selvajs/server/api`: `runHandler` charges every API-token request to a per-token bucket (`token:{id}`) before the scope check, answers 429 `RATE_LIMITED` with `Retry-After`, and stamps `RateLimit-Limit`/`RateLimit-Remaining` on token responses. Browser sessions are not charged. Configure through `SelvaDeps.apiRateLimiter` (absent: process-wide default of 600 per 60 s; `null`: off), `createApiRateLimiter`, `resolveApiRateLimitConfig` (`API_TOKEN_RATE_LIMIT_MAX`, `API_TOKEN_RATE_LIMIT_WINDOW_MS`), or your own `ApiRateLimiter`.
  - `@selvajs/server/api`: `RunHandlerOptions.idempotent` replays a repeated `Idempotency-Key` from the same token (or session user) with `Idempotency-Replayed: true`, refuses a key reused for a different method, path or body with 422, and keeps only responses below 400. `SelvaDeps.idempotency` overrides the default 5-minute in-memory store. `runIdempotent`, `idempotencyCallerId`, `readIdempotencyKey` and `requestFingerprint` serve routes that build their own response.
  - `@selvajs/server/api`: new `ApiErrorCode.RATE_LIMITED`; `codeForStatus(429)` returns it. `toErrorBody` and `ApiErrorBody` now live in `errors.ts` (same exports).
  - `@selvajs/selva`: compute and share-cap 429s carry `RATE_LIMITED` (the compute body moves `retryAfter` to `details.retryAfter`; the header is unchanged). Token solves also pay the per-token bucket. Project, definition, version and share-link creates opt into idempotency, and the solve route now namespaces keys per token and fingerprints the body.

## 4.20.0-beta.1

### Patch Changes

- b36ac7d: API tokens stay inside their org and their owner's membership.

  - **A token only reaches its own org.** A key's owner may belong to other orgs; the key no longer lists, reads, solves or edits anything there. Other orgs' projects and definitions answer 404. `@selvajs/platform` exports `outsideTokenOrg(ctx, orgId)` for host routes.
  - **No instance-admin rights under a key on Supabase.** Delegated sessions carry a `selva_org` claim, and `selva.is_instance_admin()` returns false for them, so an admin's key no longer passes the policies' admin bypass into other orgs. `selva.delegated_org()` exposes the claim to host policies. `IDelegatedSession.mint` now takes `{ orgId }`. **Run `npx selva-supabase` and `npx supabase db push` before updating the app.**
  - **Keys follow membership.** Removing a member revokes their keys in that org and disabling a user revokes all of theirs, so re-adding them doesn't revive old keys. `revokeUserApiTokens` is exported from `@selvajs/server/handlers` for host routes.
  - **Moving a definition needs edit rights on the destination.** `PATCH /definitions/{guid}` with a new `projectId` used to check only the source project.
  - The new-key email links to `SelvaDeps.apiTokenSettingsPath` (default `/settings/tokens`) instead of a hardcoded `/admin/tokens`.

## 4.20.0-beta.0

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

## 4.19.0

### Minor Changes

- 78727bf: Supports UI schema 2.15.0 (hidden tabs) and ships the new viewer: metal reflections, procedural brushed/rolled finishes, glass, closed-solid culling and 4× MSAA. Update Selva before the Rhino.Compute server's plugin: an older Selva rejects every schema a 2.15 plugin extracts as "authored with a newer Selva plugin".

## 4.18.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.

## 4.18.0

### Minor Changes

- 5bff576: Live solve events in cloud mode. The browser subscribes to `GET /api/v1/solve-events` (SSE); the plugin inside Rhino.Compute POSTs to `/api/v1/solve-events/{solveId}` with a per-solve bearer, and the reply carries an abort flag. `POST /api/v1/solve/{solveId}/cancel` asks a running solve to stop at the next component.

  Set `SELVA_EVENT_CALLBACK_ORIGIN` when Compute must reach the server on a different address than the browser does; see `.env.example`. A non-loopback host must also be listed in Compute's `RHINO_COMPUTE_EVENT_SINK_HOSTS`, or events are dropped and solves still complete. Needs the VektorNode Compute fork and a plugin with the Message and Report Progress components.

### Patch Changes

- b6f5796: chore(deps): bump the npm group with 11 updates
- 08f32a3: chore(deps): bump the npm-major group across 1 directory with 2 updates
- 251d17b: chore(deps): bump the npm group with 18 updates
- 5eab5a9: chore(deps): bump @sentry/node from 10.75.0 to 11.0.0 in the npm-major group

## 4.17.1

### Patch Changes

- cf41e54: chore(deps): bump the npm group across 1 directory with 26 updates
- 23cf1fb: Bump nodemailer to ^9.1.1 to clear four security advisories

  9.0.6 is affected by a high-severity quadratic-time DoS in `addressparser`
  (GHSA-2x7j-588g-ccc2) plus three moderate recipient-validation issues: an
  IDN/Punycode allow-list bypass (GHSA-wmmp-3585-3rmp), RFC 5322 comment
  mis-parsing (GHSA-cc9r-2j5m-2m83), and `resolveContent()` bypassing
  `disableFileAccess`/`disableUrlAccess` on the legacy signature
  (GHSA-8m3c-c648-2xjj). All four are fixed by 9.1.1; no API changes.

## 4.17.0

### Minor Changes

- ff73858: Add Clear buttons for Selva's own solve and definition caches in `/admin/compute`

  The per-server **Purge** button POSTs to Rhino.Compute's `cache/purge`, which clears that server's
  `cachesolve` and nothing else. Selva's in-process solve cache sits in front of it, so a purge alone
  never produced a fresh solve — the only way to drop those results was to restart the process.

  Both cache panels under **Caching** now have a **Clear** button, behind a confirm dialog, reporting
  the entries and bytes dropped. They clear only the instance serving the request: behind a load
  balancer the others keep theirs, so a fleet-wide clear still means a restart.

  Neither is destructive. Clearing the solve cache costs a re-solve, clearing the definition cache
  costs a storage re-read; version ids are immutable, so no cached entry can go stale on its own.
  Reach for them when a definition reads a live URL, a database, or the clock, or after upgrading
  Rhino in place on an existing compute server.

  `SolveEngine` gains `clearDefinitionCache()`, alongside the existing `clearSolveCaches()`.

## 4.16.3

### Patch Changes

- 87f2c6a: chore(deps): bump the npm group across 1 directory with 24 updates
- 4e24b20: Follow the mesh identity rename and @selvajs/visualization's parse-layer rename

  `packages/selva/e2e/helpers/fake-compute.ts` and the library viewer route now use `id` instead of
  `sourceComponentId`/`originalIndex`, and call the renamed `getThreeObjectsFromComputeResponse`. No
  behavior change.

## 4.16.2

### Patch Changes

- f763878: Fail fast when a compute server is unreachable, instead of waiting out the retry budget.

  A liveness probe now reports _why_ it failed, and callers stop retrying the failures that
  cannot resolve themselves. Previously a powered-off compute VM and a booting one were
  indistinguishable from a single probe, so both paid the full retry window.

  - New `classifyProbeFailure()` in `@selvajs/compute/core` turns a `probeServer()` result into
    a verdict (`refused`, `dns`, `timeout`, `unauthorized`, `http_error`, `unknown`) plus a
    `retryable` flag and an operator-facing summary.
  - `GrasshopperClient.create()` stops its retry ladder on a non-retryable verdict and bounds
    each probe at 2s rather than 5s. A refused connection or a rejected API key now fails in
    one probe instead of three; the thrown `ComputeError` carries `context.probeVerdict`.
  - `@selvajs/solve`'s client cache remembers a failed build for 5s, so repeated solves against
    a down server replay the original error instead of re-running the probe ladder each time.
    `evict()` clears it, so correcting a server's URL or key takes effect immediately.
  - `/api/admin/compute/status` returns `retryable`, `failureReason`, and `failureSummary`. The
    admin panel's health pill stops polling a server that reported a terminal failure and shows
    the reason ("Connection refused — …") instead of a bare "Offline" after 60s of spinning.

## 4.16.1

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

## 4.16.0

### Minor Changes

- 90e448d: The v1 API handlers now come from `@selvajs/server`

  Handlers, permission guards, the idempotency wire contract, the login rate limiter and paging helpers moved into `@selvajs/server` so the app mounts them instead of owning them. The re-export shells left behind in the app are gone.

## 4.15.0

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

## 4.14.1

### Patch Changes

- d6b7aa2: Say why an update rolled back instead of printing the raw health body and stopping.

  The runner already fetched `/api/health` and printed its response before rolling back, but nothing parsed it. An operator whose update failed because the Supabase migrations for the new version had not been applied saw a wall of JSON, a rollback, and no statement of cause — so the obvious next move was to retry, which fails identically every time. The database, not the release, was the thing needing attention, and nothing said so.

  The rollback path now classifies that response and names the cause. A schema mismatch prints a `SCHEMA_SKEW` marker carrying both migration heads and the two commands that fix it (`sync-migrations`, then `supabase db push`), and says outright that retrying without them repeats the same failure. A compute-key decryption failure gets the same treatment under `AT_REST_SECRETS`. A response matching neither says so plainly rather than staying silent.

  `deriveOutcome` classifies both markers ahead of the generic rollback case, so the admin UI headline names the version skew and the detail carries the fix — the generic "review the log below for why the new version failed" was actively misleading here, since the log holds nothing about the new version.

  Both markers state that Selva does not apply migrations during an update. That is deliberate and worth an operator knowing: migrations are not reversible, so auto-applying them and then rolling the code back on any unrelated health failure would strand the app and the database on different heads, and the rollback is only trustworthy because it stays out of the database.

  Not addressed: the check still runs after the app has been stopped, so a skewed deployment takes the full probe window of downtime before rolling back. Catching it during pre-flight needs the target version's expected migration head before install, which is only readable from inside the package tarball.

## 4.14.0

### Minor Changes

- fe4cbec: Email invitations directly instead of copying the link by hand.

  Set `SMTP_HOST`/`SMTP_FROM` (see `.env.example`) and creating an invite mails the accept link to the invitee. Sending is best-effort — with SMTP unconfigured, or if delivery fails, the link is still returned for manual sharing, and the members page says which happened.

  Adds `POST /api/v1/orgs/{orgId}/invites/{id}/resend`, surfaced as a Resend button. Because the raw token is never stored, a resend mints a replacement and revokes the original: the previous link stops working.

### Patch Changes

- fe4cbec: Fix the display name typed at invite signup being silently discarded.

  `updateProfile` patches an existing data-layer row and reports `not_found` for a missing one. A new invitee has no row yet — `ensureUser` seeds it on the first authed request, which has not happened at signup — so the name was dropped and the UI fell back to the email's local part. Seed the row first, and log a non-`ok` result instead of swallowing it.

## 4.13.1

### Patch Changes

- e782803: chore(deps): bump the npm group across 1 directory with 12 updates

## 4.13.0

### Minor Changes

- 8d71c01: Wire org-member removal into `/team/members`, and stop rendering the same email twice.

  `DELETE /api/v1/orgs/{orgId}/members/{userId}` had been fully built and tested —
  the owner-only gate, the sole-owner 409, the invite revocation that closes the
  re-entry path, the `org_member.removed_orphaning_projects` event — but nothing on
  the page called it. The only reachable delete control was the one on the invites
  list, which revokes an unaccepted invite and not a membership, so an operator's
  route to removing someone from an org was the API directly. Instance scope
  (`/admin/users`) and project scope (the settings dialog) both already had theirs.

  The button mirrors the route's gates rather than inventing new ones: no
  self-removal, no removing the sole owner, and no admin removing an owner —
  `canChangeOrgRole` again, on the harder-to-reverse half of the pair. Those live in
  `removal-gate.ts` beside the page, not inline in the component, so they are
  unit-testable; the route stays load-bearing. The confirm copy names what the
  server will not block, since removal proceeds and **reports** the projects it
  orphans: it says they can be adopted from Team → Reclaim, which is the recovery
  path that already existed for exactly this.

  Separately, header-auth deployments were showing `x@y.com · x@y.com` on the admin
  user list. The provider mirrors `email` and `displayName` from two proxy headers,
  and Entra forwards `mail` for both when the display-name claim is unmapped, so the
  pair arrives identical. Four surfaces rendered that pair — the admin user row and
  its avatar, the platform-project grantee picker, and the project member picker's
  list and selected row — each with its own copy of the "show both" test, so the
  duplicate appeared in all of them. One `user-display.ts` now owns it, compared
  case-insensitively because the allowlist case-folds the UPN it materializes
  `email` from but leaves the forwarded display name as the IdP sent it.

  One authority fix falls out of the same pass: `/team/settings` decided "are you
  the owner" from `Organization.ownerId`, the only place left that read that column
  as authority. It records who created the org and can disagree with the roster —
  the `seedAcme` fixture makes it disagree on purpose — so a founder demoted to
  `admin` still saw the ownership copy and the delete-org danger zone. It reads the
  membership row now, like every other org-role gate. Both controls behind it are
  still disabled pending their endpoints, which is why this was cosmetic today and
  worth fixing before it wasn't.

## 4.12.0

### Minor Changes

- e779034: Header auth: stop rewriting a stored UPN from request headers, and detect a
  non-stripping proxy. Affects deployments running the bundled forward-auth
  provider (`SELVA_AUTH_PROVIDER=header`); no other provider is reachable by this.

  `identifyFromHeaders` no longer calls `rebindUpn` after an email-fallback match. Both
  headers on that path are proxy-supplied, so the rebind let one request repoint an
  existing allowlist row's lookup key at a caller-supplied UPN — impersonation became
  persistence, and a `.catch(() => {})` hid any failure. The fallback still adopts the
  matched row, so Entra deployments where the UPN differs from the mail address keep
  working; they resolve by email on each login rather than being rewritten after the
  first. `rebindUpn` remains on `AllowlistStore` for operator-driven correction.

  A UPN header carrying more than one value is now refused with a warning that names the
  cause. `Headers.get()` joins repeats with `", "`, which is what a proxy that fails to
  strip client-supplied copies produces. Such a request never matched an allowlist row
  anyway, so no working login changes — the warning replaces a failure that was
  indistinguishable from "user not allowlisted". The check applies to the UPN header
  only: display names legitimately contain commas.

- e779034: Give the org-owner boundary one predicate instead of three hand-written copies.

  Three routes decided whether an actor may grant or revoke org `owner`/`admin`
  standing — minting an invite, changing a member's role, and removing an owner —
  and each spelled the rule out longhand. Two had already drifted: the invite route
  let an admin mint themselves an `owner` invite, and member `DELETE` removed an
  owner that `PATCH` would not let them demote. The unguarded operation was the
  harder one to reverse; a demoted owner can be re-promoted, a removed one has lost
  every project membership to the cascade.

  `canChangeOrgRole({ actorMember, role })` now lives in `rules.ts` beside the
  project predicates, and all three routes call it. It reads the **membership
  row**, never `Organization.ownerId` — those are separate fields that can
  disagree, and only the row is authority here.

  One tightening falls out of the consolidation: the role-change branch of `PATCH
/api/v1/orgs/{orgId}/members/{userId}` now gates on both the role being granted
  and the role being taken away. Demoting an owner crosses the boundary even though
  granting `member` does not, and the old code checked only the target role.

  The point is not the deduplication. Changing that single predicate to admit
  admins turns **nine** route tests red across all three files plus two rule tests,
  from one edit — previously, breaking the rule in one route left the other two
  silently green, which is exactly how it drifted twice.

- e779034: Report projects left without an owner when an org member is removed, instead of orphaning them silently.

  `removeOrgMember` cascades every `project_members` row, so removing someone who
  was the only owner of a project left that project with nobody able to manage it —
  no settings, no roster, no delete — and nothing anywhere said so.

  Permissions.md §10 promised the removal would be **blocked** until a new owner was
  assigned. That rule is retired rather than implemented. Blocking makes the cost of
  offboarding scale with how many projects the departing person owned, which is
  backwards: the most prolific people are the ones whose departure most needs to be
  clean, and an offboarding that stalls halfway leaves a live account in the org
  while someone works through the backlog. Auto-transfer was rejected separately —
  it hands someone authority silently, by a heuristic nobody remembers, and six
  months later the audit log cannot explain why they own it.

  `DELETE /api/v1/orgs/{orgId}/members/{userId}` now emits
  `org_member.removed_orphaning_projects` carrying every affected project id in one
  event, rather than one event each: an admin reading the log wants "this
  offboarding cost three projects", not three rows to correlate. Reclaim already
  adopts an ownerless project, so the recovery path predates the problem — what was
  missing was any signal that recovery was needed.

  The check runs **before** the removal, because the cascade soft-deletes the very
  rows it reads. In the other order it finds no owners, concludes nothing was
  orphaned, and reports nothing on precisely the case it exists for — so that
  ordering has its own test.

### Patch Changes

- e779034: Admin routes adopt the shared HTTP wrapper, and two conformance tests keep both surfaces honest.

  `/api/admin/*` had zero of 22 handlers using `apiRoute`, against 40 of 43 in v1.
  That was drift rather than design, and the cause was the file path: the helpers
  lived at `api/v1/route.ts`, and a helper under a version prefix reads as
  belonging to that version. So the sibling surface hand-rolled `if (!id)
apiError(400, …)` and a per-handler `try/catch` instead. Nothing in those helpers
  was ever v1-specific; they now live at `api/http.ts`, with `api/v1/route.ts` left
  as a re-export so existing importers are untouched.

  **Two inner catches were kept deliberately.** `apiRoute` re-throws anything
  already structured, so a `apiError(409, …)` passes straight through — which means
  a `catch` mapping `ProviderError.statusCode === 409` to a typed conflict is doing
  real work. A blanket "remove every try/catch" sweep would have turned two clean
  409s into 500s. The compute routes keep theirs too: they log deliberately and
  return a specific 500. Only the `catch (err) { handleApiError(err, '…') }` tail
  that `apiRoute` now owns was deleted.

  Streaming and SSE handlers stay unwrapped on purpose — once the status line is
  sent a wrapper cannot change the response, so `apiRoute` has nothing to offer
  them and wrapping them would imply it does.

  Two new conformance checks, because nothing had ever pinned either fact:

  - **Every route handler is wrapped**, generated per route/method across both
    surfaces. The exemption list for streaming handlers has its own test: an
    exemption naming a route that no longer ships fails, so a stale exemption
    cannot silently excuse nothing.
  - **Every shipped route appears in the Permissions.md §8 matrix.** Deliberately
    one-directional — a row with no route is fine, since §8 documents unbuilt
    endpoints on purpose; only shipped-but-unlisted fails. It found 16 routes with
    no row, two rows whose path never matched a real route
    (`/api/v1/compute/solve` does not exist), and one naming the wrong permission
    (`/api/admin/system/update` was documented as `manage_updates`; the code
    requires `instance_admin`).

  Also documents `ADDRESS_HEADER` / `XFF_DEPTH` in `.env.example`. Both are read by
  `@sveltejs/adapter-node`, but the login and email-sign-in rate limiters key on
  `getClientAddress()` — behind a proxy that is the proxy's own IP for every
  request, so one noisy client can lock out the whole deployment and no per-IP
  limit means anything.

## 4.11.0

### Minor Changes

- 9eefad5: `/admin/users` and `/team/members` split along the scope they actually govern, and an invite to an existing account joins it to the org instead of failing.

  ## One surface per scope

  The two pages overlapped because `/admin/users` edited org memberships and minted org invites — work that belongs to `/team/members` under `manage_org_members`. `/admin/users` is now platform-scoped only: it lists identities, edits the four `PlatformPermission` values, and deletes users. Org role and permissions render there read-only, linking to Members & roles.

  Invites live at `/team/members` alone. The duplicate form, copy-link banner, and invites card are gone from `/admin/users`; both pages were already calling the same `/api/v1/orgs/{orgId}/invites` endpoint, so nothing moved — the second copy was deleted.

  **`PATCH /api/admin/users/[id]` no longer writes org memberships.** It gated only on `manage_instance_users` and wrote through `SYSTEM_CONTEXT`, so a caller who was not a member of the acting org and held no `manage_org_members` could still rewrite that org's permissions — including resetting an owner's — and the sole-owner invariant that `/api/v1/orgs/{orgId}/members/{userId}` enforces never ran. The body now accepts platform permissions only.

  `POST /api/admin/users` keeps attaching new users to the acting org, as a bare `member` with no permissions: under header-auth the IdP holds the credential, so there is no invite to accept and this is the only way in. Access is granted afterwards at Members & roles.

  `GET /api/admin/users` returns `platformPermissions`, `orgRole`, and `orgPermissions` instead of one merged `permissions` array. `/api/admin/*` is unversioned and internal, and its only consumer is its own page.

  ## Inviting someone who already has an account

  Accepting an invite assumed the invitee was new and always created an account, so an email that already had one hit the provider's duplicate error. The page now resolves the email first and takes a `join` mode when the account exists: no signup, just the membership. This is what multi-tenant needs — one person, one login, several orgs.

  **`join` requires a session belonging to the invitee.** The token proves the invite is genuine, not that the visitor is the person it names; for a new account that gap closes itself, because accepting is what mints the identity. An existing account has to prove it is theirs, or a forwarded link would let anyone join an org as someone else.

  Re-accepting an invite to an org you are already in consumes the invite and leaves the membership untouched. `addOrgMember` upserts in both adapters, so an unguarded accept of a `member` invite would have demoted an existing owner.

  ## One admission path per provider

  The allowlist form appeared wherever the provider implemented `createUser`, which says a provider _can_ allowlist, not that it _should_. It is now shown only where no credential-owning path exists (`createUser && !passwordAuth`).

  On Supabase that removes a second, confusing route to the same goal — and a trap: allowlisting minted a confirmed `auth.users` row with no password, so unless magic-link or OAuth happened to be configured, it created a user who could not sign in at all. Header-auth is unchanged, since allowlisting is the only way into those deployments. Where the form is hidden, the page links to Members & roles rather than offering a second invite form.

  ## "User" and "member" mean different things, and the copy now says so

  A user is an identity that can sign in; a member is one user's role and permissions inside one org. The same person is an owner of one org and a plain member of another, so a role is never a property of the person — only of the pairing. The API layers already respected this; the UI leaked across it.

  - The cross-link from `/admin/users` said `Invite user` for the button that `/team/members` calls `Invite member` — one action, two names. It mints an org invite, so it is member vocabulary.
  - The `invited` badge is now `never signed in`. It keys off `lastLoginAt`, so on an allowlisted identity no invite was ever sent; the tooltip already said "provisioned".
  - Filters read `All org roles` and `All instance permissions` rather than `All roles` and `All permissions`. Both scopes appear in one filter row, and the role one describes the acting org only — a distinction multi-tenant makes load-bearing.
  - One timestamp, one label: the roster showed `joinedAt` as either "Joined" or "Invited" depending on `lastLoginAt`, an unrelated fact. It now always reads "Joined", with "never signed in" appended separately.
  - Smaller: `Manage members` → `Manage org members` on the admin page, matching its `Manage org compute` sibling; the member PATCH toast names its object (`Member updated`) instead of a bare `Updated`; the two permission-label maps that render side by side no longer differ in casing; "teammates" and "Go to login" are gone, each having been the only occurrence of a term used differently everywhere else.

  `docs/self-hosting/concepts/permissions.md` gains the vocabulary section this was missing — it already drew the distinction most carefully, so the words live next to the model rather than in a glossary of their own. The Entra guide pointed at **Admin → Users → New user**, a control that does not exist; it now names `Allowlist user` and the org step that follows it.

## 4.10.0

### Minor Changes

- 679a24f: Invites carry instance permissions; admins no longer set another user's password.

  Creating a user had two shapes depending on the provider: an admin typed someone
  else's password (Local, Supabase), or allowlisted an email and let the IdP hold
  the credential (header-auth/Entra). The first is now gone. A provider that owns
  credentials admits users by invite, so the account holder is the only party who
  ever chooses their password.

  That removal needed a replacement first: the admin-sets-password form was the
  only way to create a second instance admin, so deleting it alone would have left
  a deployment stuck with the admin it bootstrapped with. Invites now carry
  `platformPermissions`, mintable only by a caller who already holds
  `instance_admin` — `manage_org_members` is enough to invite people, so without
  that check an org admin could mint themselves an admin invite and accept it.

  The allowlist path (`createUser`) is untouched — it is the only way into a
  header-auth deployment, and it is now the sole branch of `POST /api/admin/users`.
  The local provider implements no `createUser`, so that route reports 501 there
  and points at invites; the admin UI hides the form to match.

  In the invite form, platform permissions render as their own group. The
  owner/admin role lock renders a checkbox as checked-and-disabled, and reusing it
  across scopes would have granted `instance_admin` to every owner invite.

  Requires `supabase db push` — adds `selva.invites.platform_permissions`.

## 4.9.1

### Patch Changes

- c285409: Redirect `/login` to `/setup` on a deployment that has no instance admin yet.

  `/setup` already redirected to `/login` once an admin existed, but not the reverse — and `/login` is on the public-route allowlist, so the first-run redirect in `hooks.server.ts` skipped it. A fresh deployment therefore served a fully rendered login form on which every credential failed with "Invalid credentials", and the only way to reach the bootstrap flow was guessing the `/setup` URL. The landing page's own "Sign in" link pointed straight at it.

  The gate keys on `hasInstanceAdmin` rather than user count, matching what `/setup` uses — an OIDC provider that can't enumerate users still answers it. The form action carries the same check, so a stale or direct POST redirects instead of spending a rate-limit slot on a password that cannot exist yet.

## 4.9.0

## 4.8.2

## 4.8.1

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

## 4.8.0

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

### Patch Changes

- 4512068: Fixed two bugs:

  - `POST /api/v1/compute/schema` reimplemented compute's fetch/error-mapping logic instead of
    reusing it. Extracted the shared part into `postSchemaFormData` (new export of
    `@selvajs/server/definitions`), used by both the single-file `fetchSchemaFromCompute` and the
    multi-file schema-preview route.
  - The admin health check's compute-reachability probe hit `/healthcheck`, a route the
    rhino.compute proxy doesn't have, so it always reported the default server as unreachable. It
    now reuses `ComputeServerStats.isServerOnline()` from `@selvajs/compute`, which probes the
    correct liveness root (`GET /`).

- 4512068: The definition viewer no longer loads the rhino3dm WASM module, and the dependency is gone from the
  app entirely.

  Curves now arrive pre-tessellated from the plugin, so the 2.5 MB module is never fetched — the
  viewer's first paint gets faster on every solve that renders geometry.

  **A definition solved by an outdated Display component now fails instead of rendering.** Curves
  from a pre-tessellation plugin carry no `points`, and the viewer surfaces an error naming the item
  rather than drawing a scene silently missing its curves. The fix is to open the definition in
  Grasshopper, run Solution → Upgrade obsolete components, and re-save.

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

- 4512068: `@selvajs/solve/server` gains `SolveEngine`, a facade over the four primitives a consumer previously
  had to hand-assemble (`createClientCache`, `createDefinitionByteCache`, `createSolveCacheSingleFlight`,
  `runSolvePipeline`) plus the coalesce-key/abort/outcome-mapping glue every app route rewrote by hand.

  ```ts
  import { SolveEngine } from '@selvajs/solve/server';

  const engine = new SolveEngine({ limits }); // the 11-field subset of ComputeLimits it needs

  const outcome = await engine.solve({ server, definitionSource, inputs, values, signal });
  return engine.toWebResponse(outcome); // or toResponse() for a framework-agnostic {status,headers,body}
  ```

  `engine.solve()` accepts raw bytes, a string, a `DefinitionRef`, an already-built `ByteCacheRef` (from
  `engine.definitionRef()`, for a caller that needs the bytes before solving — e.g. schema extraction), or
  a `{ versionId, load }` pair that builds and caches the ref internally. `engine.stats()` aggregates
  client-cache, definition-byte-cache, and coalescing counters in one call.

  `@selvajs/solve/client` gains `createComputeFetchSolveFn`, a ready-made `SolveFn` for a
  `/api/compute`-shaped endpoint: 429 cooldown, session-expiry/redirect detection, non-JSON-response
  guarding, and abort handling at every await point, so a new consumer doesn't have to re-derive them.
  Mesh decoding stays a caller-supplied `meshes: { loadRhino, extract }` hook — the package never imports
  a renderer. Debug console telemetry defaults off; pass `debug: true` to enable it.

  `@selvajs/solve`'s TypeScript target moved ES2020 → ES2022 (matching `@selvajs/server`), enabling
  `Error(message, { cause })`.

  ## `@selvajs/selva`

  Migrated to the new facade: `clientCache.server.ts` + `definitionByteCache.server.ts` +
  `solveCache.server.ts` collapse into one `engine.server.ts` constructing a single app-wide
  `SolveEngine`; `/api/compute`'s hand-written coalesce/abort/outcome-mapping block is replaced by
  `engine.solve()` + `engine.toResponse()` (app policy — auth, DB reads, share tokens, rate limiting,
  metric recording — stays in the route, unchanged); the library page's `onSolve` closure is replaced by
  `createComputeFetchSolveFn(...)`. No public behavior change.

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

- 4512068: Fix the admin update banner spinning on "PM2 is restarting the app" after an update that already succeeded.

  The runner finished, the log showed `[DONE] Update complete`, and the new process was serving — but the banner stayed up until the 5-minute deadline and then reported "App did not come back", turning a clean update into a false failure.

  - **Adds `/api/health/ready`, a real readiness probe.** The restart wait had been polling `/api/admin/system/health`, which is a _diagnostic_: it re-runs live integrity checks on every request, including a ping of the default Rhino.Compute server. So it reported non-ok whenever an unrelated dependency was down, and could take ~10s doing it — neither acceptable in a probe something waits on. The new route does the smallest thing that proves real request handling: one read through the data provider, the same call the auth hook makes on every gated request. It touches nothing external, because an unreachable compute server does not make the app unready. Public and unauthenticated (the poller runs it across a restart, when no session exists) and safe to be — the body carries a boolean and a fixed reason string, never provider data. Both probes are exact-match entries in the auth allowlist, so routes added under `/api/health/` later still inherit deny-by-default.
  - **The restart wait no longer requires the readiness probe to go green.** `pollForRestart` only accepted an outcome when the probe returned 200, so a probe that could never succeed meant a finished update could never be confirmed. Readiness is now an accelerator for the premature-online race it was added to close, not a gate: the loop also finishes on the runner's own terminal marker in the log, which is the authority on whether the update completed. A rollback still reports as a rollback; the marker carries the verdict, so the fallback can't flatten every outcome into success.
  - **A degraded (503) `/api/health` counts as reachable.** `/api/health` returns 503 with `status: "degraded"` when a boot check failed, and the poll treated any non-2xx as unreachable — so a degraded-but-serving instance stalled the wait, contradicting the rule the surrounding code already stated, that degraded must not block "online".

- 4512068: Extract parsing and rendering into a new `@selvajs/visualization` package.

  `@selvajs/compute` was doing two unrelated jobs: talking to Rhino.Compute, and turning the response
  into Three.js objects. The second job is now its own package with documented layer boundaries
  (`session → scene → render → parse → shared`, depending downward only), so a consumer can build
  their own viewer over it.

  This lands all five layers — `shared/`, `parse/`, `render/`, `scene/` and `session/`.
  **`@selvajs/compute` no longer depends on `three` in any form** (peer dep and dev deps both gone);
  it is now pure solve/data, and `@selvajs/ui` keeps only the Svelte shells plus the design system.

  **Fixed — hiding an object in the viewer now survives a solve.**

  Hiding a mesh in the scene manager and then changing an input brought it straight back: a solve
  discards all scene content and rebuilds it, and hidden state was keyed on the per-instance
  `THREE.Object3D.uuid`, which does not survive that. It is now keyed on the object's Grasshopper
  identity (`sourceComponentId` + `originalIndex`, or a display item's `id`, falling back to
  name+layer for content from older plugin versions), so it survives any number of solves. Hiding is
  also remembered when a definition edit stops producing that geometry — if it comes back, it comes
  back hidden.

  **New in `@selvajs/visualization` — `@selvajs/visualization/scene`:**

  The viewer's object list is no longer trapped in a Svelte component. `createSceneOutliner` answers
  the questions any presentation of a scene has to answer — which children are content rather than
  cameras/lights/grid, how they group by layer, what is hidden, what is selected — with no DOM:

  ```ts
  import { createSceneOutliner } from '@selvajs/visualization/scene';

  const outliner = createSceneOutliner(scene);
  outliner.searchQuery = 'wall';
  outliner.layerGroups(); // Map<layerName, Object3D[]>, search-filtered
  outliner.toggleObject(mesh); // follows a multi-selection
  outliner.select(uuid, { shiftKey, toggleKey });
  ```

  It **reads** the scene and toggles `.visible`; `updateScene` remains the sole owner of scene
  contents. Its mutable state is injectable, so a Svelte host passes `SvelteSet`s and gets reactivity
  without any subscribe/emit machinery:

  ```ts
  createSceneOutliner(scene, { sets: { hidden, selected, collapsed } });
  ```

  Hosts driving their own viewer must call `outliner.applyTo()` after each solve to re-apply hidden
  state to the rebuilt content — `<Viewer>` does this for you.

  `getSceneObjects`, `groupByLayer`, `filterLayerGroups`, `isSceneContent` and the visibility/selection
  state machines are exported individually for consumers that want the parts, not the composition.

  **New in `@selvajs/ui` — `useSolveSession`:**

  The Solve Session moved to `@selvajs/visualization/session` and is now framework-free: its state
  reads through plain getters plus a `subscribe()` seam, so it can drive a headless solve with no
  Svelte in the picture. In a component, use the new binding instead of the raw factory — it
  subscribes once and republishes as rune state, which is what keeps `session.values`/`meshes` live
  in markup:

  ```ts
  import { useSolveSession } from '@selvajs/ui';

  const driver = createRequestResponseDriver(onSolve, () => session, {
  	// `isSolving` lives on the driver, which the session can't observe — republish it.
  	onChange: () => session.notify()
  });
  const session = useSolveSession({ schema, scopeKey, driver });
  ```

  Calling `createSolveSession` directly in a component still compiles and returns correct values, but
  nothing re-renders. `@selvajs/ui` re-exports it (plus `SolveDriver`, `SolveReporter`, `SolveFn`,
  `SolveResult` and the `external/storage` helpers) from its new home, so existing imports from
  `@selvajs/ui` and `@selvajs/ui/external` keep working unchanged.

  **Breaking — `@selvajs/compute`:**

  - **`@selvajs/compute/visualization` is removed entirely.** Everything it exported now lives in
    `@selvajs/visualization`:

    | Was                                                                                                                                                                                                   | Now                                                                         |
    | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
    | `initThree`, `updateScene`, camera, grid, gizmo, edges, labels, measure, render pipeline, materials, up-axis helpers                                                                                  | `@selvajs/visualization/render`                                             |
    | `getThreeMeshesFromComputeResponse`, `parseMeshBatch{,Object,Blob}`, `parseBinaryMeshBatch`, `parseDisplayItems`, texture cache, wire-format constants (`BINARY_MESH_MAGIC`, `FLAG_*`, `UV_FORMAT_*`) | `@selvajs/visualization/parse`                                              |
    | `LOOKS`, `Look`, `parseColor`, `applyOffset`, `computeCombinedBoundingBox`                                                                                                                            | `@selvajs/visualization/shared` (also re-exported from `/render`)           |
    | `createSolveSession`, `createRequestResponseDriver`, `SolveDriver`, `SolveReporter`, `SolveFn`, `SolveResult`, `createComputeThrottle`, `createSolveMemo`, the `external/storage` helpers             | `@selvajs/visualization/session` (all still re-exported from `@selvajs/ui`) |

  - `GrasshopperResponseProcessor.extractMeshesFromResponse()` is **removed**. It coupled the solve
    client to a renderer, which the new layering forbids. Its `response` and `debug` fields are now
    public, so call the parser directly:

    ```ts
    import { getThreeMeshesFromComputeResponse } from '@selvajs/visualization/parse';

    const meshes = await getThreeMeshesFromComputeResponse(processor.response, { rhino });
    ```

  - `initThree` no longer reaches into the texture cache itself — `render/` must not import `parse/`.
    To keep color maps sharp at grazing angles, wire the new `onMaxAnisotropy` option:

    ```ts
    import { setTextureAnisotropy } from '@selvajs/visualization/parse';

    initThree(canvas, { onMaxAnisotropy: setTextureAnisotropy });
    ```

    Omitted, textures keep three's default anisotropy of 1 — sharpness regresses, nothing breaks.

  - `decodeBase64ToBinary` is now exported from the package root (the binary mesh parser needs it, and
    its forgiving-base64 normalization plus Node pool-slab copy are too subtle to duplicate).

  **Also in this change:** the five largest files were split along the seams they already had, with no
  behavior change. `three-initializer` 1743→407 (`scene-setup/*`, 14 files — the `ThreeViewer` handle,
  the postprocessing pipeline and the runtime appearance setters each became their own module),
  `edges` 874→233 (`edges/{options,extraction,cache,overlay}.ts`), `batch-parser` 1007→466
  (`batch/{metadata,materials,merge,assembly-worker}.ts`), `binary-parser` 713→329
  (`binary/{header,geometry,textures}.ts`), `display-items-parser` 440→77
  (`items/{curves,points,appearance}.ts`), the session's driver split out into
  `session/drivers/{driver,request-response}.ts`, and `SceneManager.svelte` 319→234 (its logic now in
  `scene/`). 425 tests pass.

## 4.8.0-beta.14

## 4.8.0-beta.13

## 4.8.0-beta.12

### Patch Changes

- 12fa352: Fix the admin update banner spinning on "PM2 is restarting the app" after an update that already succeeded.

  The runner finished, the log showed `[DONE] Update complete`, and the new process was serving — but the banner stayed up until the 5-minute deadline and then reported "App did not come back", turning a clean update into a false failure.

  - **Adds `/api/health/ready`, a real readiness probe.** The restart wait had been polling `/api/admin/system/health`, which is a _diagnostic_: it re-runs live integrity checks on every request, including a ping of the default Rhino.Compute server. So it reported non-ok whenever an unrelated dependency was down, and could take ~10s doing it — neither acceptable in a probe something waits on. The new route does the smallest thing that proves real request handling: one read through the data provider, the same call the auth hook makes on every gated request. It touches nothing external, because an unreachable compute server does not make the app unready. Public and unauthenticated (the poller runs it across a restart, when no session exists) and safe to be — the body carries a boolean and a fixed reason string, never provider data. Both probes are exact-match entries in the auth allowlist, so routes added under `/api/health/` later still inherit deny-by-default.
  - **The restart wait no longer requires the readiness probe to go green.** `pollForRestart` only accepted an outcome when the probe returned 200, so a probe that could never succeed meant a finished update could never be confirmed. Readiness is now an accelerator for the premature-online race it was added to close, not a gate: the loop also finishes on the runner's own terminal marker in the log, which is the authority on whether the update completed. A rollback still reports as a rollback; the marker carries the verdict, so the fallback can't flatten every outcome into success.
  - **A degraded (503) `/api/health` counts as reachable.** `/api/health` returns 503 with `status: "degraded"` when a boot check failed, and the poll treated any non-2xx as unreachable — so a degraded-but-serving instance stalled the wait, contradicting the rule the surrounding code already stated, that degraded must not block "online".

## 4.8.0-beta.11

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

## 4.8.0-beta.8

## 4.8.0-beta.7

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

## 4.8.0-beta.6

### Patch Changes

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

## 4.8.0-beta.5

### Patch Changes

- 9f60b66: The definition viewer no longer loads the rhino3dm WASM module, and the dependency is gone from the
  app entirely.

  Curves now arrive pre-tessellated from the plugin, so the 2.5 MB module is never fetched — the
  viewer's first paint gets faster on every solve that renders geometry.

  **A definition solved by an outdated Display component now fails instead of rendering.** Curves
  from a pre-tessellation plugin carry no `points`, and the viewer surfaces an error naming the item
  rather than drawing a scene silently missing its curves. The fix is to open the definition in
  Grasshopper, run Solution → Upgrade obsolete components, and re-save.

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

## 4.8.0-beta.4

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

## 4.8.0-beta.3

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

## 4.8.0-beta.2

### Minor Changes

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

## 4.7.4-beta.1

### Patch Changes

- 105275c: `@selvajs/solve/server` gains `SolveEngine`, a facade over the four primitives a consumer previously
  had to hand-assemble (`createClientCache`, `createDefinitionByteCache`, `createSolveCacheSingleFlight`,
  `runSolvePipeline`) plus the coalesce-key/abort/outcome-mapping glue every app route rewrote by hand.

  ```ts
  import { SolveEngine } from '@selvajs/solve/server';

  const engine = new SolveEngine({ limits }); // the 11-field subset of ComputeLimits it needs

  const outcome = await engine.solve({ server, definitionSource, inputs, values, signal });
  return engine.toWebResponse(outcome); // or toResponse() for a framework-agnostic {status,headers,body}
  ```

  `engine.solve()` accepts raw bytes, a string, a `DefinitionRef`, an already-built `ByteCacheRef` (from
  `engine.definitionRef()`, for a caller that needs the bytes before solving — e.g. schema extraction), or
  a `{ versionId, load }` pair that builds and caches the ref internally. `engine.stats()` aggregates
  client-cache, definition-byte-cache, and coalescing counters in one call.

  `@selvajs/solve/client` gains `createComputeFetchSolveFn`, a ready-made `SolveFn` for a
  `/api/compute`-shaped endpoint: 429 cooldown, session-expiry/redirect detection, non-JSON-response
  guarding, and abort handling at every await point, so a new consumer doesn't have to re-derive them.
  Mesh decoding stays a caller-supplied `meshes: { loadRhino, extract }` hook — the package never imports
  a renderer. Debug console telemetry defaults off; pass `debug: true` to enable it.

  `@selvajs/solve`'s TypeScript target moved ES2020 → ES2022 (matching `@selvajs/server`), enabling
  `Error(message, { cause })`.

  ## `@selvajs/selva`

  Migrated to the new facade: `clientCache.server.ts` + `definitionByteCache.server.ts` +
  `solveCache.server.ts` collapse into one `engine.server.ts` constructing a single app-wide
  `SolveEngine`; `/api/compute`'s hand-written coalesce/abort/outcome-mapping block is replaced by
  `engine.solve()` + `engine.toResponse()` (app policy — auth, DB reads, share tokens, rate limiting,
  metric recording — stays in the route, unchanged); the library page's `onSolve` closure is replaced by
  `createComputeFetchSolveFn(...)`. No public behavior change.

## 4.7.4-beta.0

### Patch Changes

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

- 7751bd0: Extract parsing and rendering into a new `@selvajs/visualization` package.

  `@selvajs/compute` was doing two unrelated jobs: talking to Rhino.Compute, and turning the response
  into Three.js objects. The second job is now its own package with documented layer boundaries
  (`session → scene → render → parse → shared`, depending downward only), so a consumer can build
  their own viewer over it.

  This lands all five layers — `shared/`, `parse/`, `render/`, `scene/` and `session/`.
  **`@selvajs/compute` no longer depends on `three` in any form** (peer dep and dev deps both gone);
  it is now pure solve/data, and `@selvajs/ui` keeps only the Svelte shells plus the design system.

  **Fixed — hiding an object in the viewer now survives a solve.**

  Hiding a mesh in the scene manager and then changing an input brought it straight back: a solve
  discards all scene content and rebuilds it, and hidden state was keyed on the per-instance
  `THREE.Object3D.uuid`, which does not survive that. It is now keyed on the object's Grasshopper
  identity (`sourceComponentId` + `originalIndex`, or a display item's `id`, falling back to
  name+layer for content from older plugin versions), so it survives any number of solves. Hiding is
  also remembered when a definition edit stops producing that geometry — if it comes back, it comes
  back hidden.

  **New in `@selvajs/visualization` — `@selvajs/visualization/scene`:**

  The viewer's object list is no longer trapped in a Svelte component. `createSceneOutliner` answers
  the questions any presentation of a scene has to answer — which children are content rather than
  cameras/lights/grid, how they group by layer, what is hidden, what is selected — with no DOM:

  ```ts
  import { createSceneOutliner } from '@selvajs/visualization/scene';

  const outliner = createSceneOutliner(scene);
  outliner.searchQuery = 'wall';
  outliner.layerGroups(); // Map<layerName, Object3D[]>, search-filtered
  outliner.toggleObject(mesh); // follows a multi-selection
  outliner.select(uuid, { shiftKey, toggleKey });
  ```

  It **reads** the scene and toggles `.visible`; `updateScene` remains the sole owner of scene
  contents. Its mutable state is injectable, so a Svelte host passes `SvelteSet`s and gets reactivity
  without any subscribe/emit machinery:

  ```ts
  createSceneOutliner(scene, { sets: { hidden, selected, collapsed } });
  ```

  Hosts driving their own viewer must call `outliner.applyTo()` after each solve to re-apply hidden
  state to the rebuilt content — `<Viewer>` does this for you.

  `getSceneObjects`, `groupByLayer`, `filterLayerGroups`, `isSceneContent` and the visibility/selection
  state machines are exported individually for consumers that want the parts, not the composition.

  **New in `@selvajs/ui` — `useSolveSession`:**

  The Solve Session moved to `@selvajs/visualization/session` and is now framework-free: its state
  reads through plain getters plus a `subscribe()` seam, so it can drive a headless solve with no
  Svelte in the picture. In a component, use the new binding instead of the raw factory — it
  subscribes once and republishes as rune state, which is what keeps `session.values`/`meshes` live
  in markup:

  ```ts
  import { useSolveSession } from '@selvajs/ui';

  const driver = createRequestResponseDriver(onSolve, () => session, {
  	// `isSolving` lives on the driver, which the session can't observe — republish it.
  	onChange: () => session.notify()
  });
  const session = useSolveSession({ schema, scopeKey, driver });
  ```

  Calling `createSolveSession` directly in a component still compiles and returns correct values, but
  nothing re-renders. `@selvajs/ui` re-exports it (plus `SolveDriver`, `SolveReporter`, `SolveFn`,
  `SolveResult` and the `external/storage` helpers) from its new home, so existing imports from
  `@selvajs/ui` and `@selvajs/ui/external` keep working unchanged.

  **Breaking — `@selvajs/compute`:**

  - **`@selvajs/compute/visualization` is removed entirely.** Everything it exported now lives in
    `@selvajs/visualization`:

    | Was                                                                                                                                                                                                   | Now                                                                         |
    | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
    | `initThree`, `updateScene`, camera, grid, gizmo, edges, labels, measure, render pipeline, materials, up-axis helpers                                                                                  | `@selvajs/visualization/render`                                             |
    | `getThreeMeshesFromComputeResponse`, `parseMeshBatch{,Object,Blob}`, `parseBinaryMeshBatch`, `parseDisplayItems`, texture cache, wire-format constants (`BINARY_MESH_MAGIC`, `FLAG_*`, `UV_FORMAT_*`) | `@selvajs/visualization/parse`                                              |
    | `LOOKS`, `Look`, `parseColor`, `applyOffset`, `computeCombinedBoundingBox`                                                                                                                            | `@selvajs/visualization/shared` (also re-exported from `/render`)           |
    | `createSolveSession`, `createRequestResponseDriver`, `SolveDriver`, `SolveReporter`, `SolveFn`, `SolveResult`, `createComputeThrottle`, `createSolveMemo`, the `external/storage` helpers             | `@selvajs/visualization/session` (all still re-exported from `@selvajs/ui`) |

  - `GrasshopperResponseProcessor.extractMeshesFromResponse()` is **removed**. It coupled the solve
    client to a renderer, which the new layering forbids. Its `response` and `debug` fields are now
    public, so call the parser directly:

    ```ts
    import { getThreeMeshesFromComputeResponse } from '@selvajs/visualization/parse';

    const meshes = await getThreeMeshesFromComputeResponse(processor.response, { rhino });
    ```

  - `initThree` no longer reaches into the texture cache itself — `render/` must not import `parse/`.
    To keep color maps sharp at grazing angles, wire the new `onMaxAnisotropy` option:

    ```ts
    import { setTextureAnisotropy } from '@selvajs/visualization/parse';

    initThree(canvas, { onMaxAnisotropy: setTextureAnisotropy });
    ```

    Omitted, textures keep three's default anisotropy of 1 — sharpness regresses, nothing breaks.

  - `decodeBase64ToBinary` is now exported from the package root (the binary mesh parser needs it, and
    its forgiving-base64 normalization plus Node pool-slab copy are too subtle to duplicate).

  **Also in this change:** the five largest files were split along the seams they already had, with no
  behavior change. `three-initializer` 1743→407 (`scene-setup/*`, 14 files — the `ThreeViewer` handle,
  the postprocessing pipeline and the runtime appearance setters each became their own module),
  `edges` 874→233 (`edges/{options,extraction,cache,overlay}.ts`), `batch-parser` 1007→466
  (`batch/{metadata,materials,merge,assembly-worker}.ts`), `binary-parser` 713→329
  (`binary/{header,geometry,textures}.ts`), `display-items-parser` 440→77
  (`items/{curves,points,appearance}.ts`), the session's driver split out into
  `session/drivers/{driver,request-response}.ts`, and `SceneManager.svelte` 319→234 (its logic now in
  `scene/`). 425 tests pass.

## 4.7.3

### Patch Changes

- 0d503c6: Update `rhino3dm` from 8.17.0 to 8.32.0.

  No API surface used by Selva changed. The upgrade was verified by loading both
  WASM modules side by side and diffing their runtime surfaces: `CommonObject.decode`,
  `Point`, `Line`, `Curve.isPolyline`/`tryGetPolyline`, `getBoundingBox`, and the
  emscripten `delete()`/`isDeleted()` lifecycle are all unchanged. 8.32.0 is a strict
  superset — it adds `BrepLoop`/`BrepTrim` topology classes, SubD iterators,
  `Material.setTexture`, and `Mesh.toThreejsBuffers`, none of which the current
  pipeline uses. The 16 dropped top-level exports are emscripten internals
  (`HEAPU8`, `_malloc`, `ready`) that nothing references.

  Both documented runtime quirks the display-item parser works around still hold in
  8.32.0, so the workarounds stay: `tryGetPolyline` returns the `Polyline` directly
  rather than the `[ok, Polyline]` tuple its type declares, and `getBoundingBox`
  takes no arguments at runtime despite its `.d.ts` signature.

  The package still ships no `exports` field, so plugin-ui's
  `rhino3dm/rhino3dm.wasm?url` Vite asset import keeps resolving; the emitted bundle
  was confirmed byte-identical to the 8.32.0 WASM. One source-breaking type change
  exists but is unused here — `File3dm.add*` methods (`addMesh`, `addCurve`, …) now
  require a second `attributes` argument.

## 4.7.2

### Patch Changes

- 3b787ff: Fix the project settings dialog overflowing the viewport when a project has many
  members, and rework its layout so the added height is used deliberately.

  **The dialog had no height bound.** `Dialog.Content` renders as a grid with
  auto-sized rows and no `max-height`, so the members list grew with the member
  count and pushed the dialog past the top and bottom of the screen — with 60+
  members, the tab bar and the "Add member" button were both unreachable. The
  dialog is now a flex column capped at `calc(100dvh-2rem)`, the tab area has a
  fixed shared height, and only the member list scrolls. Both tabs occupy the same
  box, so switching between them no longer resizes the dialog.

  **Member rows overflowed horizontally.** The avatar, role `<select>`, and remove
  button had no `shrink-0`, so a long display name or an unbroken email string
  stretched the row instead of truncating, pushing the role control off the right
  edge. Those controls now hold their width and the name column absorbs the
  squeeze, so `truncate` applies as intended.

  **Layout rework.** Delete/Cancel/Save moved out of the scrollable General form
  into a pinned footer shared by both tabs, so the actions no longer scroll away
  with the form. The description textarea grew from 2 to 5 rows, and the Visibility
  options are now short labels (Public/Org/Private) with the explanation moved to
  helper text below the select.

  Also fixes a pre-existing bug surfaced by that rework: `ProjectVisibility`
  includes a fourth `platform` variant that the select never offered, so opening a
  platform-visibility project showed a select with no matching option and saving
  silently coerced it to `public`. `platform` is now preserved as a conditional
  option when already set. It stays absent from the list otherwise, since that
  visibility is granted by platform admins rather than chosen here.

## 4.7.1

### Patch Changes

- 650ef18: Fix two live defects in `SupabaseAuthProvider`: disabled users could refresh
  sessions indefinitely, and `last_login_at` never updated.

  **`refreshSession` did not check `disabled`.** `signIn`, `exchangeOAuthCode`, and
  `verifyMagicLink` all reject users flagged `user_metadata.disabled === true`;
  `refreshSession` did not. This was not a latent gap — the session-refresh
  middleware in `hooks.server.ts` calls it on every request where `verifyToken`
  fails, so a disabled user's expired access token was silently swapped for a
  fresh one on the next request, forever. The `revalidateMs` revocation bound on
  `verifyToken` never applied, because that path had already failed by the time
  refresh ran. Disabling a user now takes effect within one access-token lifetime
  on the refresh path. GoTrue already returns the user alongside the session, so
  the check costs no extra round-trip.

  **`touchLastLogin` wrote to the wrong schema.** Engine tables live in the `selva`
  schema, and every client in `data/client.ts` pins `db: { schema: 'selva' }`. The
  auth provider's service-role client was constructed without that option, so it
  resolved `user_profiles` against `public` — where the table does not exist.
  PostgREST returned a relation-not-found error, and the unchecked `await`
  swallowed it, so `last_login_at` silently never updated in any Supabase
  deployment. Table access now goes through a schema-pinned client, and a failed
  stamp is logged rather than discarded. The write stays best-effort and still
  never throws, per the `IAuthProvider.touchLastLogin` contract.

  `this.admin` is deliberately left unpinned: it drives `auth.admin.*`, which is
  GoTrue's own REST surface and unaffected by the PostgREST schema setting.

  `SupabaseAuthProvider.fromEnv` now accepts an optional second `ILogger`
  argument, matching `HeaderAuthProvider.fromEnv`. Purely additive — omitting it
  keeps the previous `NoopLogger` behavior. `@selvajs/selva` passes its
  `lazyLogger` through, so the failure above is actually visible in the app
  rather than swallowed.

## 4.7.0

### Minor Changes

- aa2abf6: Beta release covering the pre-open-source hardening pass and follow-on work across the app stack:

  - **Audit/erasure**: user-deletion erasure now scrubs `audit_events`, `invites`, and redacts embedded emails from surviving `invite.created` payloads; `solve_metrics` is anonymized rather than cascaded.
  - **Logging**: structured logging via Pino with request-ID correlation, replacing ad hoc console logging across the server.
  - **Caching**: durable L2 solve-result cache with a memory backend, client-side result memoization (LRU), warm-client caching per server, backpressure controls, and definition byte caching; response wire-size tracking feeds caching efficiency metrics.
  - **Definitions**: extracted definitions server slice (`@selvajs/server/definitions`) with schema-version-aware extraction/caching and hardened schema-version parsing/error handling.
  - **Tests**: new e2e core-loop tests against a fake compute server, and per-file test isolation to fix flaky mocks.

- 5077fe9: Adding advanced caching
- 21124cb: Ship the `getServerApiKey` implementations on both compute-server stores
  (`SupabaseComputeServerStore`, `LocalComputeServerStore`).

  The method was added to `IComputeServerStore` and both provider sources in the
  same commit as the structured-logging work, but neither provider carried a
  changeset — so the published `@selvajs/supabase-provider@0.14.4-beta.1` and
  `@selvajs/local-provider@0.12.8-beta.1` tarballs (released three days earlier)
  predate it, while `@selvajs/platform@0.15.0-beta.2` now publishes the interface
  requiring it. Against the published providers, `@selvajs/selva` code paths that
  call `store.getServerApiKey(...)` (compute resolve, admin health/status/actions
  routes) fail with a runtime `TypeError`, and consumers fail to typecheck the
  store against the current platform interface. This release publishes provider
  builds that actually carry the method.

- 594b5ad: Adding advanced caching

### Patch Changes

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

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 4.7.0-beta.6

### Minor Changes

- Adding advanced caching

### Patch Changes

- Updated dependencies
  - @selvajs/compute@3.1.0-beta.15

## 4.7.0-beta.5

### Patch Changes

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 4.7.0-beta.4

### Minor Changes

- 21124cb: Ship the `getServerApiKey` implementations on both compute-server stores
  (`SupabaseComputeServerStore`, `LocalComputeServerStore`).

  The method was added to `IComputeServerStore` and both provider sources in the
  same commit as the structured-logging work, but neither provider carried a
  changeset — so the published `@selvajs/supabase-provider@0.14.4-beta.1` and
  `@selvajs/local-provider@0.12.8-beta.1` tarballs (released three days earlier)
  predate it, while `@selvajs/platform@0.15.0-beta.2` now publishes the interface
  requiring it. Against the published providers, `@selvajs/selva` code paths that
  call `store.getServerApiKey(...)` (compute resolve, admin health/status/actions
  routes) fail with a runtime `TypeError`, and consumers fail to typecheck the
  store against the current platform interface. This release publishes provider
  builds that actually carry the method.

### Patch Changes

- Updated dependencies [21124cb]
  - @selvajs/compute@3.1.0-beta.13

## 4.7.0-beta.3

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

## 4.7.0-beta.2

### Minor Changes

- 594b5ad: Adding advanced caching

## 4.6.21-beta.1

### Patch Changes

- 8860c4b: Second-wave reusable utilities extracted from the Selva app into `@selvajs/server` (tracker items E1–E6), each as a new subpath:

  - `@selvajs/server/tokens` — `createTokenCodec({ prefix, secret })`, the HMAC capability-token primitive behind share links and invites (mint 32-byte base64url tokens, HMAC-SHA256 hash at rest, constant-time hash compare, prefix recognition). The factory enforces a ≥32-character secret so a short dev secret can't reach production silently; the app's share-link and invite token modules are now thin env bindings over one codec each.
  - `@selvajs/server/errors` — `SentryErrorReporter`, the `IErrorReporter` implementation backed by a dynamically-imported `@sentry/node` (now an optional peer dependency). Literal move from the app.
  - `@selvajs/server/http` — `safeRedirectTarget` (open-redirect guard), `declaredBodySizeExceeds` (transport-agnostic Content-Length guard; the app maps it to its 413), `applySecurityHeaders` (nosniff / Referrer-Policy / Permissions-Policy / opt-in HSTS; CSP and frame headers deliberately omitted for iframe embedding — cache-control stays app policy), and `createRouteClassifier` (deny-by-default route classification: exact public pages, public prefixes, public APIs, one self-gating prefix, static assets — the app supplies its route values).
  - `@selvajs/server/access` — `createProjectAccessInputBuilder(deps)`, the marshalling layer between an app's providers and platform's pure access rules: it owns the "which rows does each project visibility need" knowledge (`platform`→grants, `private`→member, `org`/`public`→member+orgMember with the cross-org-public skip) plus the zero-I/O `projectAccessInputFromRows` for batched listing pages. Row lookups and flag reads are injected as functions.
  - `@selvajs/server/ops` — channel-aware `parseSemver`/`isNewer` (stable ignores pre-release tails; beta orders `-beta.N` and ranks a stable core above its betas) and the `ReleaseChannel` type.
  - `ComputeRateLimiter` gains `peek(key)` and `clear(key)`, making it usable for failure-counting flows; the app's hand-rolled admin login rate limiter is deleted in favor of a limiter instance from this package.

## 4.6.21-beta.0

### Patch Changes

- 2673995: Extract the definitions server slice into `@selvajs/server/definitions` (embeddable-server-layer K4) and implement the ADR 0005 schema-versioning story:

  - **`@selvajs/server/definitions`** — new subpath exporting `DefinitionService` (write orchestration across data + storage), `fetchSchemaFromCompute` / `SchemaExtractionError` (the upload validate-and-cache gate), `assertSupportedSchemaVersion` (rejects schemas authored with a newer plugin than the app supports), and `createDefinitionLoader` (the render loader, all wiring injected via `DefinitionLoaderDeps`). The loader treats a stored schema as a disposable cache: used only when its `schemaVersion` matches the app's `UI_SCHEMA_VERSION`, otherwise re-extracted from compute (which runs the C# migrator) and persisted back best-effort.
  - Fixed a latent bug in schema extraction: shallow `camelcaseKeys` is a no-op on arrays, so the PascalCase `Schemas` wrapper key from compute was never normalized; each wrapper element is now camelcased individually.
  - **`@selvajs/supabase-provider`** — new migration adding a `schema_version` GENERATED column on `definition_versions` (derived from `schema->>'schemaVersion'`, ops/diagnostics only).
  - **`@selvajs/selva`** — `DefinitionService`, `schemaExtraction.server`, and `loadForRender.server` are now thin bindings over `@selvajs/server/definitions`.

- 2673995: Extract the configurable provider wiring into `@selvajs/server/providers` (embeddable-server-layer K5):

  - **`createSelvaProviders(env, options)`** — the reusable core of the app's composition root: env-driven provider selection (`SELVA_AUTH_PROVIDER` / `SELVA_DATA_PROVIDER` / `SELVA_STORAGE_PROVIDER`) over a caller-supplied `ProviderRegistry` of `fromEnv`-style factories, the external `selva.config.js` override (pass `configPath`), lazy memoized instantiation (nothing touches provider secrets at import/build time), flags (`SELVA_FLAG_*`, compile-time-exhaustive over `SelvaFlags`), branding with defaults, tenancy parsing, and the solve-metrics duck-type pick. Provider implementations are NOT bundled — the registry keeps this package free of dependencies on `@selvajs/local-provider` / `@selvajs/supabase-provider`.
  - **`@selvajs/selva`** — `providers.server.ts` is now the app's composition root only: the bundled-provider registry, service singletons, and Sentry/process-hook error reporting; all wiring logic delegates to the package runtime.
  - The shared `readBool`/`readPositiveInt` env parsers now warn with a `[selva]` prefix (previously `[computeLimits]`), since they serve provider flags too.

## 4.6.20

### Patch Changes

- d3f57e2: Two data-hygiene fixes for user lists. Header-auth now mirrors email and display name from the proxy headers on every visit instead of writing them once — an IdP rename, or a corrected proxy config that used to forward the wrong claim (e.g. the OIDC `sub` as the display name), heals the stored allowlist row on the user's next login. Deleting a user now also soft-deletes their org memberships in the local data provider (Supabase already gets this via FK cascade), so the team roster no longer accumulates orphaned rows that render as bare user IDs.

## 4.6.19

### Patch Changes

- 19754b9: Show real names instead of raw user IDs for header-auth users in the admin and team user lists. Allowlisted users who have not signed in yet have no materialized email, so every list fell back to their UUID; the auth provider now exposes the allowlisted UPN (the address the admin typed) as the email until the real one arrives from the proxy headers on first login, and both lists now surface the IdP display name (`SELVA-DisplayName`) when the user has not set a profile name. Also fixes the admin users page doing a `getOrgMember` round-trip per user on every load — memberships are now fetched as one listing (drained across pages, so orgs beyond 200 members no longer render users as permissionless, which the permission-toggle UI could have turned into an accidental permission wipe).

## 4.6.18

### Patch Changes

- 6d4a66d: Surface session expiry as a clear, actionable error instead of a silent failure. Sessions are capped at 8 hours, so a compute page left open outlives its `admin_session` cookie — the next solve POST then went out unauthenticated and failed with an empty response and a bare "Compute error" (or a raw `SyntaxError` when a proxy replaced the body). The API 401 from the auth hook now says "Your session has expired. Sign in again to continue.", which every fetch call site that displays the response message picks up. The compute solve path additionally detects expiry without relying on the response body (an SSO proxy such as Azure App Proxy can strip it): a 401 or a redirect to `/login` tells the user to sign in again in a new tab and re-run — preserving their input state on the page — the generic fallback now names the HTTP status, and a non-JSON body on a 200 reports an invalid server response instead of the parse exception.

## 4.6.17

### Patch Changes

- 6edd345: Dynamic value list selections now actually reach Rhino.Compute. The solve route's input transform delegates to `processInput`, which has no `dynamicValueList` handler — the input fell to the Geometry fallback with a null default and `TreeBuilder.fromInputParams` silently dropped it, so the definition always solved on the param's own server-side fallback (wired seed option or empty string) regardless of what the user picked. Empty fallbacks cascaded as null geometry into downstream components ("Object reference not set" on e.g. Bounding Rectangle) and nulled every output beyond them. `dynamicValueList` now maps to the ValueList wire contract, matching the plugin's `GetDynamicValueListParameter` (`TypeName = "ValueList"`), so the selection rides the solve request like any static value list. Also restores array defaults (multi-select/checklist values) that `processInput` drops as malformed, which would have omitted those inputs the same way.

## 4.6.16

### Patch Changes

- 35817e4: Add a network throughput test to /admin/system (instance admins). Upload and download tests transfer incompressible random data between the browser and the server through the full transport path (reverse proxy, SSO tunnels such as Azure App Proxy), measuring real transfer speed per direction — the ceiling any large solve payload is subject to. Backed by a new `/admin/api/system/throughput` endpoint (streamed download up to 64 MB, stream-counted upload up to 128 MB, memory-flat). Complements the env-flag-gated `/api/diag/throughput` curl probe with a UI that works behind SSO proxies where curl cannot authenticate. Also adds a response-whales log line naming the outputs that dominate large solve results.

## 4.6.15

### Patch Changes

- 0815369: Diagnostic logging for the dynamic value list memory investigation: large options-payload parses log size, option count and duration (should fire once per distinct solve result — a storm means memoization is defeated); every system auto-pick on a value list logs itself so a reconciliation loop is visible as a numbered sequence; and the browser solve line includes a JS heap watermark (Chrome) so a retention leak shows as a monotonic climb across a session.

## 4.6.14

### Patch Changes

- 739b1cd: Move the solve-request values projection into the solve session itself. The session merges solve outputs into the same values map that inputs live in (so widgets like dynamic value lists can read them), and previously dispatched the whole map to the transport — the Selva app filtered it back down in its own onSolve, but any other app built on `@selvajs/ui` would unknowingly re-upload multi-MB output payloads (a measured 6.4 MB options list) on every solve. `dispatch()` now projects values down to schema-input ids before calling the driver, so every transport — HTTP, WebSocket, or custom — gets input-only values by contract, and the app-level filter is removed as redundant.

## 4.6.13

### Patch Changes

- c7f2cbe: Republish to pick up `@selvajs/ui` 4.12.1: dynamic value list inputs now fall back to the first available option when no selection was ever made, preventing empty-selection solves from cascading null-data errors through definitions and caching geometry-less results.

## 4.6.12

### Patch Changes

- 1911353: Measure response gzip as its own timing phase. Compression now runs before the Server-Timing snapshot and is reported as `gzip` (header + browser log + server debug log), so its cost no longer silently inflates the browser's network-latency estimate.
- 1911353: Add a result-health line to the browser solve log: how many schema outputs came back populated, which are empty (by nickname), and the solve's Grasshopper error/warning counts with the first error inline. An abnormally fast solve that returns no geometry — e.g. a stale dynamic value list selection killing the heavy branch — is now diagnosable from the console instead of appearing as an unexplained empty viewer.

## 4.6.11

### Patch Changes

- 61d6055: Stop re-uploading solve outputs in the solve request. The solve session merges result outputs (e.g. dynamic value list option payloads, which can be several MB) back into the same values map that inputs live in; the library runner previously snapshotted that whole map into the POST body on every solve. The server only ever reads input-keyed values, so the output entries were dead weight — a measured 6.4 MB per solve on a definition with a large computed value list. The runner now sends only values keyed by schema input ids, shrinking such requests from megabytes back to kilobytes.

## 4.6.10

### Patch Changes

- a7d3728: Fix truncated `/api/compute` responses surfacing as `Unterminated string in JSON` in the browser. Solve responses are now gzipped in one buffered pass and sent with an explicit `Content-Length` (instead of a streamed `CompressionStream` body with no length), so a connection cut mid-transfer — e.g. a proxy/tunnel timeout on a multi-minute large download — fails as a hard network error the client can detect and retry, rather than resolving with a partial body that `JSON.parse` rejects. Buffered compression costs only a few hundred ms on a ~40 MB payload, negligible next to the transfer time it protects.
- a7d3728: Request-whale log entries now show the input's nickname and param type instead of its GUID. Also replace a literal NUL byte in the compute client cache-key separator with the `�` escape — same key semantics, but the file is no longer treated as binary by git/grep.

## 4.6.9

### Patch Changes

- 607d1bc: Name the inputs responsible for heavy solve requests: when the `values` payload exceeds 256 KB, the browser log lists the three largest inputs by name and size, so an embedded geometry/file value paying the slow uplink on every solve is identified directly. Also replace the opaque "Failed to fetch" on solve requests killed by an SSO proxy session expiry (302-to-IdP blocked by CORS) with an actionable "reload the page to sign in again" error.

## 4.6.8

### Patch Changes

- cf5e5c5: Log the solve request payload size (total and the `values` share) in the browser compute timing line. A large request body — e.g. a geometry or file input embedded in `values` — pays the same slow uplink as the result download and previously surfaced only as an unexplained slow `body` prep mark on the server.

## 4.6.7

### Patch Changes

- 852a9df: Break the solve route's pre-solve "load" phase into named sub-steps (body parse, share-token resolve, definition/project/version DB reads, access check, blob fetch, compute-server resolve, schema backfill, client init). Each step's duration is exposed as a `p_*` entry on the `Server-Timing` header and printed as a `prep:` line in the browser solve log, so an intermittent multi-second load spike names the exact step responsible instead of one opaque number. Cache verdicts (Selva response-cache hit, definition re-upload) are also surfaced on `Server-Timing` and printed browser-side, so the full solve diagnosis works without server log access.

## 4.6.6

### Patch Changes

- cda6b34: Gzip `/api/compute` solve responses when the client accepts it. Solve results are large geometry JSON and were previously sent uncompressed; the response is now streamed through gzip (with `Vary: Accept-Encoding`, skipped for clients without gzip support), typically shrinking the payload several-fold — a near-proportional download speedup on byte-throttled links such as reverse-proxy tunnels. With `SELVA_FLAG_COMPUTE_DEBUG` the server logs the compression ratio per solve, and warns when a fronting proxy strips `Accept-Encoding` (making end-to-end compression impossible). Also includes the debug-gated `/api/diag/throughput` endpoint for isolating slow transport segments.

## 4.6.5

### Patch Changes

- 0f976c9: Add a debug-gated `/api/diag/throughput` endpoint (requires `SELVA_FLAG_COMPUTE_DEBUG` + a logged-in user) that streams incompressible random bytes through the same transport stack as solve responses. Measuring its MB/s from different vantage points (localhost against Node directly, through the reverse proxy, from the client) isolates which segment makes large solve downloads slow — app, proxy, or network.

## 4.6.4

### Patch Changes

- 6d8a97d: Extend compute timing logs to cover every network leg. The `Server-Timing` header now includes the compute server's own decode/solve/encode plus a derived `compute_link` segment — the traffic + queue time between the Selva server and Rhino.Compute, previously hidden inside the solve wall time. The browser log adds two cross-check lines: the compute-server split, and a network-stack view from the Resource Timing API showing actual bytes on the wire and whether the response was compressed in transit — confirming whether a long download is genuine transfer time.

## 4.6.3

### Patch Changes

- 7163966: Add full per-phase compute timing to pinpoint where solve latency goes. The per-solve `[Compute/browser]` log now breaks the round-trip into: network (request-send + latency), server (via a new `Server-Timing` response header — load / tree / solve / serialize sub-phases), download (payload transmission with size and effective MB/s), JSON decode, rhino3dm init, mesh extraction, and output mapping. This lets a "16s solve with cached compute" be attributed precisely — e.g. large-payload download vs. server serialization vs. mesh decode — instead of being a single opaque number. The server route also sets `Server-Timing` on every `/api/compute` response so the frontend can separate server work from network transfer without enabling server-side debug logging.

## 4.6.2

### Patch Changes

- 65176f7: Add per-segment compute timing logs. The browser now logs a concise round-trip + parse breakdown per solve (always on), and `SELVA_FLAG_COMPUTE_DEBUG` now also emits a `[Compute/server]` line timing the server-side phases the solve metric excludes (definition load, input tree build, response serialization). Together with the existing Rhino.Compute and cache logs, these let you decompose end-to-end solve latency across browser, Selva server, and compute server.

## 4.6.1

### Patch Changes

- 639c796: Patch release

## 4.6.0

### Minor Changes

- 2173bef: Organization assets & branding. Admins can now upload and manage per-org assets (including a logo) from the admin area, backed by a new asset-upload flow and org asset service. Served files are classified and gated by visibility/access-control checks on the `/api/files` route, and the owning org's logo is forwarded to the viewer as a branding watermark.
- 2173bef: Run or preview any historical definition version. The versioning tab's "Run" action can now open the runner against an arbitrary version — not just the live/draft channel pointer — via a `?version=` param, and the compute route accepts a matching `versionId`. Explicit-version runs are editor-only and never accessible through share tokens, and the runner shows a "vN preview" badge.

### Patch Changes

- 2173bef: Fix Supabase local port configuration and wire the solve-metric sink into the server test setup.

## 4.6.0-beta.2

### Patch Changes

- New beta release

## 4.6.0-beta.1

### Patch Changes

- 7a41015: New beta release

## 4.6.0-beta.0

### Minor Changes

- c7fd212: Add an admin-selectable **release channel** so instances can opt into beta builds and revert to stable.
  - **Admin → System → Release channel**: instance admins (`manage_updates`) choose **Stable** (npm `latest`) or **Beta** (npm `beta` dist-tag). The choice persists to `selva-channel.json` in the deployment dir so both the app and the update runner read it; absent/invalid ⇒ Stable (the historic default).
  - **Switch-only**: changing the channel doesn't update anything — the operator then runs **Application Update**, which installs `@selvajs/{cli,selva}` pinned to the chosen channel's dist-tag.
  - **Beta → Stable revert** works the same way and correctly downgrades: the update runner now `npm install`s the channel-tagged version instead of `npm update` (which can only move forward), so reverting from a beta lands on the older stable release. The existing health-probe + rollback still guards a bad install.
  - The update-availability check and badge on **Admin → System** now reflect the selected channel (beta-aware semver ordering surfaces `beta.1 → beta.2` and beta→stable promotions; stable-channel behavior is unchanged).

- 8a238c4: Surface more compute server info and make upload/solve limits visible and legible.
  - **Admin → Compute**: each reachable server now shows live **active children** (read passively — never spawns children, so an idle pool reads as 0) and **idle time** (seconds since the last child request), alongside the existing version/plugin tiles.
  - **Admin → System**: new read-only panel listing the resolved compute/upload limits (max solve duration, rate limits, file-size caps, request/response byte caps, remote-definition fetch limits, cache TTL) so operators can see what's enforced without reading `.env`.
  - **Definition upload**: oversized `.gh` uploads now fail with a clear "file too large" message. A new pre-read body-size guard returns the app's JSON error envelope instead of letting an opaque non-JSON 413 from adapter-node/proxy surface as a misleading "Compute server error".
  - **Fix**: server-side env-driven config (`MAX_SOLVE_DURATION_MS`, rate-limit, file-size caps, `BOOTSTRAP_INSTANCE_ADMIN_EMAIL`, `ALLOW_INSECURE_COOKIES`) now reads via SvelteKit's `$env/dynamic/private` instead of bare `process.env`. Under `vite dev`, Vite never mirrors `.env` into `process.env`, so every `.env` override was silently ignored in development and the hard-coded defaults were used regardless. An ESLint rule (`no-restricted-properties`) now warns on bare `process.env` in selva server code to prevent regressions; legit OS-level reads (`NODE_ENV`/`PATH`/`HOME`) opt out with a documented inline disable.
  - **Admin → System**: the "Compute rate limit" row now lists both env keys that drive it (`COMPUTE_RATE_LIMIT_MAX` and `COMPUTE_RATE_LIMIT_WINDOW_MS`) — previously the window var was invisible, so operators couldn't tell how to change the "/ 1.7 min" window.

## 4.5.1

### Patch Changes

- 33ac5e0: Fix `redirect()` (and other SvelteKit control-flow throws) surfacing as an "[Unhandled error]" 500 instead of redirecting. The monorepo resolved `@sveltejs/kit` against two Vite majors, splitting it into multiple module instances and breaking SvelteKit's `instanceof Redirect`/`HttpError` checks. The shared Vite config now dedupes `@sveltejs/kit`, `svelte`, and `vite` to a single physical copy.

## 4.5.0

### Minor Changes

- fed3a9e: Capture per-solve timing and outcome telemetry.
  - **platform**: new pluggable `ISolveMetricSink` provider (`SelvaConfig.solveMetrics`, defaults to `NoopSolveMetricSink`). A `SolveMetric` records the solve's wall-clock `durationMs`, `ok`, a `failureKind` (`timeout` | `client_abort` | `rate_limited` | `share_cap` | `too_large` | `compute_error` | `ok`), Grasshopper `errorCount`/`warningCount`, and attribution: `definitionId` + `versionId` (so timings compare across definition versions), `orgId`, and `channel`. Adds the `runSolveMetricSinkConformance` testing suite.
  - **supabase-provider**: `SupabaseSolveMetricSink` persists every solve to the new `selva.solve_metrics` table (with the triggering user in `actor_id`). Exposed off `SupabaseDataProvider` so it wires automatically when the Supabase data provider is selected. Includes the migration and a conformance test.
  - **selva**: the compute route now records one metric per solve attempt — including attempts rejected before the solve runs (rate limit, share-link cap) — and distinguishes a genuine solve timeout from a client disconnect. A successful solve of a local definition also bumps that definition's `solveCount` (the "N runs" stat shown on definition cards/lists), which was previously never incremented.

## 4.4.0

### Minor Changes

- 8039673: Harden and extend the compute server. SSRF protection on compute requests is
  substantially stronger: URL validation now rejects a wider range of internal,
  loopback, and metadata-endpoint targets before any outbound fetch. Compute
  request/response limits were updated, the `/api/compute` route was simplified,
  and file-import now accepts URLs with improved error handling. The
  WebSocket solve driver gained richer logging and dynamic asset loading, and
  display handling supports non-mesh display items and preview geometry.

## 4.3.5

### Patch Changes

- a52aed3: Fix premature "back online" verdict after an admin update. The update poller declared the app online as soon as `/api/health` reported a fresh `instanceId`, but that lightweight endpoint answers a beat before the app can serve real routes through the proxy — so an immediate health-check click could race a 502. The poller now additionally requires the heavier `/admin/api/system/health` route to answer 200 before reporting "back online" (gated on HTTP reachability, not its verdict, so a degraded-but-up instance still counts as online).

## 4.3.4

### Patch Changes

- a315803: Admin dashboard: show the installed `@selvajs/selva` version instead of the Selva repo's git commit.

  The General admin page had a "Web app build" card populated from build-time `__GIT_*__` constants — i.e. the last commit of the Selva monorepo when the package was published, not anything the operator controls. On an npm deployment that showed confusing values like "Merge pull request #82…". Replaced it with an "Installed version" card sourced from the deployment's own `@selvajs/selva` package version, and removed the now-dead git-info plumbing (vite `define`, `app.d.ts` globals, eslint globals).

## 4.3.3

### Patch Changes

- e9579b9: Admin updater: npm-only, with an "update available" indicator.
  - The admin update runner no longer reports "online" before the new process is actually serving. `/api/health` now returns a per-boot `instanceId`; the post-restart poller waits for it to change, which reliably distinguishes a fresh process (the old git-commit fingerprint was always null under npm, so the poller fell back to a race that latched onto the dying old process — a reload then hit a 503).
  - Removed the git/`scripts/update.sh` self-update path from the admin endpoint. Deployments update via npm (`npm update @selvajs/*`) exclusively; the dead `commit` field is gone from `/api/health`.
  - The System page now checks the npm registry on load and shows an "update available — vX → vY" badge when a newer `@selvajs/selva` is published. Degrades silently if the registry is unreachable.

## 4.3.2

### Patch Changes

- 448e52e: Fix: the admin update runner no longer reports "online" before the new process is actually serving.

  The post-restart poller keyed on a git commit hash from `/api/health` to detect the new process. In npm-mode deployments there's no git repo, so the hash was `null` on both old and new processes — the check fell back to "two successful health checks = online", which the still-running old process satisfied moments before PM2 killed it. Result: the UI declared success (without a version transition), but a reload hit a 503 until the new process finished booting. `/api/health` now returns a per-boot `instanceId` (and the installed `version`); the poller waits for the `instanceId` to change, which works in every deployment shape and correctly distinguishes a fresh process — including same-version rollbacks/reinstalls.

## 4.3.1

### Patch Changes

- 88660fa: Fix: extract a definition's schema on the compute server the upload selects, not the org/global default.

  `POST /api/compute/schema` resolved a server without a definition pin, so the pre-upload schema preview always ran on the org default → global default. If the upload dialog selected a non-default server, the schema was extracted on a different server than the one that later solves the definition — masking server-specific differences (e.g. block-instance support in the VektorNode Compute fork). The endpoint now accepts a `computeServerId` query param and threads it as the resolution pin, mirroring `POST /api/definitions`. The Add Definition dialog sends the selected server and re-validates when that selection changes.

## 4.3.0

### Minor Changes

- 7db97cb: Raise the `/api/compute` request body cap to fit `file` widget uploads. A file input embeds its geometry as base64 inside `values`, inflating the raw bytes by ~4/3, so a worst-case body for the 150 MB client file cap is ~200 MB. `COMPUTE_REQUEST_MAX_BYTES` now defaults to 210 MB (was 5 MB), and the `BODY_SIZE_LIMIT` guidance in `.env.example` is updated to `210M` to stay above it. Both remain overridable via env.

## 4.2.1

### Patch Changes

- 4b2fa03: Fix production build crashing when runtime secrets are absent.

  Provider wiring in `providers.server.ts` previously instantiated auth/data/storage
  providers at module-import time, which calls `*.fromEnv()` and validates required
  secrets (e.g. `SELVA_HMAC_KEY`). Because `vite build` loads the SSR bundle, this made
  **building** the app require a full runtime environment — CI builds without those vars
  crashed with `Missing required env var: SELVA_HMAC_KEY`.

  Provider instantiation is now lazy and memoized via `resolveProviders()`: it runs on the
  first request rather than at import. Importing the module is side-effect free, so builds
  no longer need deployment secrets. Internal value exports (`tenancy`, `branding`,
  `flags`, `definitionService`) became accessor functions (`getTenancy()`, `getBranding()`,
  `flag()`, `getDefinitionService()`); the `providers` export is kept as a lazy proxy for
  backward compatibility.

## 4.0.0

### Minor Changes

- 9ded581: Cache each definition version's compute-extracted UI schema on the version row, and make schema extraction a hard upload gate.

  `DefinitionVersion` gains optional `schema` + `schemaExtractedAt`, and `IDefinitionStore` gains `setVersionSchema`. On upload, the schema is now extracted and validated against Rhino.Compute **before** any blob or version row is written — a compute outage or a definition with no valid `Schema` output rejects the upload (503 / 422) with nothing persisted. The render path reads the cached schema instead of re-fetching it from compute on every load, falling back to a live fetch (plus a temporary solve-time backfill) for versions uploaded before this change.

  `@selvajs/platform` now re-exports the `UISchema` type from `@selvajs/schemas` (types-only dependency). The Supabase provider adds a `0002` migration creating `definition_versions.schema` / `schema_extracted_at` (and the previously-missing `change_note`) columns.

## 3.0.0

### Patch Changes

- 3e5ebe3: Prep the render path for server-resolved `bound` inputs.

  Extracted the `library/[guid]` render path into a reusable `loadDefinitionForRender` helper so the bound-input solve path has a single home. The boot-time integrity check now fires on the first request instead of at module load, so test files importing the route-classification helpers no longer trip provider lookups before their fakes are wired.

- 3e5ebe3: Remove the temporary forward-auth debug instrumentation from the login flow now that header-auth deployments have stabilized.

  Removed the `/login` miss header dump in the SvelteKit hook layer and the original debug `Debug: request headers` block. The login page now distinguishes "proxy forwarded no identity headers" from "headers arrived but the user isn't allowlisted", and shows a redacted request-header snapshot in both forward-auth failure cases as a stabilization aid.

## 2.0.11

### Patch Changes

- ac63500: Add temporary debug logging of incoming request headers to diagnose forward-auth header forwarding on fresh deployments.
  - `@selvajs/header-auth-provider`: `identifyFromHeaders` now logs every header received whenever identification fails (no UPN, disabled entry, or UPN not in the allowlist). Logs are tagged `[HeaderAuth][debug]` for easy grepping and run per-request, not once per process, so operators can compare attempts back-to-back. Exports two helpers — `dumpHeaders(headers)` and `snapshotHeaders(headers)` — so callers can reuse the same format.
  - `@selvajs/selva`: the SvelteKit hook layer dumps full request headers on every `/login` miss under proxy-auth, and `/login` itself now renders a collapsible `Debug: request headers` block listing every header name and value when `hasProxyAuth` is true. This lets operators verify forward-auth wiring without server log access.
  - `@selvajs/platform`: `IProxyAuth.hasNoIdentityHeaders` and `IProxyAuth.configuredHeaderNames` are no longer optional. The only implementer (`HeaderAuthProvider`) already supplied both, and making them required removes the `?.` fallbacks at the hook layer.

  These are intentionally noisy and intended to be removed once header-auth deployments stabilize. Search the codebase for `[HeaderAuth][debug]` and `DEBUG (temporary, remove after deployment stabilizes)` to find every site.

## 2.0.10

### Patch Changes

- 48c6886: Improve forward-auth diagnostics on the login page.
  - If a user is already authenticated (cookie session OR forward-auth headers) when they land on `/login`, they're now redirected to `?redirectTo=` or `/library` instead of seeing the confusing "your proxy didn't forward the identity headers" fallback message that was rendered even when forward-auth was working correctly.
  - The header-auth provider now emits a one-shot `[HeaderAuth]` warning on the first request that arrives with none of the configured `SELVA-*` identity headers, naming the expected headers and pointing operators at the README. A second one-shot warning fires when `/login` is hit and proxy identification fails, distinguishing "no headers arrived at all" (proxy bypassed or misconfigured) from "headers arrived but UPN missing or user not allowlisted". Throttled per-process so anonymous traffic doesn't spam the logs.

- 74252bd: Skip the header-auth bootstrap-wiring (and its stale-provider warning) when the configured auth provider doesn't expose `proxyAuth`. Previously, deployments using `LocalAuthProvider` or `SupabaseAuthProvider` that also set `BOOTSTRAP_INSTANCE_ADMIN_EMAIL` would see a misleading `[selva] BOOTSTRAP_INSTANCE_ADMIN_EMAIL is set but the installed @selvajs/header-auth-provider does not expose setBootstrapAllowlistPolicy…` warning on boot, even though the env var is correctly consumed by the OAuth/password bootstrap path. The warning is now only emitted when the active provider is actually a proxy-style auth provider that's out of date.

## 2.0.9

### Patch Changes

- **Gate Platform projects behind `SELVA_FLAG_ENABLE_PLATFORM_PROJECTS`.** The admin → Projects surface — instance-admin-owned projects granted to orgs or individual users — is now opt-in like the other platform flags, off by default. When off, the nav entry is hidden, the routes 404, the admin API rejects, platform-visibility projects are filtered out of every list, and the access rules treat them as inaccessible (instance_admin included). Existing rows are preserved; flipping the flag back on restores access.
  - `selva create` lists the new flag in the platform-flags multiselect, alongside `ALLOW_ORG_CREATION`, `ENABLE_SHARING`, etc.
  - `.env.example` documents the flag in the `PLATFORM FEATURE FLAGS` block.
  - Rule layer: `ProjectAccessInput` and `DefinitionAccessInput` carry a new `enablePlatformProjects` boolean. Off short-circuits every `canView` / `canSolve` / `canEdit` / `canManage` / `canEditProjectSettings` / `canEditDefinition` call against a platform-visibility project to `false` — single source of truth, so route and listing code can't drift.

  Existing deployments that want the feature: set `SELVA_FLAG_ENABLE_PLATFORM_PROJECTS=true` in `.env` and restart.

## 2.0.8

### Patch Changes

- **Fix admin "Run Update" leaving the app offline.** The bash script driving the npm-mode update was being killed by PM2's tree-kill when it called `pm2 stop selva-compute` — Node's `{ detached: true }` only creates a new session/process group but does not change the parent-child relationship that tree-kill walks. Result: bash died right after stopping the app, `npm update` and `pm2 start` never ran, and the site stayed down until someone SSH'd in.

  The runner is now daemonized via `setsid bash … &` + `disown` + immediate launcher exit, so its PPID becomes 1 (init) before it does anything destructive. Tree-kill can no longer reach it.

  Additional hardening to the same code path:
  - **Pre-flight version check.** `npm view @selvajs/selva version` runs before any stop/install/start cycle. If the deployment is already on the latest version, the script exits clean without taking the app down.
  - **EXIT-trap safety net.** On any exit path (clean, crash, kill, npm hang) the runner checks `pm2 jlist` and, if selva-compute isn't reporting `online`, unconditionally starts it from `ecosystem.config.cjs`. The app should never stay dark after the runner exits.
  - **Start from ecosystem.config.cjs**, not `pm2 start selva-compute` by name — the latter fails when `pm2 update` has wiped the in-memory process list.
  - **PORT is read from `.env`** for the health probe, matching `scripts/update.sh` behavior.
  - **Frontend poll window** extended from 90s to 5min — npm update + pm2 cold start on slow VPS instances legitimately exceeds 90s.

## 2.0.7

### Patch Changes

- Fix admin Update aborting mid-flight right after `pm2 stop`, leaving selva-compute permanently stopped.

  The tee'd-log wrapper introduced in 2.0.5 didn't survive the SIGPIPE cascade that fires when `pm2 stop selva-compute` succeeds. Cascade was: pm2 kills selva-compute → the pipe between `tee` and the parent process breaks → `tee` gets SIGPIPE on its next stdout write and dies → bash's next write goes to the now-dead tee subprocess → bash gets SIGPIPE and exits. Net result: the script wrote `pm2 stop` output to the log file, then nothing — never reached `npm update` or `pm2 start`, leaving the deployment with selva-compute stopped and no clue from the UI (SSE was dead, log file truncated at the stop step).

  Fix: `tee --output-error=warn-nopipe` keeps tee alive when its stdout pipe breaks (file writes continue), `trap '' PIPE` makes bash ignore SIGPIPE, and `2>/dev/null` silences tee's now-irrelevant warning. The script now runs to completion regardless of whether the SSE consumer is still alive — which is exactly the property the log-file mechanism needs to be useful.

  Operators on 2.0.6 whose admin Update click left selva-compute stopped can recover with `./node_modules/.bin/pm2 start selva-compute --update-env`.

## 2.0.6

### Patch Changes

- Fix `pm2: command not found` in the admin Update endpoint when no global pm2 is installed.

  The endpoint spawned the update bash script with `PATH: process.env.PATH`, which on most servers doesn't include the deployment's `node_modules/.bin`. As soon as a host removed its global pm2 (recommended after 2.0.5 to prevent daemon/CLI version skew), every admin Update click failed at `pm2 stop` with "command not found" — silently leaving the running process untouched and exiting `[FATAL]` at `pm2 start`.

  Fix: prepend `${plan.cwd}/node_modules/.bin` to the spawned script's PATH so it resolves to the project-local pm2, mirroring the local-only resolution in `@selvajs/cli`'s `pm2Bin()`. The deployment now uses one consistent pm2 from every entry point — interactive shell, `selva start`, and the admin endpoint.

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

### Patch Changes

- **Fix: header-auth and OAuth deployments now seed a default org on first admin login.** Previously only the `/setup` password flow created the single-tenant default Organization + Project, so deployments using header-auth or OAuth callback landed without an org. Without an org, `actingOrgId` resolved to `undefined` and any org-scoped permissions (`manage_projects`, `manage_definitions`) assigned in the admin UI were silently dropped instead of persisted.

  The seed now runs inside `bootstrapUserSession`, self-heals existing deployments that are missing their org, and no-ops once an org exists.

## 2.0.3

## 2.0.2

### Patch Changes

- f49433c: **Env-driven provider wiring.** New deployments no longer ship a `selva.config.js` — provider selection moved into the runtime, driven by `SELVA_AUTH_PROVIDER` / `SELVA_DATA_PROVIDER` / `SELVA_STORAGE_PROVIDER` in `.env`. Provider implementations remain bundled into `@selvajs/selva`; the only operator-facing files are `.env` and `ecosystem.config.cjs`.
  - `selva create` writes `.env` + `ecosystem.config.cjs` + `package.json`. The deployment `package.json` now lists only `@selvajs/cli`, `@selvajs/selva`, and `pm2`.
  - `selva migrate` detects existing deployments and (a) drops the now-bundled provider packages from `package.json`, (b) backs up and deletes any stale `selva.config.js`, and (c) rewrites `ecosystem.config.cjs` if it still points at `@selvajs/runtime`.
  - `selva doctor` checks for layout drift across all three of the above.
  - The escape hatch for custom providers is still `SELVA_CONFIG_PATH`: set it to a `.js` file exporting a `defineConfig()` result.

  Existing deployments: run `selva migrate` after updating. The CLI prints the full set of changes before applying them and saves `.bak` files for every file it touches.

## 2.0.1

## 2.0.0

### Minor Changes

- 9cd112b: **v2.0.0 — consolidation release.** All four published packages now share one version, locked in fixed mode.
  - **CLI renamed:** `@selvajs/create` → `@selvajs/cli` (same bins, same behavior, more accurate name).
  - **Providers internalized:** `@selvajs/platform`, `@selvajs/local-provider`, `@selvajs/supabase-provider`, and `@selvajs/header-auth-provider` are no longer published. Their code is bundled into `@selvajs/selva`'s build artifact at compile time.
  - **Operator install simplified:** the only packages you install are `@selvajs/selva` (the app) and `@selvajs/cli` (the tool). Everything else is implementation detail.
  - **External UI consumers:** `@selvajs/ui` still publishes alongside `@selvajs/schemas` as a peer dependency for repos that consume the component library directly.

  See [`docs/Hotfix-CLI-Runtime.md`](https://github.com/VektorNode/selva/blob/main/docs/Hotfix-CLI-Runtime.md#migrating-an-existing-deployment-from-selvajscreate) for the one-time migration step on existing deployments.

## 0.10.0

### Minor Changes

- # 0.10.0

  A broad release covering platform foundations, a new drawing/PDF pipeline, unified drag-and-drop, schema-source-of-truth work, and a new forward-auth provider. Web apps and `@selvajs/ui` are aligned at 0.10.0; library packages move to the next minor in their respective tracks. The Grasshopper plugin ships as 0.10.0 (beta tag dropped).

  ## Apps & UI (`@selvajs/plugin-ui`, `@selvajs/selva`, `@selvajs/ui`)

  ### Plugin-UI
  - Unified drag-and-drop on `svelte-dnd-action` with a thin cross-type coordinator (replaces three coexisting systems).
  - Schema source-of-truth refactor: canonical/draft split, content-hash for safe save, removal of version/edit-intent state, eliminates drift between plugin `_embeddedSchema`, UI state, and localStorage.
  - New components: `ImageUploadField`, `DataTable`, mode toggle, resizable, scroll-area, search, select, separator, slider, sonner, switch, tabs, textarea, theme switcher.
  - `NumberWidgetConfig` gains `hideRange` for UI control.
  - External input handling with a UI toggle for input sources.
  - Resizable-handle styling, grid-item visibility + column positioning, dropzone active-state highlights.
  - Compute throttle + solving indicator; util reorganisation.

  ### Selva
  - Project-owner definition uploads with access-control tests.
  - Project visibility handling tightened in access-control logic.
  - StatCard refactor across project/team pages and updated project navigation.
  - Audit-log functionality with query support and UI integration.
  - API endpoints for managing platform projects and grants; reclaim functionality.
  - Email-link authentication.
  - Compute-server management refactored to support platform and org-private servers; permissions docs clarified for role scopes.

  ### Cross-cutting UI
  - WebSocket connection handling and schema-history management hardened.
  - Schema history + validation improvements.
  - `NotificationManager` interface + implementation for message handling.
  - Primitive imports and layout-structure refactor; component conventions normalised (see plugin-ui `lib/README`).

  ## Drawing system (`Selva.Drawing` + UI)
  - New SVG drawing components, dimensioning, curve creation, and export.
  - `GH_Page`, `GH_PathStyle` improvements; `RhinoViewportVisitor` rendering enhancements.
  - `DrawingView` / `GH_DrawingView` support multiple geometry elements with auto-fit.
  - New table/grid header-style + fill options.
  - Document layout + pagination logic refactor; `GridOverflow` class + `ComputeOverflows` method for multi-page output.
  - New icons and a page-flow plan for multi-page output.

  ## Schemas (`@selvajs/schemas`)
  - Modular Zod-based validation system for `UISchema`.
  - Custom `IGH_Goo` types for `ValueList`, `ThreeMaterial`, `FileData`, `UISchema` with serialization.
  - `SchemaArchiveSerializer` for schema + values archive serialization.

  ## Platform & providers
  - `@selvajs/header-auth-provider` (new): forward-auth via trusted upstream proxy. Identity verification from proxy headers, allowlist management for user entries.
  - `@selvajs/platform`: project-grant store + interfaces; reclaim flow; clearer role scopes.
  - `@selvajs/local-provider`: env-var handling refactor.

  ## Plugin (.NET / Grasshopper)
  - WebSocket message handling and validation overhauled.
  - Document synchronization and schema handling refactor.
  - Robust volatile + persistent parameter-value extraction.
  - Multi-target: net48 + net7.0 (Rhino 8), net9.0 (Rhino 9-wip) with separate `manifest-rh8.yml` / `manifest-rh9.yml`. Rhino 7 is not supported.
  - Grasshopper group import + enhanced grouping options.
  - `BinaryGeometryWriter` for optimized mesh delivery.
  - `ValueApplicator` + `ValueCollector` services replace ad-hoc plumbing in UIBuilder.
  - Install-directory resolution improvements in the update script.

  ## Tooling, infra, docs
  - Turborepo integration: `pnpm build` / `check` / `type-check` / `test` / `generate` orchestrated via turbo with caching (see `docs/Turborepo.md`).
  - New data-directory layout + setup script changes.
  - PM2 deployment: `--env-file` flag via `node_args` (replaces silently-ignored `env_file` on `pm2 start`).
  - `@selvajs/schemas` workspace dependencies normalised to `workspace:*`.
  - Grasshopper example definitions unignored.
  - Added CONTRIBUTING + changelog; TypeScript schema generation pipeline.

### Patch Changes

- Updated dependencies
  - @selvajs/ui@0.10.0
  - @selvajs/schemas@1.2.0
  - @selvajs/platform@0.2.0

## 0.9.0

### Patch Changes

- Updated dependencies
  - @selvajs/ui@0.9.0

## 0.8.4

### Patch Changes

- Refactor: extract solve/state logic into self-contained `ComputeApp` component
  - Add `ComputeApp.svelte` to `@selvajs/ui` — wraps all solve logic, throttling, solving indicator, definition switching, embed mode, custom primary color, and footer registration into one component
  - Add `showSaveButton`, `showLoadButton`, `stateManagerActions` props to `ComputeApp` and `AppLayout` for flexible state manager configuration
  - Add optional `header` and `children` snippets to `ComputeApp` for custom nav/layout
  - Extract `ActionButton` type to `shared/types/actionButton.ts` and `SolveFn`/`SolveResult` to `shared/types/solveFn.ts`
  - Move `hexToOklch` color utility from compute-app to `@selvajs/ui`
  - Slim `compute-app/+page.svelte` from ~280 lines to ~58 lines

- Updated dependencies
  - @selvajs/ui@0.8.4

## 0.8.3

### Patch Changes

- Updated dependencies
  - @selvajs/ui@0.8.3
