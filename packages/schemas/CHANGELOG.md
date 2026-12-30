# Schema Changelog

## 5.6.0

### Minor Changes

- 1aa144a: The schema says which inputs take a list or a tree. The plugin saved `inputStructure: "item"` for every input; from schema 2.24.0 it follows the param, and `atMost` is saved for every input. Comparing with a version saved before that reports no structure change, since the older schema never knew. Update Selva before the Selva plugin on the Compute server: an older Selva refuses a schema from the newer plugin.

  The MCP form text names inputs that take a list, with their limit, or a data tree. In the solve view, checklists and lists holding one value keep their control. A number or text list holding several values no longer gets one, since solving from the view sent it as one broken value.

- 1aa144a: A definition can name the units Selva solves it in. The author picks them under **Solve in** in the builder's app settings, and the 3D view, measuring and drawn inputs follow. Without a choice it solves in millimeters, as before. A definition drawn in meters keeps solving in millimeters until its author picks meters, saves and uploads a new version. Comparing versions lists a change of units.

  `@selvajs/schemas`: the schema gains an optional `modelUnits`.

  `@selvajs/compute`: `modelunits` can be set per solve, on `GrasshopperClient.solve` and the scheduler, and is part of the solve cache key (`withModelUnits`). A response reports the units that were sent, because Rhino.Compute answers `Millimeters` whatever it solved in.

  `@selvajs/solve`: `SolveEngine.solve` takes `modelUnits`.

## 5.6.0-beta.0

### Minor Changes

- 1aa144a: The schema says which inputs take a list or a tree. The plugin saved `inputStructure: "item"` for every input; from schema 2.24.0 it follows the param, and `atMost` is saved for every input. Comparing with a version saved before that reports no structure change, since the older schema never knew. Update Selva before the Selva plugin on the Compute server: an older Selva refuses a schema from the newer plugin.

  The MCP form text names inputs that take a list, with their limit, or a data tree. In the solve view, checklists and lists holding one value keep their control. A number or text list holding several values no longer gets one, since solving from the view sent it as one broken value.

- 1aa144a: A definition can name the units Selva solves it in. The author picks them under **Solve in** in the builder's app settings, and the 3D view, measuring and drawn inputs follow. Without a choice it solves in millimeters, as before. A definition drawn in meters keeps solving in millimeters until its author picks meters, saves and uploads a new version. Comparing versions lists a change of units.

  `@selvajs/schemas`: the schema gains an optional `modelUnits`.

  `@selvajs/compute`: `modelunits` can be set per solve, on `GrasshopperClient.solve` and the scheduler, and is part of the solve cache key (`withModelUnits`). A response reports the units that were sent, because Rhino.Compute answers `Millimeters` whatever it solved in.

  `@selvajs/solve`: `SolveEngine.solve` takes `modelUnits`.

## 5.5.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

## 5.5.0-beta.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

## 5.4.0

### Minor Changes

- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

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

- 3bbc0fe: More MCP tools, and what they needed underneath:

  - `selva_check_upload`, `selva_upload_version` and `selva_create_definition` take a `.gh` or `.ghx` as base64. `selva_solve`, `selva_describe_definition` and `selva_capture_preview` take `version: 'draft'` or a version id, to try an upload before publishing it.
  - `selva_list_versions` and `selva_compare_versions` show the history and what each version changed, in the form and inside the file. Rolling back is `selva_publish_definition` with an older id.
  - `selva_describe_definition` lays the form out by group, with each group's description, number units, the conditions that show or hide an input, and output descriptions.
  - The 3D view in MCP Apps clients draws the definition's inputs beside the geometry, to change and solve again.
  - `selva_capture_preview` renders with the look and background the definition opens in, lit by the app's HDR.
  - File links, geometry and previews are kept in the storage provider, so they survive a restart and work across instances.
  - An upload whose file uses a component the Compute server's plugin release lacks is refused like one with a missing plugin, unless `acceptMissingPlugins`; the version summary lists such components as `unloadedComponents`.
  - `GET /api/v1/projects/{id}/members` returns each member's `displayName`. Uploads are marked `x-long-running`, so MCP clients give them the solve timeout.

- 565e9fd: UI schema 2.21.0: `NumberWidgetConfig` gains an optional `unit` (up to 16 characters, e.g. "mm"). The builder sets it per number input; `NumberInput` shows it after the value, inside the box or beside a slider's value, and screen readers hear it as the field's description. Display only: the solve still gets the bare number.
- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

- 1bc53ef: Definition versions show what they change. Uploading a new version checks the file through Compute before anything is saved and lists its changes against the version it follows: inputs and outputs added, removed or changed, sorted into breaking, notable and cosmetic. Breaking changes (a removed input, a changed type, a removed option or a narrower range) need a confirmation before the upload. Release notes take Markdown up to 10,000 characters, with a preview and a one-click insert of the detected changes, and every version in the list opens to its notes and its changes against the version before, or any other version.

  - `@selvajs/schemas`: `diffSchemas(before, after)` and `schemaDiffToMarkdown(diff)`. Inputs and outputs match by parameter id, so a rename is a change and a recreated parameter is a removal plus an addition.
  - `@selvajs/platform`: `MAX_CHANGE_NOTE_LENGTH`.
  - `@selvajs/server`: `checkVersion` and `getVersionChanges` handlers. `uploadVersion` returns `base` and `changes` beside `version`, refuses a note over the limit instead of cutting it at 1,000 characters, and stores notes with LF line endings.
  - `@selvajs/selva`: `POST /api/v1/definitions/{guid}/versions/check` and `GET /api/v1/definitions/{guid}/versions/{versionId}/changes?against=`.

### Patch Changes

- d424587: The schema generators refuse a `schemaVersion` lower than the base ref's, and compare versions numerically, so `2.10.0` counts as a bump over `2.9.0`.
- b38182e: An input whose `source.kind` is `server` solves with its schema default, and a solve that posts a value for it is refused with 400. No binding resolver is wired, so before this such an input took whatever a caller posted. The client no longer sends a value for these inputs. New on `@selvajs/solve/server`: `postedServerSourcedIds`; `SolveInput` gains `serverSourced`.

## 5.4.0-beta.8

### Minor Changes

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

## 5.4.0-beta.7

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

## 5.4.0-beta.6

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

## 5.4.0-beta.5

### Minor Changes

- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

## 5.4.0-beta.4

### Minor Changes

- 565e9fd: UI schema 2.21.0: `NumberWidgetConfig` gains an optional `unit` (up to 16 characters, e.g. "mm"). The builder sets it per number input; `NumberInput` shows it after the value, inside the box or beside a slider's value, and screen readers hear it as the field's description. Display only: the solve still gets the bare number.

## 5.4.0-beta.3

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

## 5.4.0-beta.2

### Minor Changes

- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

## 5.3.1-beta.1

### Patch Changes

- d424587: The schema generators refuse a `schemaVersion` lower than the base ref's, and compare versions numerically, so `2.10.0` counts as a bump over `2.9.0`.

## 5.3.1-beta.0

### Patch Changes

- b38182e: An input whose `source.kind` is `server` solves with its schema default, and a solve that posts a value for it is refused with 400. No binding resolver is wired, so before this such an input took whatever a caller posted. The client no longer sends a value for these inputs. New on `@selvajs/solve/server`: `postedServerSourcedIds`; `SolveInput` gains `serverSourced`.

## 5.3.0

### Minor Changes

- edb568d: Schema 2.19.0: host-aware inputs, value-list media, picked-object tracking and a night look.

  - 2.16.0: `ParamType` gains `geometry`, `point`, `line` and `plane`; `CheckboxWidgetConfig` gains `displayAs: 'button'`. Only the Rhino panel picks geometry and presses buttons; Selva leaves them out and solves with the definition's own values. A plugin older than this release drops these elements on save: update the plugin on every machine that edits the file.
  - 2.17.0: value lists gain `segmented` and `tiles` modes and an `optionMedia` map of icons and thumbnails, stored once in a root `assets` table. A schema with assets requires plugin 0.24.0.
  - 2.18.0: `localOptions.trackPickedObjects` keeps picked geometry following its Rhino objects in the local preview.
  - 2.19.0: `viewerOptions.look` sets the opening look, including the new `night` look.
  - `MAX_TAGS` and `MAX_CATEGORY_LENGTH` export the limits Selva applies to `tags` and `category`. `enableLocal` / `enableRemote` document which host reads them.
  - Wire: `SolveEndedPayload.slowest` lists a finished local solve's five slowest components (`SlowComponent`: `source`, `ms`).

## 5.3.0-beta.3

### Minor Changes

- a409b68: A new API scope action, `create_projects`: create private projects that nobody joins on upload, org-wide only. `write` includes it. `POST /projects` now asks for it, so a 403 there names `create_projects:org:<id>` instead of `write:`. The built-in Grasshopper OAuth client may request it; registered clients can't. A key holding it may be held by anyone who may create a project in the org, so an org admin with no projects can sign in the plugin.

  Creating a project checks the same visibility rules as `PATCH`: only org owners and admins create public projects. Project creation through API keys has a per-owner limit (20 an hour by default, `projectCreateLimiter` in deps). `GET /me` returns `capabilities.createProjects`. `DELETE /me/token` works for a key whose owner no longer qualifies to hold it.

  Upload to Selva in the plugin: the connection moves to its own dialog, Upload shows only for a key Selva accepted in this Rhino session, the first connection to an instance is confirmed in Rhino, a pasted key is refused as an address, and an upload can go into a new private project.

## 5.3.0-beta.2

### Minor Changes

- 3ff7284: Schema 2.19.0: an optional `viewerOptions.look` sets the look a definition opens in. A new `night` look lights the scene from what the model emits: a material carrying `emissive` and `emissiveIntensity` gets a shadow-casting point light and bloom. `emissiveLight` sets that light's intensity directly. The plugin's new Emissive Material component makes any material glow, from a colour and strength, or from a real source's Kelvin and Lumens.

## 5.3.0-beta.1

### Minor Changes

- 0cb9545: Schema 2.16.0: `ParamType` gains `geometry`, `point`, `line` and `plane` for Rhino's Get Geometry, Get Point, Get Line and Get Plane, and `CheckboxWidgetConfig` an optional `displayAs: 'button'`. The UI picks a geometry input's control from its `paramType` and renders geometry inputs and buttons only where they work: in Rhino, picking in the viewport and pressing a button. Selva leaves them out for now, and the definition solves with its own values there. Presets skip both. Only the Rhino panel picks; a browser tab shows what the panel picked. While a pick runs, the input says to pick in the viewport, Esc to cancel.
- 4125e70: A plugin older than this release saves a schema with geometry inputs or buttons without those elements: they are lost, the rest of the schema is kept. Update the plugin on every machine that edits the file.
- aa0878a: Schema 2.18.0: an optional `localOptions.trackPickedObjects`. When it's on, geometry picked in the Rhino viewport follows the Rhino objects it came from: editing or moving one re-solves with its new shape, and deleting one drops it from the pick. Off, the default, a pick is a snapshot. Only the plugin's local preview reads it; Selva ignores it.
- 33ef891: Schema 2.17.0: value lists gain `segmented` and `tiles` display modes and an optional `optionMedia` map that gives an option an icon or a thumbnail. The icons and thumbnails live in a new root `assets` table, keyed by a hash of their content, so the `.gh` carries each one once. Icons are stored as SVG path data and thumbnails as small WebP, JPEG or PNG data URIs. Each option shows one picture, its thumbnail or else its icon, in every display mode. A button row with more than six options shows as a dropdown. The plugin marks a schema that has assets as needing plugin 0.24.0, so an older plugin refuses it instead of saving it without them. `normalizeUISchemaCasing` keeps option names in `optionMedia` and asset ids as they are.

## 5.3.0-beta.0

### Minor Changes

- a0e6628: `MAX_TAGS` and `MAX_CATEGORY_LENGTH` export the limits on a schema's `tags` and `category`, the same ones Selva's definition forms apply. The two fields' descriptions say that Selva copies them into a definition on upload and that the definition's own values win after that.

### Patch Changes

- a0e6628: `ViewerOptions.enableLocal` and `enableRemote` describe which host reads them: `enableLocal` the plugin's local preview, `enableRemote` Selva.

## 5.2.0

### Minor Changes

- 78727bf: Tabs take an optional `visible` flag (schema 2.15.0); `visible: false` hides the tab. A tab whose groups are all hidden is hidden too, and a side panel with no visible tabs collapses away.

## 5.1.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.

## 5.1.0

### Minor Changes

- 5bff576: Add `wire-schema.json` (also exported as `@selvajs/schemas/wire-schema.json`) for messages and runtime state, which are never saved into a .gh. Discovery models and session state move there from `ui-schema.json`; type names and exports are unchanged, and the schema version stays 2.14.0.

  New types: `SolveEvent` (the live-solve envelope), a payload type per event kind, `SolveDiagnostic` and `SolveOutcome`. `SOLVE_EVENT_KINDS` gives each kind its delivery class (`critical`, `latest`, `bestEffort`).

## 5.0.2

### Patch Changes

- f9c4c99: chore(deps-dev): bump json-schema-to-typescript from 15.0.4 to 16.0.0 in the npm-major group across 1 directory

## 5.0.1

### Patch Changes

- 6fa6b27: Add ESLint configs and lint scripts. Build output and published files are unchanged.

## 5.0.0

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

### Minor Changes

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

- 4512068: Harden the schemas package (schema format v2.13.0 → v2.14.0, no data transform).

  - **The schemaVersion guard now actually works.** The old canonicalisation used `JSON.stringify`'s array-replacer form, which filters keys at every nesting level — every definition serialised as `{}`, so property-level schema edits never triggered the "bump schemaVersion" error. The guard now lives in one shared module (`scripts/lib/version-guard.js`, previously copy-pasted into both generators), deep-sorts and compares real content, ignores doc-only edits (descriptions, section comments), and runs against the PR base branch in CI via `SCHEMA_GUARD_BASE_REF` — previously it could never fire in CI at all.
  - **GUID fields are explicit.** C# `System.Guid` mapping now comes from `format: "guid"` in the schema, not from sniffing description text for the word "GUID" (a doc rewording could silently change a C# type). Generated C# is byte-identical.
  - **Type guards and aliases are derived from the LayoutItem union** instead of hand-maintained lists in the generator — a new variant gets its guard and alias membership for free. Output-widget guards are now complete and consistently named `is<Widget>OutputWidget`; the lone previous output guard `isImageWidget` (unused) is renamed `isImageOutputWidget`. `STRING_ALIAS_TYPES` in the C# generator is likewise derived.
  - **Section-comment keys in ui-schema.json are unique.** Seven duplicate `"//_COMMENT"` keys meant JSON.parse silently kept only the last; a schema-integrity test now enforces uniqueness, resolvable `$ref`s, and union discriminators.
  - The package now has its own vitest suite (traversal, defaults, version guard, schema integrity), `sideEffects: false`, and JSON subpath exports (`@selvajs/schemas/ui-schema.json`, `@selvajs/schemas/preset-schema.json`). The redundant `generate:all` alias is gone — use `pnpm generate`.

### Patch Changes

- 4512068: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.
- 4512068: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

## 5.0.0-beta.3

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

## 5.0.0-beta.2

### Minor Changes

- 0629321: Harden the schemas package (schema format v2.13.0 → v2.14.0, no data transform).

  - **The schemaVersion guard now actually works.** The old canonicalisation used `JSON.stringify`'s array-replacer form, which filters keys at every nesting level — every definition serialised as `{}`, so property-level schema edits never triggered the "bump schemaVersion" error. The guard now lives in one shared module (`scripts/lib/version-guard.js`, previously copy-pasted into both generators), deep-sorts and compares real content, ignores doc-only edits (descriptions, section comments), and runs against the PR base branch in CI via `SCHEMA_GUARD_BASE_REF` — previously it could never fire in CI at all.
  - **GUID fields are explicit.** C# `System.Guid` mapping now comes from `format: "guid"` in the schema, not from sniffing description text for the word "GUID" (a doc rewording could silently change a C# type). Generated C# is byte-identical.
  - **Type guards and aliases are derived from the LayoutItem union** instead of hand-maintained lists in the generator — a new variant gets its guard and alias membership for free. Output-widget guards are now complete and consistently named `is<Widget>OutputWidget`; the lone previous output guard `isImageWidget` (unused) is renamed `isImageOutputWidget`. `STRING_ALIAS_TYPES` in the C# generator is likewise derived.
  - **Section-comment keys in ui-schema.json are unique.** Seven duplicate `"//_COMMENT"` keys meant JSON.parse silently kept only the last; a schema-integrity test now enforces uniqueness, resolvable `$ref`s, and union discriminators.
  - The package now has its own vitest suite (traversal, defaults, version guard, schema integrity), `sideEffects: false`, and JSON subpath exports (`@selvajs/schemas/ui-schema.json`, `@selvajs/schemas/preset-schema.json`). The redundant `generate:all` alias is gone — use `pnpm generate`.

### Patch Changes

- a011c5e: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

## 5.0.0-beta.1

### Patch Changes

- 0e2c428: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.

## 5.0.0-beta.0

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

## 4.7.0

### Minor Changes

- 5077fe9: Adding advanced caching
- 2673995: Make `schemaVersion` a required field on `UISchema` (schema format v2.11.0 → v2.12.0) and export `UI_SCHEMA_VERSION`, the current schema-format version, from the generated constants.

  No data transformation: the C# model has always emitted `schemaVersion` (property initializer + migrator stamp), so every schema produced by the plugin already carries it. Making it required lets the web side treat a stored schema's version as authoritative — the render path re-extracts from compute (which runs the C# `SchemaMigrator`) when a cached schema's version is stale, instead of ever migrating in TypeScript.

  TypeScript consumers constructing `UISchema` values by hand must now set `schemaVersion` (use `UI_SCHEMA_VERSION`).

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 4.7.0-beta.2

### Minor Changes

- Adding advanced caching

## 4.7.0-beta.1

### Minor Changes

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 4.7.0-beta.0

### Minor Changes

- 2673995: Make `schemaVersion` a required field on `UISchema` (schema format v2.11.0 → v2.12.0) and export `UI_SCHEMA_VERSION`, the current schema-format version, from the generated constants.

  No data transformation: the C# model has always emitted `schemaVersion` (property initializer + migrator stamp), so every schema produced by the plugin already carries it. Making it required lets the web side treat a stored schema's version as authoritative — the render path re-extracts from compute (which runs the C# `SchemaMigrator`) when a cached schema's version is stale, instead of ever migrating in TypeScript.

  TypeScript consumers constructing `UISchema` values by hand must now set `schemaVersion` (use `UI_SCHEMA_VERSION`).

## 4.6.1

### Patch Changes

- 3ca77a5: Allow input source keys to repeat. A value source key (client producer or server fetch) no longer has to be unique across the schema — the same producer/fetch may legitimately fill several inputs. Updated the `source.key` schema description accordingly; the builder no longer flags duplicate keys or blocks save on them.

## 4.6.0

### Minor Changes

- fd2bb4f: Remove `slotLabel` from client-input slots.

  The optional `source.client.slotLabel` field is dropped from the UI schema and from
  `ClientSlotArgs`. A custom slot still reserves the input's cell and hands it to the
  host's `clientSlot` snippet — the host now derives its own caption (from the input's
  display name / its own knowledge of the producer) instead of an author-set label.

  Non-breaking for existing data: stored schemas that still carry `slotLabel` are
  ignored everywhere (the schema is type-generation only, not runtime-validated; the
  Grasshopper plugin deserializes `source.client` as an opaque object). Hosts that
  read `ClientSlotArgs.slotLabel` should drop that reference.

## 4.5.0

### Minor Changes

- 7c10ccf: Add dynamic value lists (schema format v2.10.0 → v2.11.0).

  A dynamic value list input renders like a dropdown/checklist, but its options are populated at runtime instead of being frozen into the schema at build time. A new `dynamicValueList` output declares (via `targetInputId`) which dynamic input it feeds; on each solve Grasshopper computes a `name → value` option set, which is routed back into that input so the next solve can use the freshly-computed values.

  New schema types: `DynamicValueListWidgetConfig` (with `defaultOptions`, `emptyBehavior`, `displayAs`), `DynamicValueListOutputConfig` (`targetInputId`), `InputDynamicValueListLayoutItem`, `OutputDynamicValueListLayoutItem`, and `"dynamicValueList"` added to `GrasshopperParamType` and the output type enums. Purely additive — existing schemas load unchanged via the C# `SchemaMigrator` (`MigrateTo_2_11_0`). Regenerated the TypeScript and C# (`UISchema.Generated.cs`) types.

## 4.4.0

### Minor Changes

- af63f6e: Add shared schema layout-traversal helpers.

  **New — `getGroups` / `getLayoutItems` / `getInputItems`** in `@selvajs/schemas`
  (`src/traversal.ts`). One place that knows how to walk a `UISchema`'s `tabbed`/`flat`
  layout union, replacing the hand-rolled `layout.type === 'tabbed' ? tabs.flatMap(...) :
groups` branch that was duplicated across both packages. Readers are defensive — a
  missing layout or empty groups/items yields an empty result rather than throwing.
  `@selvajs/ui` re-exports all three so existing consumers are unaffected.

  Internally collapsed onto these: `getExternalInputs`, the preset exporter's group walk,
  and (in plugin-ui) `getAllLayoutItems`, `isItemUsedInLayout`, `batchSetNumberWidgetType`.

## 4.3.0

### Minor Changes

- 58edad5: Add an optional presentation mode for client-sourced inputs. An input with `source.kind === 'client'` can now set `source.client.presentation` to `'hidden'` (default, prefilled silently) or `'slot'`, where the host app renders its own element in the input's place via a new `clientSlot` snippet on `ComputeApp`. Selva reserves the cell and passes `{ inputId, displayName, slotLabel, value }` to the host snippet without interpreting it — e.g. an "Edit JSON" button that navigates back to a producer page. An optional author-set `slotLabel` is passed through untouched.

## 4.0.0

### Minor Changes

- 9ded581: Unify the `InputSource` address into a single `key` (schema format v2.9.0 → v2.10.0).

  `InputSource` is now `{ kind: 'user' | 'client' | 'server', key?: string }`. The previously-separate `path` (server) field, the short-lived `producer` (client) field, and the server-only `onMissing` field are removed in favour of one opaque `key`, interpreted by the host per `kind`:
  - `client` → `key` names **which** producer app fills the input (e.g. `'line-app'`, `'file-upload'`) so the host can pre-route to it.
  - `server` → `key` names **what** to fetch (e.g. `'capture.geometry'`) for the host's `IBindingResolver`.

  `kind` already encodes the push (client/browser) vs pull (server) distinction, so a single `key` next to it is the normalised shape — the host decides how to read it; Selva stays domain-agnostic.

  `IBindingResolver.resolve` renames its `paths` parameter to `keys` to match. The C# `SchemaMigrator` (`UnifyInputSourceKey`, run pre-deserialization) folds any saved `path`/`producer` into `key` and drops `onMissing`, so existing schemas load unchanged. Regenerated the TypeScript and C# (`UISchema.Generated.cs`) types; `SchemaVersion` and the migrator registry track the bump (`MigrateTo_2_10_0`).

## 3.0.0

### Minor Changes

- 3e5ebe3: Rename the input-source kinds and add server-resolved inputs (schema format v2.8.0 → v2.9.0).

  `InputSource.kind` now describes **who supplies the value**: `'user'` (the person, in the form), `'client'` (the app in the browser, before the form runs), and `'server'` (looked up on the server at solve time). This renames the previously-shipped `'external'` → `'client'` and the unreleased `'bound'` → `'server'`.

  The new `'server'` kind adds two companion fields: `path` (host-defined address handed to the `IBindingResolver`; required when `kind === 'server'`) and `onMissing` (`'fail'` default, or `'default'` to fall back to the input's default value).

  The C# `SchemaMigrator` rewrites `external` → `client` and `bound` → `server` on existing schemas pre-deserialization, so saved 2.8.0 definitions load unchanged. Regenerated the TypeScript and C# (`UISchema.Generated.cs`) types; `SchemaVersion` tracks the bump.

## 2.0.11

## 2.0.10

## 2.0.9

## 2.0.8

## 2.0.7

## 2.0.6

## 2.0.5

## 2.0.4

## 2.0.3

## 2.0.2

## 2.0.1

## 2.0.0

### Patch Changes

- 9cd112b: **v2.0.0 — consolidation release.** All four published packages now share one version, locked in fixed mode.
  - **CLI renamed:** `@selvajs/create` → `@selvajs/cli` (same bins, same behavior, more accurate name).
  - **Providers internalized:** `@selvajs/platform`, `@selvajs/local-provider`, `@selvajs/supabase-provider`, and `@selvajs/header-auth-provider` are no longer published. Their code is bundled into `@selvajs/selva`'s build artifact at compile time.
  - **Operator install simplified:** the only packages you install are `@selvajs/selva` (the app) and `@selvajs/cli` (the tool). Everything else is implementation detail.
  - **External UI consumers:** `@selvajs/ui` still publishes alongside `@selvajs/schemas` as a peer dependency for repos that consume the component library directly.

  See [`docs/Hotfix-CLI-Runtime.md`](https://github.com/VektorNode/selva/blob/main/docs/Hotfix-CLI-Runtime.md#migrating-an-existing-deployment-from-selvajscreate) for the one-time migration step on existing deployments.

## 1.2.0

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

All notable changes to the Selva UI schema will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Schema Versioning

- **MAJOR** version (e.g., 1.x.x → 2.0.0): Breaking changes that require migration
- **MINOR** version (e.g., 1.0.x → 1.1.0): Backward-compatible additions
- **PATCH** version (e.g., 1.0.0 → 1.0.1): Bug fixes and documentation

## [2.9.0] - 2026-05-25

### Added

- `InputSource.kind` gains the `"bound"` variant. Bound inputs are resolved server-side at solve time by a host-supplied `IBindingResolver`, using a `path` string (opaque to the schema) as the lookup address. The form does not render bound inputs — they have no user-facing control.
- `InputSource.path` (string, optional) - Required when `kind: 'bound'`. Format is host-defined (e.g. `'segment.outline'`, `'parcel.boundary'`); the resolver interprets it.
- `InputSource.onMissing` (`'fail' | 'default'`, optional, default `'fail'`) - Used when `kind: 'bound'`. `'fail'` (default) hard-errors the solve if the resolver returns null/undefined. `'default'` falls back to the input's `default` value. Default chosen so missing bound values surface loudly instead of silently using defaults.

### Migration Notes

- Fully backward-compatible addition. Existing schemas (`kind: 'user' | 'external'` or no `source`) load unchanged.
- Migration function `MigrateTo_2_9_0` registered in `SchemaMigrator`; no data transformation needed.
- Bound inputs require a host that configures an `IBindingResolver` on `SelvaConfig`. Without one, any solve involving a bound input fails (by design).

---

## [2.8.0] - 2026-05-08

### Added

- `InputSource` - New optional object on `LayoutItemBase` with shape `{ kind: 'user' | 'external' }`. Declares where an input's value comes from. Absent or `kind: 'user'` = normal control behavior (unchanged). `kind: 'external'` = filled by something outside the form (e.g. a producer route writing to sessionStorage). Object form (not boolean) so future kinds (`pre-step`, `linked`, `computed`) can carry their own fields without a breaking schema change.

### Migration Notes

- Fully backward-compatible addition. Existing schemas load unchanged.
- Migration function `MigrateTo_2_8_0` registered in `SchemaMigrator`; no data transformation needed.

---

## [2.7.0] - 2026-04-30

### Added

- `ImageWidgetConfig` - New config object with `allowDownload` (default `true`), `allowFullscreen` (default `true`), `fitMode` (`"contain" | "cover"`, default `"contain"`), and optional `backgroundColor` (hex string)
- `OutputImageLayoutItem` - New output layout item with `widgetType: "image"` for rendering image files (PNG/JPG/WEBP/GIF/SVG) inline. Reuses the existing file output pipeline; the builder picks `image` instead of `file` when an inline viewer is preferred over a download button
- `LayoutItem` union - Added `OutputImageLayoutItem`

### Migration Notes

- Fully backward-compatible addition. Existing schemas load unchanged.
- Migration function `MigrateTo_2_7_0` registered in `SchemaMigrator`; no data transformation needed.

---

## [2.4.0] - 2026-04-01

### Added

- `ChartWidgetConfig` - Optional config with `allowedTypes` array to restrict which chart types the user can switch between (`scatter`, `bar`, `pie`, `histogram`)
- `OutputChartLayoutItem` - New output layout item with `widgetType: "chart"` for rendering Plotly figures from `fig.to_json()` output with a client-side chart type switcher
- `LayoutItem` union - Added `OutputChartLayoutItem`
- `DiscoveredOutput.type` and `SchemaOutput.type` - Added `"chart"` variant

### Migration Notes

- Fully backward-compatible addition. Existing schemas load unchanged.
- Migration function `MigrateTo_2_4_0` registered in `SchemaMigrator`; no data transformation needed.

---

## [2.3.0] - 2026-03-08

### Added

- `GrasshopperInputStructure` - New string enum type with values `"item"`, `"list"`, `"tree"` mirroring Grasshopper's data access modes (Item Access, List Access, Tree Access)
- `SchemaInput.inputStructure` (GrasshopperInputStructure, optional, default: `"item"`) - Declares the intended data access mode for the input parameter. Currently stored for future use by the value applicator and compute pipeline; does not change runtime behaviour in this release.

### Migration Notes

- Fully backward-compatible. Existing schemas without `inputStructure` will deserialize with the default value `"item"` (Item Access), matching the previous implicit behaviour.
- Migration function `MigrateTo_2_3_0` registered in `SchemaMigrator`; no data transformation is performed — the C# model default handles it transparently.

---

## [2.2.0] - 2026-03-08

### Added

- `GrasshopperParamType` - Added `"color"` variant for Grasshopper `Param_Colour` parameters
- `ColorWidgetConfig` (object, optional, no properties) - Configuration type for color input widget (reserved for future options)
- `InputColorLayoutItem` - New input layout item with `widgetType: "color"` for rendering a native browser color picker
- `LayoutItem` union - Added `InputColorLayoutItem` to the discriminated union

### Migration Notes

- Fully backward-compatible addition. Existing schemas without color widgets load without changes.
- Old plugin versions that do not know `widgetType: "color"` will fall back to their default unknown-widget handling.

---

## [1.0.0] - 2024-12-15

Initial schema release with comprehensive UI builder functionality.

### Added

**Core Schema Structure**

- `UISchema` - Main schema container with metadata, versioning, and configuration
- `schemaVersion` - Semantic version tracking (1.0.0)
- `pluginVersion` - Version of plugin that created the schema
- `minPluginVersion` - Minimum plugin version required to use schema

**Parameter Definitions**

- `InputParamSchema` - Input parameter configuration with Grasshopper metadata
- `OutputParamSchema` - Output parameter configuration
- `GrasshopperParamType` - Enum for parameter types (number, integer, boolean, text, valueList, generic)
- `AvailableInput` / `AvailableOutput` - Discovered parameters from Grasshopper document
- `AvailableParameters` - Collection of available inputs and outputs with session info

**Widget Configurations**

- `NumberWidgetConfig` - Number input with min, max, stepSize, renderAsSlider options
- `TextWidgetConfig` - Text input with placeholder and required flag
- `DropdownWidgetConfig` - Dropdown with options dictionary and required flag
- `CheckboxWidgetConfig` - Boolean checkbox widget

**Layout System** (Discriminated Union)

- `LayoutItem` - Union type for all layout items
- `InputNumberLayoutItem` - Number input layout configuration
- `InputTextLayoutItem` - Text input layout configuration
- `InputDropdownLayoutItem` - Dropdown input layout configuration
- `InputCheckboxLayoutItem` - Checkbox input layout configuration
- `OutputTextLayoutItem` - Text output display configuration
- `OutputNumberLayoutItem` - Number output display configuration
- `OutputFileLayoutItem` - File output display configuration

**Layout Organization**

- `GroupConfig` - Collapsible groups with items, label, columns, order
- `TabConfig` - Tabs containing groups with position (left/center/right)
- `LayoutConfig` - Top-level layout with type (tabbed/flat), gap, tabs array

**Runtime & Persistence**

- `SessionState` - Active session tracking with sessionId, documentId, timestamps
- `RuntimeValues` - Current parameter values with timestamp
- `ParameterState` - Saved parameter state with paramId, value, groupName
- `SavedState` - Multi-parameter saved states with name, schemaId, documentId
- `ValidationIssue` - Validation errors/warnings with severity, message, details

**3D Viewer**

- `ViewerOptions` - Three.js viewer configuration (camera, controls, lighting, grid)

**Schema Features**

- `instanceSolve` - Auto-compute flag for Grasshopper solver
- `author`, `organization` - Schema authorship metadata
- `tags` - Array of tags for categorization
- `created`, `lastModified` - Timestamp tracking

### Technical Implementation

**C# Code Generation**

- 100% schema-driven C# class generation
- Automatic discriminated union detection via `oneOf` patterns
- Auto-generated JSON converters for polymorphic types
- Base class generation from common properties
- Type-safe deserialization with discriminator fields

**TypeScript Code Generation**

- Full TypeScript interface generation from JSON Schema
- Type guard functions for discriminated unions
- Type aliases for union convenience
- Re-exported from single index file

**Migration System**

- `SchemaMigrator.cs` - Version validation and migration framework
- `CURRENT_SCHEMA_VERSION` tracking
- `PLUGIN_VERSION` auto-detection from assembly
- `minPluginVersion` compatibility checking
- `IncompatibleSchemaException` for version conflicts
- Legacy schema handling (auto-upgrade schemas without version)

**Validation**

- Document ID matching (critical validation)
- Project file name matching (warning)
- Schema structure validation
- Plugin version compatibility checks

### Migration Notes

This is the initial release. No migration needed.

---

## Template for Future Releases

When adding a new version, copy this template:

```markdown
## [X.Y.Z] - YYYY-MM-DD

### Added

- New features, fields, or types
- Format: `TypeName.fieldName` (type, required/optional) - Description

### Changed

- Modifications to existing functionality
- Format: `TypeName.fieldName` - What changed and why

### Deprecated

- Features marked for future removal
- Format: `TypeName.fieldName` - What to use instead. Will be removed in vX.Y.Z

### Removed

- Features removed from the schema
- Format: `TypeName.fieldName` - Why removed, migration path

### Fixed

- Bug fixes
- Format: Fixed issue where `TypeName.fieldName` caused ...

### BREAKING CHANGES (if applicable)

- List all breaking changes prominently
- Explain impact and migration path
- Specify minimum plugin version requirements

### Migration Notes

- Explain how old schemas are migrated
- List any manual steps required
- Note any data transformations
```

---

## Guidelines for Updating This Changelog

1. **Update with every schema change** - Don't batch updates
2. **Be specific** - Include type names, field names, and exact changes
3. **Explain the why** - Help future developers understand rationale
4. **Include migration notes** - Document how old schemas are handled
5. **Mark breaking changes** - Use `### BREAKING CHANGES` section for major versions
6. **Link to issues/PRs** - If applicable, reference GitHub issues
7. **Use semantic versioning** - Follow MAJOR.MINOR.PATCH strictly

## Examples

### Good Changelog Entry ✅

```markdown
## [1.1.0] - 2025-01-20

### Added

- `NumberWidgetConfig.placeholder` (string, optional) - Placeholder text shown when input is empty
- `ViewerOptions.showGrid` (boolean, optional, default: true) - Toggle grid visibility in 3D viewer

### Changed

- `GroupConfig.columns` default changed from 1 to 2 for better default layout

### Deprecated

- `UISchema.tags` - Use `UISchema.metadata.tags` instead. Will be removed in v2.0.0

### Migration Notes

- Optional fields added - no migration required
- Old schemas work without changes
- `placeholder` defaults to null (no placeholder shown)
```

### Poor Changelog Entry ❌

```markdown
## [1.1.0] - 2025-01-20

### Added

- Some new fields
- Better configuration options

### Changed

- Improved layout system
- Various fixes
```

Why this is bad:

- Not specific (which fields?)
- No types or descriptions
- No migration information
- "Various fixes" is meaningless

---
