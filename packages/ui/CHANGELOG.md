# @selvajs/ui

## 7.2.0

### Minor Changes

- 4fffdb4: A definition page says when results are missing because the Compute server lacks a plugin, and names the plugin. Before, the page could stay blank with only a warning count in the footer. The notice goes away once the plugin is installed and the definition solves again.

  `@selvajs/ui`: `ComputeApp` takes `missingPlugins`, the names in a version's `inventorySummary.missingPlugins`.

- 5394346: Accept `tailwind-variants` 4 next to 3.3 in `@selvajs/ui`, and update Selva to `tailwind-variants` 4 and `nodemailer` 11.

  `nodemailer` 11 refuses malformed addresses it used to repair. If mail stops sending with `EENVELOPE`, check that `SMTP_FROM` is a plain address or `Name <address>`.

### Patch Changes

- 909a9f6: Single-org instances now have one Projects page: instance admins see and create platform projects there instead of on a separate page. With several orgs, Admin → Platform projects still lists them across all orgs, and Team → Projects no longer repeats them. The delete button only appears on projects you may delete, and project links open the right project when two orgs use the same slug.
- @selvajs/sketch@0.1.1

## 7.2.0-beta.4

### Patch Changes

- 909a9f6: Single-org instances now have one Projects page: instance admins see and create platform projects there instead of on a separate page. With several orgs, Admin → Platform projects still lists them across all orgs, and Team → Projects no longer repeats them. The delete button only appears on projects you may delete, and project links open the right project when two orgs use the same slug.

## 7.2.0-beta.3

### Minor Changes

- 4fffdb4: A definition page says when results are missing because the Compute server lacks a plugin, and names the plugin. Before, the page could stay blank with only a warning count in the footer. The notice goes away once the plugin is installed and the definition solves again.

  `@selvajs/ui`: `ComputeApp` takes `missingPlugins`, the names in a version's `inventorySummary.missingPlugins`.

## 7.2.0-beta.2

### Minor Changes

- 5394346: Accept `tailwind-variants` 4 next to 3.3 in `@selvajs/ui`, and update Selva to `tailwind-variants` 4 and `nodemailer` 11.

  `nodemailer` 11 refuses malformed addresses it used to repair. If mail stops sending with `EENVELOPE`, check that `SMTP_FROM` is a plain address or `Name <address>`.

## 7.1.2-beta.1

### Patch Changes

- Updated dependencies
  - @selvajs/visualization@1.8.4-beta.0
  - @selvajs/sketch@0.1.1-beta.0

## 7.1.2-beta.0

### Patch Changes

- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
- Updated dependencies [1aa144a]
  - @selvajs/schemas@5.6.0-beta.0
  - @selvajs/compute@5.2.0-beta.0
  - @selvajs/solve@2.2.0-beta.0

## 7.1.1

### Patch Changes

- 1de7514: Shorter, accurate UI text. Descriptions that repeated a title or button are gone, and text that promised features Selva doesn't have is corrected, such as an org switcher, a solve and edit activity feed, and a retention window before deletion.

  An error for a URL file that is too large no longer suggests uploading it instead: uploads have the same size limit.

- a4c7ff6: Chart outputs render in the web app again. The Content-Security-Policy did not allow `cdn.plot.ly`, so the browser blocked Plotly and every chart failed, showing "Cannot read properties of undefined (reading 'react')" from the second render on. The policy now allows that host, and Plotly stays pinned by its integrity hash.

  A script that fails to load no longer counts as loaded on the next try, and a chart whose Plotly is missing after loading reports that it could not render instead of a JavaScript error.

- 814aca8: Use bundled Lucide icons for the preview and compute panel tabs.
- bbd54e4: A panel now opens on its first visible tab even when that tab only becomes visible after the first render. Before, a tab hidden by a visibility rule at load was skipped for good: the next tab stayed active once the first one appeared.

  A tab picked from the collapsed panel strip no longer overrides a tab the user picks afterwards.

- fb20d15: Manage team groups from dedicated pages. Add or remove members in manually managed groups, rename or delete groups, and manage project access and roles for each group.

  Search fields show a single clear button in browsers that also provide a built-in one.

## 7.1.1-beta.5

### Patch Changes

- Updated dependencies [7ca825b]
  - @selvajs/compute@5.1.1-beta.0

## 7.1.1-beta.4

### Patch Changes

- bbd54e4: A panel now opens on its first visible tab even when that tab only becomes visible after the first render. Before, a tab hidden by a visibility rule at load was skipped for good: the next tab stayed active once the first one appeared.

  A tab picked from the collapsed panel strip no longer overrides a tab the user picks afterwards.

## 7.1.1-beta.3

### Patch Changes

- a4c7ff6: Chart outputs render in the web app again. The Content-Security-Policy did not allow `cdn.plot.ly`, so the browser blocked Plotly and every chart failed, showing "Cannot read properties of undefined (reading 'react')" from the second render on. The policy now allows that host, and Plotly stays pinned by its integrity hash.

  A script that fails to load no longer counts as loaded on the next try, and a chart whose Plotly is missing after loading reports that it could not render instead of a JavaScript error.

## 7.1.1-beta.2

### Patch Changes

- 1de7514: Shorter, accurate UI text. Descriptions that repeated a title or button are gone, and text that promised features Selva doesn't have is corrected, such as an org switcher, a solve and edit activity feed, and a retention window before deletion.

  An error for a URL file that is too large no longer suggests uploading it instead: uploads have the same size limit.

## 7.1.1-beta.1

### Patch Changes

- fb20d15: Manage team groups from dedicated pages. Add or remove members in manually managed groups, rename or delete groups, and manage project access and roles for each group.

  Search fields show a single clear button in browsers that also provide a built-in one.

## 7.1.1-beta.0

### Patch Changes

- 814aca8: Use bundled Lucide icons for the preview and compute panel tabs.
- Updated dependencies [fc1edf9]
  - @selvajs/schemas@5.5.0-beta.0
  - @selvajs/solve@2.1.1-beta.0

## 7.1.0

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

- e2e0bcb: Form lists that depend on other inputs, one solve per change. A `dynamicValueList` payload can carry rows (`rows`, `members`): `TabLayout` draws the member inputs once per row, and a repeated input's value is one JSON object of row key to pick, so a pick stays with its row when the rows change.

  A payload with `resolvedInSolve` comes from an output wired into its Get Dynamic Value List, which resolves the pick in the same solve. The form shows that resolved pick (still offered: kept, otherwise the first option) and never sends a correction; the user's own pick stays in the values and comes back when it is offered again. Payloads without it keep the control's reconciler.

  New exports: `buildFormModel`, `FormModel`, `RepeatSpec`, `RepeatRow`, `resolvePick`, `resolvePicks`, `keepHiddenPicks`, `readRowPicks` and `withRowPick`. `DynamicValueListPayload` gains `rows`, `members` and `resolvedInSolve`. Needs a Selva plugin with Repeat; older plugins send none of these fields and behave as before.

- 565e9fd: UI schema 2.21.0: `NumberWidgetConfig` gains an optional `unit` (up to 16 characters, e.g. "mm"). The builder sets it per number input; `NumberInput` shows it after the value, inside the box or beside a slider's value, and screen readers hear it as the field's description. Display only: the solve still gets the bare number.
- 5c0adaf: A `dynamicValueList` payload can carry a pick table (`pickTable`: `by`, `inputs`, `parents`, `rows`): the valid combinations for inputs that depend on each other. `buildFormModel` gives each input the values its column still has in the rows matching the picks it depends on, and resolves its pick against those, as Grasshopper does in the solve. Picking one input narrows the inputs that depend on it without a solve. `by` names inputs that narrow the rows without being filled, `parents` which input each one narrows on, and an input that is also a repeat member narrows once per row. New export: `PickTable`. Needs a Selva plugin with Options Table; older plugins never send the field.
- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

- 1569266: Curve inputs no longer label every segment with its length by default; the dimensions checkbox on a curve input turns them on. The viewer draws only the curve inputs the form shows: one that is hidden, unplaced, or switched off by a visibility rule no longer puts its curves in the scene. A curve input with curves has a "Show in viewer" checkbox that hides them while nothing is being drawn; drawing or moving points shows them again. `SketchSettings` gains `hidden`, and `SketchController` gains `setHidden(paramId, hidden)` and `view(paramId).hidden`.
- 692d4dc: `createRequestResponseDriver` takes `timeoutMessage(seconds)`, so a host can localise the error a solve past its deadline reports. `ViewerMessages` gains `solveTimedOut` (`{seconds}` placeholder).
- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

- 692d4dc: Fixes on the `ComputeApp` solve page:

  - New `primaryAction` prop on `ComputeApp` and `AppLayout` (an `ActionButton`): a visible button beside Calculate for the host's main commit action, instead of a second entry in the ⋯ menu. Absent, nothing changes.
  - A failed solve no longer replaces the layout. Its message joins the footer's messages like a definition's own errors, and the inputs stay editable so the user can change them and solve again.
  - An image output with no data, as after a failed solve, shows the no-result placeholder instead of "Couldn't decode". An image that failed to decode no longer stays failed when the next solve brings a good one.
  - A field's help button is named by the new `helpFor` message ("Help for {label}") rather than the bare label.
  - A dropdown field's label now names its combobox trigger.
  - The resizable panel handles carry `aria-valuenow`, `aria-valuemin` and `aria-valuemax` from first render.

### Patch Changes

- bb77068: Controls in a form row line up again when one label wraps onto more lines than the labels beside it.
- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

- 5c0adaf: A repeated input's dropdowns show the icons and thumbnails set in its `optionMedia`, as the same input does when it isn't repeated.

  A Repeat payload's own `options` give every row of its members that list, unless another payload fills the member. Needs a Selva plugin whose Repeat has the Options input.

- d7ae508: Fixes layout glitches:

  - The side menu no longer moves between settings pages, and the selected entry lines up with the others.
  - Content no longer jumps sideways between short and long pages.
  - Table headers no longer stick out past a table's rounded corners.

- c644acf: The solve status no longer blinks when a solve turns slow: the step, count and Abort appear inside the row already showing "Solving" and the elapsed time, instead of replacing it.
- e341b01: A slow solve's status stays one line in `AppLayout`'s action row: the step, count, elapsed time and Abort sit beside each other instead of growing into a two-row card over the fields. The Esc hint inside Abort hides when the row is narrow.
- 692d4dc: In manual-solve mode, `setValue` with the value the session already holds no longer marks the result stale. `NumberInput` no longer commits a typed value twice.
- 41a4c29: The slow-solve card in `SolvingIndicator` no longer draws a progress bar: it shows the current step, its count, the elapsed time and Abort, and is shorter. The per-step bars stay in `SolveMessages`.
- 01eb0f4: Meshes that share a writer-minted id on one layer are one object: one outliner row (`SceneEntry.parts`), hidden, hovered, selected, clicked and framed together. A writer uses this for one object drawn in two materials. `setHover` also takes a list of targets.
- a54f70a: The viewer frames a model to fill the view: opening, fit-to-view, presets and `frameBounds` fit every corner across both the width and the height of the canvas with a 10% margin, instead of the largest side against the height with 50% to 300% slack. A fit is redone when the canvas changes shape until the user moves the camera, so a viewer in an opening dialog no longer keeps the framing of its first size.
- Updated dependencies [6d8dc82]
- Updated dependencies [1569266]
- Updated dependencies [a8fa171]
  - @selvajs/sketch@0.1.0

## 7.1.0-beta.19

### Patch Changes

- d7ae508: Fixes layout glitches:

  - The side menu no longer moves between settings pages, and the selected entry lines up with the others.
  - Content no longer jumps sideways between short and long pages.
  - Table headers no longer stick out past a table's rounded corners.

## 7.1.0-beta.18

### Patch Changes

- a54f70a: The viewer frames a model to fill the view: opening, fit-to-view, presets and `frameBounds` fit every corner across both the width and the height of the canvas with a 10% margin, instead of the largest side against the height with 50% to 300% slack. A fit is redone when the canvas changes shape until the user moves the camera, so a viewer in an opening dialog no longer keeps the framing of its first size.

## 7.1.0-beta.17

### Patch Changes

- c644acf: The solve status no longer blinks when a solve turns slow: the step, count and Abort appear inside the row already showing "Solving" and the elapsed time, instead of replacing it.

## 7.1.0-beta.16

### Patch Changes

- e341b01: A slow solve's status stays one line in `AppLayout`'s action row: the step, count, elapsed time and Abort sit beside each other instead of growing into a two-row card over the fields. The Esc hint inside Abort hides when the row is narrow.

## 7.1.0-beta.15

### Minor Changes

- 1569266: Curve inputs no longer label every segment with its length by default; the dimensions checkbox on a curve input turns them on. The viewer draws only the curve inputs the form shows: one that is hidden, unplaced, or switched off by a visibility rule no longer puts its curves in the scene. A curve input with curves has a "Show in viewer" checkbox that hides them while nothing is being drawn; drawing or moving points shows them again. `SketchSettings` gains `hidden`, and `SketchController` gains `setHidden(paramId, hidden)` and `view(paramId).hidden`.

### Patch Changes

- Updated dependencies [1569266]
  - @selvajs/sketch@0.1.0-beta.2

## 7.1.0-beta.14

### Minor Changes

- dc2ea57: The values saved in a definition's file are stored on its version (`DefinitionVersion.savedValues`) when it is uploaded, so a page renders them without asking Rhino.Compute, restarts included. A version uploaded before this, or whose read was still running, gets them from Compute once and stores them. `IDefinitionStore` gains `setVersionSavedValues`; Supabase needs the migration `20261120150000_selva_definition_version_saved_values`.

  While a page still reads the saved values, it no longer solves on the stored defaults: the calculate button shows "Reading saved values…" and every solve, edits and exports included, waits. `ComputeApp` takes `solveHold` for this; `SolveSession` gains `hold(on)`.

## 7.1.0-beta.13

### Patch Changes

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

## 7.1.0-beta.12

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

## 7.1.0-beta.11

### Patch Changes

- bb77068: Controls in a form row line up again when one label wraps onto more lines than the labels beside it.

## 7.1.0-beta.10

### Minor Changes

- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

### Patch Changes

- Updated dependencies [6d8dc82]
  - @selvajs/sketch@0.1.0-beta.0

## 7.1.0-beta.9

### Minor Changes

- 565e9fd: UI schema 2.21.0: `NumberWidgetConfig` gains an optional `unit` (up to 16 characters, e.g. "mm"). The builder sets it per number input; `NumberInput` shows it after the value, inside the box or beside a slider's value, and screen readers hear it as the field's description. Display only: the solve still gets the bare number.

## 7.1.0-beta.8

### Minor Changes

- 692d4dc: `createRequestResponseDriver` takes `timeoutMessage(seconds)`, so a host can localise the error a solve past its deadline reports. `ViewerMessages` gains `solveTimedOut` (`{seconds}` placeholder).
- 692d4dc: Fixes on the `ComputeApp` solve page:

  - New `primaryAction` prop on `ComputeApp` and `AppLayout` (an `ActionButton`): a visible button beside Calculate for the host's main commit action, instead of a second entry in the ⋯ menu. Absent, nothing changes.
  - A failed solve no longer replaces the layout. Its message joins the footer's messages like a definition's own errors, and the inputs stay editable so the user can change them and solve again.
  - An image output with no data, as after a failed solve, shows the no-result placeholder instead of "Couldn't decode". An image that failed to decode no longer stays failed when the next solve brings a good one.
  - A field's help button is named by the new `helpFor` message ("Help for {label}") rather than the bare label.
  - A dropdown field's label now names its combobox trigger.
  - The resizable panel handles carry `aria-valuenow`, `aria-valuemin` and `aria-valuemax` from first render.

### Patch Changes

- 692d4dc: In manual-solve mode, `setValue` with the value the session already holds no longer marks the result stale. `NumberInput` no longer commits a typed value twice.

## 7.1.0-beta.7

### Minor Changes

- 5c0adaf: A `dynamicValueList` payload can carry a pick table (`pickTable`: `by`, `inputs`, `parents`, `rows`): the valid combinations for inputs that depend on each other. `buildFormModel` gives each input the values its column still has in the rows matching the picks it depends on, and resolves its pick against those, as Grasshopper does in the solve. Picking one input narrows the inputs that depend on it without a solve. `by` names inputs that narrow the rows without being filled, `parents` which input each one narrows on, and an input that is also a repeat member narrows once per row. New export: `PickTable`. Needs a Selva plugin with Options Table; older plugins never send the field.

### Patch Changes

- 5c0adaf: A repeated input's dropdowns show the icons and thumbnails set in its `optionMedia`, as the same input does when it isn't repeated.

  A Repeat payload's own `options` give every row of its members that list, unless another payload fills the member. Needs a Selva plugin whose Repeat has the Options input.

## 7.1.0-beta.6

### Patch Changes

- 01eb0f4: Meshes that share a writer-minted id on one layer are one object: one outliner row (`SceneEntry.parts`), hidden, hovered, selected, clicked and framed together. A writer uses this for one object drawn in two materials. `setHover` also takes a list of targets.

## 7.1.0-beta.5

### Minor Changes

- e2e0bcb: Form lists that depend on other inputs, one solve per change. A `dynamicValueList` payload can carry an option table (`by`, `table`): the form looks it up against the value its `by` input shows, so changing that input switches the list without a solve. It can carry rows (`rows`, `members`): `TabLayout` draws the member inputs once per row, and a repeated input's value is one JSON object of row key to pick, so a pick stays with its row when the rows change.

  A payload with `resolvedInSolve` comes from an output wired into its Get Dynamic Value List, which resolves the pick in the same solve. The form shows that resolved pick (still offered: kept, otherwise the first option) and never sends a correction; the user's own pick stays in the values and comes back when it is offered again. Payloads without it keep the control's reconciler.

  New exports: `buildFormModel`, `FormModel`, `RepeatSpec`, `RepeatRow`, `resolvePick`, `resolvePicks`, `keepHiddenPicks`, `readRowPicks` and `withRowPick`. `DynamicValueListPayload` gains `by`, `table`, `rows`, `members` and `resolvedInSolve`. Needs a Selva plugin with Options By and Repeat; older plugins send none of these fields and behave as before.

## 7.1.0-beta.4

### Patch Changes

- Updated dependencies [e3c4338]
  - @selvajs/visualization@1.8.0-beta.2

## 7.1.0-beta.3

### Minor Changes

- 32a5f6f: Preview solves: a definition can make its files when someone downloads them instead of on every edit. The UI schema gains `previewSolves` (schema 2.20.0, off when absent), set by the builder's "Make files on download" switch. With it on, the page solves each edit as a preview, and the plugin skips the file components whose only consumers are Download outputs. The outcome lists those outputs as `deferred`, and a click on Download runs one full solve of the inputs on screen.

  `SolveOptions`, `SchedulerSolveOptions` and `GrasshopperComputeConfig` gain `solveMode` (`SolveMode`: `'preview' | 'full'`), sent to compute as `selvamode` for a preview only; the scheduler's cache key includes it. `SolveEngineSolveArgs.solveMode` is part of the single-flight key. `SolveBodySchema` gains `mode`, default `full`. `SolveOutcome` and `SolveResult` gain `deferred`. A `SolveFn` takes an optional third argument, `SolveCallOptions`. `SolveDriver.solve` takes `{ solveMode }`, and the new optional `solveFiles` runs the download solve outside the session. `SolveSession` gains `files`, `makeFiles()` and `cancelFiles()`. `OutputDisplay` reads them from a context `ComputeApp` sets. Needs the VektorNode compute fork 9.11.0 and a matching Selva plugin. Anything older ignores the mode and solves in full.

### Patch Changes

- Updated dependencies [32a5f6f]
  - @selvajs/schemas@5.4.0-beta.2

## 7.0.3-beta.2

### Patch Changes

- Updated dependencies [853051a]
  - @selvajs/compute@5.1.0-beta.0

## 7.0.3-beta.1

### Patch Changes

- Updated dependencies [b38182e]
  - @selvajs/schemas@5.3.1-beta.0

## 7.0.3-beta.0

### Patch Changes

- Updated dependencies [43a9046]
  - @selvajs/solve@2.1.0-beta.0
  - @selvajs/visualization@1.7.1-beta.0

## 7.0.2

### Patch Changes

- 8d47f38: A long cloud solve no longer finishes on "Done 0.0 s". The solve status kept restarting its clock on every progress update, so the time it showed only counted since the last one.

## 7.0.2-beta.0

### Patch Changes

- e9166a7: A long cloud solve no longer finishes on "Done 0.0 s". The solve status kept restarting its clock on every progress update, so the time it showed only counted since the last one.
- Updated dependencies [e9166a7]
  - @selvajs/visualization@1.7.0-beta.0

## 7.0.1

### Patch Changes

- 4b74938: The viewer works better on phones. A phone held sideways gets the parameters as a sheet on the right instead of the desktop columns. The viewer no longer runs under the drawer, so its tools button stays clear of the drawer handle. On touch, the viewer tools stay open until you tap elsewhere, and holding a tool shows its name. A tap just beside a thin or small object selects it, and a double-tap works on iOS too. The header is shorter on phones, and the footer drops the copyright line there.

## 7.0.1-beta.0

### Patch Changes

- 61ca6b3: The viewer works better on phones. A phone held sideways gets the parameters as a sheet on the right instead of the desktop columns. The viewer no longer runs under the drawer, so its tools button stays clear of the drawer handle. On touch, the viewer tools stay open until you tap elsewhere, and holding a tool shows its name. A tap just beside a thin or small object selects it, and a double-tap works on iOS too. The header is shorter on phones, and the footer drops the copyright line there.
- Updated dependencies [61ca6b3]
- Updated dependencies [61ca6b3]
  - @selvajs/visualization@1.6.1-beta.0

## 7.0.0

### Major Changes

- edb568d: A token-only design system, a reworked parameter panel and solve status, phone layouts, and host seams for the Rhino panel.

  **Removed or changed (check before upgrading)**

  - Tokens: `accent` / `accent-foreground` (use `hover` or `selected`), `sidebar-*`, `inputparam`, `outputparam` and `--radius` are gone, as are the alternate themes (`@selvajs/ui/styles/themes/*`, `ThemeSwitcher`, the theme store). Lint in `@selvajs/ui` rejects raw palette colours, arbitrary values and inline styles.
  - Components: `Alert` (use `Callout`) and `Card.Action` are removed. `FilterableDropdown` items take `iconClass` only. `ActionButton` loses `size`, and `variant` is `'default' | 'destructive'`. `PageContent` renders a `<div>`, not a `<main>`; don't wrap `ComputeApp` or `AppLayout` in another `<main>`.
  - `PresetLabels.saveButton` / `loadButton` become `saveMenuItem` / `loadMenuItem`, plus `saveConfirmButton`. The `expandPanel` / `collapsePanel` messages are gone.
  - `AppLayout` takes a required `showViewer`. `ComputeApp` shows the viewer only for `viewerOptions.enableRemote`. `Viewer`'s `isSolving` is deprecated and ignored.
  - `createSolvingIndicator` uses a fixed rule (hidden under 400 ms, shown at least 500 ms) and returns `slow`.

  **Added**

  - Surface roles (`raised`, `field`, `hover`, `selected`, `border-strong`, `faint-foreground`, shadows, `rounded-inner`) and utility tokens. Hanken Grotesk, self-hosted, as the UI typeface.
  - shadcn `Popover`, `Command`, `DropdownMenu`, `ToggleGroup`, `Empty`, `Spinner`, `InputGroup`; new variants on `Card`, `Dialog`, `Tabs` (`line`), `Button` (`xs`) and `Resizable.Handle`. `SeverityIcon` and `IssueList` unify message icons.
  - Parameter panel: borderless groups, responsive columns, one-box sliders, value-list `segmented` / `tiles` modes with icons and thumbnails, and a footer of Calculate plus one ⋯ menu holding presets and `panelActions` (`disabled`, `hint`, `solvesFirst`).
  - Solve status grows with the solve in `AppLayout`'s action row (`live`, `onabort`, `progressShownByHost`). Esc aborts a solve in every host.
  - Host seams: `freezesDuringSolve`, inline placements, one save and one pick function for files and downloads, `messages` overrides on `ComputeApp` (every visible string is in `ViewerMessages`, English and German), `onSolved(settlement)`, and `visibleInputItems`.
  - Geometry inputs and buttons render only where they work (the Rhino panel).
  - Viewer: one control dock with overflow, night mode, an in-viewer metadata card instead of a modal, and a fit button on touch. Phone drawer with half and full heights. `DataTableColumn.hideOnMobile`.
  - Charts use Plotly.js 4.1.2 with SRI, Selva's palette and font, and play animated figures; Plotly's cloud "Share chart" is off.

  **Fixed**

  - Contrast: field borders, focus rings and error text reach WCAG thresholds in both modes. Accessibility: landmarks and headings, persistent live regions for solve progress, 44 px touch targets, named sliders and colour inputs.
  - `AppShell` uses `dvh`, so iOS no longer hides the footer. Empty image and chart outputs stay hidden until data arrives. SVG outputs show on white. A WebP for an input that accepts PNG is sent as PNG. Closing a `Viewer` no longer loses its WebGL context twice.
  - Accepts SvelteKit 2 or 3 as a peer.

## 6.6.0-beta.20

### Minor Changes

- 17781ce: The solve status in `AppLayout`'s action row grows with the solve instead of appearing and disappearing. At rest it reads "Up to date", and a solve too short to show makes its dot ping once. Past 400 ms it becomes "Solving 0.6 s", and past 2 s a card with the current step, a progress bar and Abort, growing upward over the fields so the footer keeps its height. A solve that was shown ends on "Done · 3.4 s". The viewer no longer dims its model or runs a line along its bottom edge while solving.

  - `AppLayout` takes `live` and `onabort` for the card's progress and Abort, and `freezesDuringSolve` (as passed to `createSolvingIndicator`), which makes the status say Esc aborts instead of counting seconds.
  - `SolveMessages` takes `progressShownByHost`: its live view then shows only the messages a solve sends, leaving progress and Abort to the action row. Pass it when the definition solves on change (`schema.instanceSolve !== false`); with a Calculate button there is no solve status, so `SolveMessages` keeps showing progress.
  - `Viewer`'s `isSolving` and `isSlow` are deprecated and ignored.

### Patch Changes

- 17781ce: Chart outputs render with Plotly.js 4.1.2. Plotly 4's "Share chart" button, which uploads the figure to Plotly's cloud, is turned off. Figures made for Plotly 3 keep their look: scatter-matrix panels stay unlinked, removed `*mapbox` map traces become their `*map` replacements, and colours Plotly 4 rejects (hex without `#`, `hsv()`) are rewritten.

  Charts also use Selva's chart palette and font where the figure doesn't set its own, and animated figures (with `frames`) play.

## 6.6.0-beta.19

### Patch Changes

- 0b4e51e: Built on SvelteKit 3.

  - `@selvajs/selva`: nothing changes for a running deployment; `.env`, the start command and the proxy setup stay as they are. adapter-node 6 no longer reads `ORIGIN`, so Selva applies it itself: links, OAuth metadata and the form-CSRF check use `ORIGIN` when it is set, as before.
  - `@selvajs/server`: `isCrossSiteFormSubmission` takes an `origin` option for hosts that know their public origin better than `request.url` does.
  - `@selvajs/ui`: packaged with `@sveltejs/package` 3. The published output is unchanged and still supports SvelteKit 2 and 3.

## 6.6.0-beta.18

### Minor Changes

- 056cb01: One typeface, one content width, one dropdown.

  - **Hanken Grotesk is the UI typeface.** `base.css` loads it from `@fontsource-variable/hanken-grotesk` and sets `--font-sans`, so every app importing it (including the plugin UI embedded in the `.gha`) gets it self-hosted, no network fetch.
  - **`PageContent` is the shared page frame:** centred, `max-w-6xl`, page padding. It now renders a `<div>` instead of a `<main>`, because `AppShell` already provides the `<main>`. A consumer relying on full width can override it with `class`.
  - **`FilterableDropdown` gains `name`** (hidden input for a plain form post), **`size`** (`'default' | 'sm'`), **`aria-label`** and a per-item **`disabled`**.
  - **Selva:** settings, team, Library and Projects share one content width. The Projects page is a single scrolling column titled with the selected project, and new projects are created in a dialog. Every native `<select>` is now a `FilterableDropdown`, and lint rejects new ones. The landing page wires are easier to see and its hero is tighter.

## 6.6.0-beta.17

### Minor Changes

- 57189d6: Export `visibleInputItems(schema, values)`: the input items the form shows for these values, after item, group and tab visibility. For a host that repeats the form back, such as a summary before a commit.

## 6.6.0-beta.16

### Minor Changes

- ebae55e: One surface system for light and dark. Cards, rows, menus and fields sit on a fixed set of roles (canvas, surface, raised, well, field), hover and selection are overlays that work on any surface, and every field edge and slider track reaches 3:1 in both modes. Corners follow one concentric radius scale.

  New tokens: `raised`, `field`, `hover`, `selected`, `border-strong`, `faint-foreground`, `shadow-raised`, `shadow-popover`, `rounded-inner`. Removed: `accent` and `accent-foreground` (use `hover` or `selected`), the `sidebar-*` tokens, `inputparam`, `outputparam` and the `--radius` base variable. The alternate themes are gone too: the `@selvajs/ui/styles/themes/*` export, `ThemeSwitcher` and the theme store.

## 6.6.0-beta.15

### Minor Changes

- 3ff7284: Schema 2.19.0: an optional `viewerOptions.look` sets the look a definition opens in. A new `night` look lights the scene from what the model emits: a material carrying `emissive` and `emissiveIntensity` gets a shadow-casting point light and bloom. `emissiveLight` sets that light's intensity directly. The plugin's new Emissive Material component makes any material glow, from a colour and strength, or from a real source's Kelvin and Lumens.

### Patch Changes

- 3ff7284: A segmented input's selected option now stands out on dark panels, and a tile's label wraps to two lines instead of truncating.

## 6.6.0-beta.14

### Minor Changes

- a9a8704: Scene manager: hovering a row tints that object amber in the viewport, and selecting rows tints them with the selection color. A surface already close to the tint turns blue instead. Adds `setHover` and `selectEntries` to `ThreeViewer`.

## 6.6.0-beta.13

### Minor Changes

- b500603: Scene manager: hovering a row outlines that object in the viewport, and selecting rows tints them. Adds `setHover` and `selectEntries` to `ThreeViewer`.

## 6.6.0-beta.12

### Patch Changes

- a60f6f4: Image outputs show SVGs on white instead of a checkerboard when no background colour is set. Raster images keep the checkerboard so their transparency stays visible.

## 6.6.0-beta.11

### Minor Changes

- e0aa942: A solve that ends within 400 ms no longer shows a solving indicator. Once shown, the indicator stays for at least 500 ms so it never flashes. `createSolvingIndicator` replaces its averaged adaptive delay with this fixed rule, so a slow solve after a run of fast ones is no longer left without an indicator, and it now also returns `slow` (past 2 s). The viewer shows a thin progress bar along its top edge instead of blurring the model on every solve, and dims the stale result only while a solve is slow (`Viewer` `isSlow`, `AppLayout` `solveIsSlow`). `AppLayout` now hides the solving chip itself when the definition has a Calculate button, so hosts pass `createSolvingIndicator(...).show` without that check. In a host that freezes while it solves (the Rhino panel), the indicator shows on every solve, since a delay can't run there.

### Patch Changes

- e0aa942: Without a viewer, a layout narrower than 900px renders as one edge-to-edge column with the Calculate row pinned underneath, instead of a framed card in its own margins. Fixes the cramped look in a docked Rhino panel. Inline solve messages render as a footer row with their buttons beside the title, not as a framed card.
- e0aa942: Esc aborts a running solve and says so the same way in every host: the Rhino panel, a browser tab and Rhino.Compute. Before, a browser tab ignored Esc and only the panel showed the hint, and only after a slow solve. The live panel's Abort button and the Calculate button while solving show an Esc key, and the floating solving indicator reads "Esc aborts the solve" instead of "This can take a moment…".
- e0aa942: Closing a `Viewer` no longer logs "WebGL: INVALID_OPERATION: loseContext: context already lost". It released its WebGL context a second time after `dispose()` had already done so.

## 6.6.0-beta.10

### Patch Changes

- d5376af: Parsing a mesh batch whose geometry is byte-identical to an earlier one reuses its `BufferGeometry` and extracted edges, so a solve that only changed materials, names or layers neither re-decodes the scene nor uploads it to the GPU again. The cache owns those geometries: `updateScene` frees the GPU copy of every cached geometry the new scene doesn't draw, so switching back to a cached variant costs an upload but no decode. New `clearGeometryCache()` from `/parse` empties the cache; `Viewer` calls it when it is destroyed.

  Merging by material now gathers every group of a material, wherever it sits in the batch, into one mesh. The plugin keeps meshes in input order, so a material can head several groups.

## 6.6.0-beta.9

### Minor Changes

- 0cb9545: Schema 2.16.0: `ParamType` gains `geometry`, `point`, `line` and `plane` for Rhino's Get Geometry, Get Point, Get Line and Get Plane, and `CheckboxWidgetConfig` an optional `displayAs: 'button'`. The UI picks a geometry input's control from its `paramType` and renders geometry inputs and buttons only where they work: in Rhino, picking in the viewport and pressing a button. Selva leaves them out for now, and the definition solves with its own values there. Presets skip both. Only the Rhino panel picks; a browser tab shows what the panel picked. While a pick runs, the input says to pick in the viewport, Esc to cancel.
- 4125e70: A plugin older than this release saves a schema with geometry inputs or buttons without those elements: they are lost, the rest of the schema is kept. Update the plugin on every machine that edits the file.
- 6b7f1a5: `createSolvingIndicator` and `SolveMessages` take `freezesDuringSolve` for a host that can't repaint while it solves, such as a WebView inside Rhino: the indicator shows for every solve with no delay, and the live progress panel, which could only appear after the solve, gives way to an "Esc aborts the solve" hint. An empty `footerText` now hides the footer's copyright line. `AppLayout` takes `solvingIndicatorPlacement: 'inline'` to show the solving state as a chip in its action row instead of floating it over the bottom-left corner; inline, the chip carries the Esc hint. `SolveMessages` takes `placement: 'inline'` to sit in the flow instead of floating over the page, and `AppLayout` renders it above the action row through its `solveMessages` snippet.
- 07e6808: File inputs, preset import and every download (output files, archives, presets, viewer screenshots) now go through one save function and one pick function. In a browser nothing changes, except that picking the same file twice in a row now works. A host whose WebView can't download or show a file picker can install its own native dialogs.
- 33ef891: Schema 2.17.0: value lists gain `segmented` and `tiles` display modes and an optional `optionMedia` map that gives an option an icon or a thumbnail. The icons and thumbnails live in a new root `assets` table, keyed by a hash of their content, so the `.gh` carries each one once. Icons are stored as SVG path data and thumbnails as small WebP, JPEG or PNG data URIs. Each option shows one picture, its thumbnail or else its icon, in every display mode. A button row with more than six options shows as a dropdown. The plugin marks a schema that has assets as needing plugin 0.24.0, so an older plugin refuses it instead of saving it without them. `normalizeUISchemaCasing` keeps option names in `optionMedia` and asset ids as they are.

### Patch Changes

- ee51327: Light theme: cards are white and each group of inputs has a border, so it stands apart from the page. The primary colour is a little darker, so it reaches 4.5:1 as text and under white text.
- 8a60c6b: File inputs: a WebP picked or fetched for an input that also accepts PNG is sent as PNG. A fetched file counts as WebP by its content, so a URL with no extension or another one still converts. Grasshopper's PDF export can't read WebP; PNG keeps the transparency.

## 6.6.0-beta.8

### Patch Changes

- 7304b28: Internal cleanup of `@selvajs/compute` with no API change. Two things are visible:

  - Transport errors share one `context` shape (`serverUrl`, `url`, `endpoint`, `requestId`, `requestSize`, plus `timeoutMs` on a timeout), so some errors carry more keys than before. Input parse messages name an unnamed input `"unknown"`.
  - `@selvajs/ui`'s file download decodes base64 with `decodeBase64ToBinary`, so invalid base64 throws a `ComputeError` with code `ENCODING_ERROR` instead of a `DOMException`.

- Updated dependencies [7304b28]
- Updated dependencies [414e9bc]
- Updated dependencies [9a7d371]
- Updated dependencies [9a7d371]
  - @selvajs/compute@5.0.0-beta.2
  - @selvajs/solve@2.0.0-beta.4

## 6.6.0-beta.7

### Minor Changes

- 3890e17: Phone and touch fixes for the viewer and the app shell:

  - Tapping a mesh with metadata opens a card inside the viewer instead of a modal dialog. The modal locked the page, and on touch a quick tap outside often failed to close it, leaving the viewer frozen. The card closes on a background tap, on selecting an object without metadata, or when a new solve arrives; its close button also clears the selection highlight.
  - On touch devices a fit-to-view button sits next to the viewer's tools button. The tools button and logo no longer sit higher on phones to clear the drawer handle.
  - The phone parameter drawer has a half and a full height. At half height the viewer resizes to the space above it, un-blurred, so the model stays visible while inputs change. Tap the handle to step closed → half → full → closed, or swipe it. The handle reads "Parameters" when there are several tabs.
  - `AppShell` uses `dvh` instead of `100vh`, so iOS no longer hides the footer and drawer handle behind its toolbar. `--page-px` is 1rem below 640px.
  - `PageHeader` truncates the title and hides the brand name next to a title on phones. `SideNav` becomes a scrolling strip above the content below 640px. `SectionHeader` stacks its actions under the title.
  - Dialogs keep a 1rem gutter even when the caller passes a `max-w-*`, alert dialogs scroll when taller than the screen, and `Drawer` is capped at the screen width.
  - The output copy button and chart toolbar, hover-only before, are always visible on touch devices.
  - Native `<select>` elements get a drawn chevron with its own right gutter. The browser's arrow sat on the border at the `px-2`/`px-3` padding every caller uses.
  - `DataTableColumn` takes `hideOnMobile` to drop a column below 640px, and a column without a `width` is `minmax(0, 1fr)` so long values truncate instead of widening their row.

### Patch Changes

- Updated dependencies [3890e17]
  - @selvajs/visualization@1.6.0-beta.0

## 6.6.0-beta.6

### Minor Changes

- a0e6628: `AppLayout` takes a required `showViewer` prop instead of reading the schema's viewer flags itself, so each host decides from its own switch. `ComputeApp` shows the 3D viewer only when `viewerOptions.enableRemote` is set; `enableLocal`, which belongs to the plugin's local preview, no longer turns it on.

### Patch Changes

- 5b67744: Charts load Plotly with a Subresource Integrity hash, so a changed file on the CDN is refused instead of run. `loadScript` takes an `integrity` option.
- Updated dependencies [594da9c]
- Updated dependencies [a0e6628]
- Updated dependencies [a0e6628]
  - @selvajs/compute@4.3.0-beta.1
  - @selvajs/schemas@5.3.0-beta.0

## 6.6.0-beta.5

### Minor Changes

- daf8a99: The panel footer is Calculate plus one ⋯ menu. Saving and loading inputs, and every `panelActions` entry, are items in that menu instead of a row of buttons; on a phone the menu sits in the drawer's pinned footer, so saving and loading are reachable there too.

  - `PresetLabels`: `saveButton` and `loadButton` become `saveMenuItem` and `loadMenuItem` ("Save inputs…", "Load inputs…"); the save dialog's confirm button reads the new `saveConfirmButton`. Dialog copy says "inputs" instead of "parameter state".
  - `ActionButton`: `size` is gone and `variant` is `'default' | 'destructive'`; `hint` shows under the item's label.
  - `CalculateButton` takes a `trailing` snippet, drawn beside the button in its row.
  - New message `moreActions` names the menu.

- daf8a99: `ComputeApp` takes `messages?: Partial<ViewerMessages>`, layered over the `lang` catalog, so a host can reword any string of the app's chrome or supply every string for a language without a built-in catalog. The overrides reach every component inside, the viewer included. `setLocaleContext` takes the same overrides as an optional second getter, for a host that provides the locale at its root or uses `Viewer` on its own.

  Every user-visible string the compute app renders now comes from `ViewerMessages`, with English and German entries: image, chart, file and text outputs, the file, number, text and dropdown inputs, the footer's message counts and copyright line, the message-centre dialog, the dialog close button, the theme toggle, the viewer's display looks and `ErrorScreen`. A `{name}` in a message is a placeholder the component fills in; pairs ending in `One`/`Other` are singular and plural.

- daf8a99: `ActionButton` (the `panelActions` prop) takes `disabled?: boolean` and `hint?: string`. The hint is a short line under the button, linked to it with `aria-describedby`, so a host can show an action as unavailable with its reason instead of hiding it. In click-to-calculate mode the calculate button now sits above the panel actions, in the order they are used. On a phone the panel actions and the calculate button are pinned in the drawer's footer instead of following the last field.
- daf8a99: - `ComputeApp` takes `onSolved(settlement)`, called once per settled solve.
  - A `panelActions` entry can set `solvesFirst`: picking it solves when the inputs changed (or waits for a running or held solve), then runs `onclick` with the applied result. A refused or failed solve skips the action; its messages already show. While inputs are stale the item reads "Calculates first" unless it has its own `hint`.
  - `useSolveSession` forwards `ensureSolved`, `onSettled` and `reportAborted`; `SolveSettlement` is exported.

### Patch Changes

- daf8a99: Accessibility fixes in the compute app. The layout's root is now the page's `<main>` landmark, so don't wrap `ComputeApp` or `AppLayout` in another `<main>`. Each panel has a visually hidden `h2` named after its tab, and each group title is an `h3` around its collapse button, with the group description outside the button. Solve progress is announced through live regions that stay mounted (the solving indicator, the live solve panel's current step, and the calculate button's start and finish), since a region created together with its text is not read out. The field help button and the dialog close button are 24×24 px, with a 44 px hit area on touch; on touch the panel's buttons, inputs and selects are at least 44 px tall. Slider thumbs and colour inputs are named by their field label, the phone drawer's handle is named by its visible label (the `expandPanel`/`collapsePanel` messages are gone; `aria-expanded` carries the state), and the drawer's fields are inert while it is closed. The page footer stays on one line at 320 px.
- daf8a99: Stronger contrast for control boundaries, focus and error text in `base.css`. `--input` is `oklch(0.62 0 0)` in light mode (was `oklch(0.91 0 0)`, about 1.3:1) and `oklch(1 0 0 / 36%)` in dark mode (was 12%), at least 3:1 against background, card and muted, so field borders and unchecked boxes stay visible. `--ring` and `--sidebar-ring` are `oklch(0.55 0 0)` in light mode (was 0.67), and every primitive now draws its focus ring at full opacity instead of 50%, so the ring reaches 3:1 too; destructive buttons and badges use the same ring as the rest. Light `--destructive` is `oklch(0.55 0.19 27)` (was `oklch(0.6 0.18 27)`), so error text reaches 4.5:1.
- daf8a99: Plainer default wording for people who don't know how the app computes: the calculate button reads "Berechnen" (it said "Zum Berechnen klicken", wrong on a touch screen), a finished solve reads "Berechnet" instead of "Aktuell", the solving indicator's subtitle no longer names Grasshopper ("This can take a moment…" / "Das kann einen Moment dauern…"), and loading reads "Loading…" / "Wird geladen…" rather than mentioning a schema.
- daf8a99: An image or chart output without data no longer draws an empty "waiting" box: it stays hidden until a solve returns its data, and a group, tab or side pane holding nothing else closes with it, so an unsolved preview no longer takes a third of the screen. While a returned image is still decoding, its frame shows a loading indicator. A dynamic value list output, which never draws, no longer leaves an empty cell in its group.
- Updated dependencies [daf8a99]
  - @selvajs/solve@1.3.0-beta.2

## 6.6.0-beta.4

### Patch Changes

- ef94b55: `DropdownMenu` and `Popover` content now animates open and closed, an open submenu's trigger stays highlighted, and a joined `ToggleGroup` rounds its outer corners and shares one border between items. These styles keyed on attributes bits-ui never sets; they now read its `data-state` and `data-orientation`.

## 6.6.0-beta.3

### Patch Changes

- Updated dependencies [90ba461]
  - @selvajs/compute@4.2.2-beta.0

## 6.6.0-beta.2

### Minor Changes

- bc2d943: The design system now styles only through theme tokens, and its lint rules are errors in `@selvajs/ui`: a raw palette color, an arbitrary value, an inline style or a restyled primitive fails the build.

  - New tokens in `styles/base.css`: `text-2xs`, `max-w-screen-inset`, `max-h-dialog`, `no-scrollbar`, `no-spinner`, `rounded-inherit`, `shadow-sheet` for bottom sheets, `bg-overlay` for modal scrims, and `destructive-foreground`.
  - New shadcn components: `Popover`, `Command`, `DropdownMenu`, `ToggleGroup`, `Empty`, `Spinner` and `InputGroup`, which matches `Input`'s height and surface. The slider's value box is now an input group instead of hand-written CSS. `FilterableDropdown` is now a shadcn combobox, `ViewToggle` a toggle group, `StateDisplay` an empty state, and the viewer's tools menu uses checkbox and radio items.
  - `SeverityIcon`, `IssueList` and the `severity` map give errors, warnings and notes one icon and one color everywhere: `Callout`, the solve messages, the message centre and preset validation.
  - New variants instead of class overrides: `Card` `flush`, `Dialog.Content` `flush`, `Dialog.Title` `size="sm"`, `Tabs` `line`, `Button` `size="xs"`, `AlertDialog.Action` `variant`, and `Resizable.Handle` `line={false}`.
  - Removed `Alert` (use `Callout`) and `Card.Action`. `FilterableDropdown` items take `iconClass` only; `iconStyle` is gone.
  - Fixed: the solving indicator's slide-in and the viewer's fade-in now animate, the scene manager's scrollbar color applies, and `StateDisplay` text is readable in light mode.

- bc2d943: Cleaner parameter panel for definitions with many inputs. Each group is one borderless card on a tinted panel background instead of a bordered card with a grey header, so inputs get more of the panel's width. Multi-column groups drop columns as the panel narrows instead of squeezing every field. Checkboxes sit on one row with their label. A slider is one box with its typed value on the left and the track on the right, at the same height as a number input, so mixed rows line up. Help icons show on hover. The min/max hint no longer shows on sliders, and on number boxes it appears beside the label only while the box has focus. The tab bar uses an underline style with scroll buttons when tabs overflow. `Tabs.List` and `Tabs.Trigger` take a `variant: 'default' | 'line'` prop.

## 6.5.1-beta.1

### Patch Changes

- 4716a53: Accept SvelteKit 3 as a peer (`@sveltejs/kit: ^2 || ^3`). The package only imports `$app/state`, which Kit 3 keeps.

## 6.5.1-beta.0

### Patch Changes

- @selvajs/solve@1.2.3-beta.0

## 6.5.0

### Minor Changes

- 78727bf: Tabs take an optional `visible` flag (schema 2.15.0); `visible: false` hides the tab. A tab whose groups are all hidden is hidden too, and a side panel with no visible tabs collapses away.

## 6.4.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.

## 6.4.0

### Minor Changes

- 5bff576: Add `SolveMessages`: one panel for what a solve reports. While solving it shows live diagnostics and progress with Abort; afterwards Discard/Continue for warnings, Dismiss for a blocked solve, and remarks that fade out.

  Only a Selva Message component interrupts the user. Other Grasshopper messages go to the footer message centre; `AppShell`, `PageFooter` and `ComputeMessagesDialog` take a `diagnostics` prop so remarks are listed and counted. `ComputeApp` takes an `events` source for live events. `useSolveSession` exposes the new session state and disposes the session with its component.

## 6.3.2

### Patch Changes

- cf41e54: chore(deps): bump the npm group across 1 directory with 26 updates

## 6.3.1

### Patch Changes

- ff73858: Fix the scene panel crashing with `each_key_duplicate` on scenes holding duplicate object identities

  `SceneEntry.key` is a _visibility_ key, and it is deliberately not unique: an object with no
  writer-minted id falls back to name + layer, so two identity-less meshes sharing both collide, and
  that collision is what makes them hide together. The panel keyed its `{#each}` on it anyway, so any
  scene containing such a pair took Svelte's `each_key_duplicate` error and the whole scene manager
  failed to open — intermittently, since it depended on what the last solve happened to produce.

  Entries now also carry `rowKey`: the same identity, with repeats suffixed (`key`, `key#1`, `key#2`)
  so it is unique across one `getSceneEntries` call. The panel keys rows on that and still reads
  `key` for hiding and selection, so colliding objects keep hiding together as before.

## 6.3.0

### Minor Changes

- f24ae8d: Wire up merged-mesh picking, the new looks, and outliner expand/collapse-all

  `Viewer.svelte` and `SceneManager.svelte` pick up the per-member selection from
  `@selvajs/visualization`'s merged picking — clicking into a merged mesh now reports the one part
  under the cursor, not the whole group, in both the highlight and the metadata dialog. The look
  picker gains Line Art alongside the existing styles, with readable labels for the ones that don't
  title-case cleanly (`xray` → "X-Ray"). Sunlight, shadows and ambient occlusion are on by default
  now (previously off for this app specifically) — a look's own settings carry them, and IBL alone
  made a box read as a flat white silhouette. The outliner's "Expand all" / "Collapse all" join the
  existing per-layer expand/collapse. The 2D/3D camera toggle is relabelled "Orthographic camera" /
  "Perspective camera" to say what it actually switches.

### Patch Changes

- 4e24b20: Follow the mesh identity rename: metadata dialogs exclude `id`, not `sourceComponentId`/`originalIndex`

  No behavior change for a normal mesh — this only affects what the metadata panel hides, matching
  the field `@selvajs/visualization` now stamps on `userData`.

## 6.2.0

### Minor Changes

- 90e448d: Add `ConfirmDialog` and `Callout` primitives, and guard destructive actions behind confirmation

  `AppShell` and `SideNav` gain navigation and branding slots, and `ComputeApp` wires them through.

## 6.1.2

### Patch Changes

- 6fa6b27: Three small fixes found in the open-issue backlog.

  The solve client serialized the input values a second time on every solve just to print their size. `JSON.stringify(values).length` ran unconditionally while the log line it fed was behind the `debug` flag, so a potentially MB-scale tree was walked and thrown away on every request in production. The measurement moved inside the `debug` block.

  Dialogs cap at `max-h-[85dvh]` and scroll internally. The content primitive set no height bound, so a dialog with a long member list or many form fields grew past the viewport instead of scrolling — the top and bottom, including the confirm button, became unreachable.

  Two index gaps in the Supabase schema. Definition lists sort on `created_at` under a `project_id` filter with only a `project_id` index behind them, so each project page sorted its slice in memory; a composite `(project_id, created_at desc)` covers both. And `SupabaseAuditQuery` paginates keyset-style on `(occurred_at desc, id desc)` while the three audit indexes stopped at `occurred_at`, leaving the tie-breaker to a sort — each is replaced by one carrying `id`.

## 6.1.1

### Patch Changes

- fe4cbec: Make the viewer's branding logo watermark larger so it stays legible.

  The watermark was capped at `h-8`/`max-w-32` (`sm:h-10`), which rendered wide wordmark logos too small to read. It now scales to `h-10`/`max-w-40`, and `sm:h-14`/`sm:max-w-56` on larger viewports.

## 6.1.0

### Minor Changes

- 3e784c6: Expose the edge overlay through `ViewerConfig`.

  `Viewer` can already draw edge overlays on solved meshes, but nothing let a host
  decide whether they start on. `ViewerConfig.showEdges` (optional, default `false`)
  now sets the initial state of both the overlay and its display-menu checkmark, so
  an embedder that wants edges visible on first paint no longer has to ship a
  click.

  ```svelte
  <Viewer config={{ showEdges: true }} />
  ```

  The runtime toggle in the display menu is unchanged.

## 6.0.0

### Major Changes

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

- 4512068: The solve session moves out of `@selvajs/visualization` into `@selvajs/solve/client`.

  `@selvajs/visualization` is now **mesh conversion + viewer, and nothing else**. The session was a
  schema-driven form state machine that typed meshes as `unknown` and never inspected one — its
  presence was why the package couldn't be described in a sentence. With it gone the package also
  drops its last Selva dependency (`@selvajs/schemas`), so every sub-path needs only `three`,
  `rhino3dm` and `fflate`.

  **Breaking — `@selvajs/visualization`:**

  - **The `/session` sub-path export is removed.** Import from `@selvajs/solve/client` instead
    (`createSolveSession`, `createRequestResponseDriver`, `SolveDriver`, `SolveReporter`,
    `createSolveMemo`, `stableInputKey`, the external-input storage helpers, the pure
    `solve-session-core` transitions). `SolveFn`/`SolveResult` come from `@selvajs/solve/shared`.
  - The root barrel no longer re-exports any of the above.
  - `@selvajs/ui` re-exports all of it unchanged, so hosts importing from `@selvajs/ui` or
    `@selvajs/ui/public` need no edit.

  **Renamed — `createComputeThrottle` → `createAsyncThrottle`** (`isComputing` → `isRunning`). It is
  generic over `T`, takes any `(values, signal) => Promise<void>`, and mentions neither Rhino.Compute
  nor HTTP nor geometry — plugin-ui drives it over a WebSocket. The old name said "compute" only
  because of where the file happened to live.

  **Mesh ownership is now injected, not assumed.** `SolveResult<TMesh>` is opaque and the result memo
  no longer imports `three`; the clone/dispose rules are a `MeshPolicy` passed in. The three.js
  implementation is `meshPolicy`, newly exported from `@selvajs/visualization/parse`:

  ```ts
  import { meshPolicy } from '@selvajs/visualization/parse';
  const driver = createRequestResponseDriver(onSolve, () => session, { meshPolicy });
  ```

  `ComputeApp` wires this for you. A custom driver must pass it, or a memo hit will serve geometry the
  viewer already disposed. `createSolveMemo(max)` accordingly becomes
  `createSolveMemo({ max, meshPolicy })`.

  **Fixed while extracting it:** the memo's mesh clone copied `geometry.userData` **by reference**, so
  a cloned geometry shared the cross-solve geometry cache's ownership flag. `clearScene` skips flagged
  geometries (the cache disposes those itself), which meant nothing ever freed the memo's clones. The
  clone now copies `userData` before dropping the flag, and `releaseSceneObjects` refuses to dispose
  genuinely cache-owned geometry.

- 4512068: Make the reported `SolveResult` reachable from a `ComputeApp` host, so a commit path can pair the
  artifact it persists with the inputs that produced it.

  `source` and `values` travel correctly through the request/response driver's memo, but stopped at the
  session: `applySolveResult` merged `outputs` and discarded the rest, and `ComputeApp`'s only outbound
  seam was `onReady({ loadValues })`. So a host wanting the pair had to capture it inside its own
  `SolveFn` — which a memo hit never calls. Solve A, solve B, scrub back to A: the memo serves A, the
  viewer shows A, and the host commits B's geometry.

  `SolveSession` now exposes `lastResult: RetainedSolveResult | null` — the last reported result minus
  its meshes — and `ComputeApp` hands out `getLastResult()` alongside `loadValues`. Because the session
  fills it in `report()`, a memo hit populates it exactly like a fresh solve.

  Meshes are dropped from the retained slice rather than kept: they are GPU-backed and the viewer
  disposes what it renders on the next scene update, so retaining them would hand out disposed
  instances with no policy governing them. Live meshes stay on `session.meshes`. `rebuild()` nulls
  `lastResult` for the same reason it clears the driver memo; `reportError` deliberately leaves it, as
  the viewer still shows the geometry that produced it.

  `values` remains driver-supplied and absent on push transports (the plugin's WebSocket driver cannot
  attribute an unsolicited frame to a request) — documented on `SolveDriver` and `SolveResult`.

- 4512068: **`Sub Folder` now names the download archive, so one output can produce several zips.** This
  changes what existing definitions download, without any authoring change — read the migration note
  below before releasing.

  The `Sub Folder` input on the Grasshopper file components (`Geometry To File`, `Data To File`,
  `Block To File`, `File From Path`, `Render PDF`, `Render SVG`) gains `::` as a nesting separator,
  matching Rhino's layer syntax. The **first segment is the root**, and it names the archive instead
  of becoming a folder inside it:

  | `Sub Folder`          | Downloads as                          |
  | --------------------- | ------------------------------------- |
  | _(empty)_             | `<widget>.zip` → `model.3dm`          |
  | `Panels`              | `Panels.zip` → `model.3dm`            |
  | `ROOT::Panels`        | `ROOT.zip` → `Panels/model.3dm`       |
  | `ROOT::First::Second` | `ROOT.zip` → `First/Second/model.3dm` |

  Files sharing a root travel in one archive; **distinct roots produce separate archives.** Two
  components writing `ROOT::Panels` and `OTHERROOT::Panels` into the same Context Bake now download as
  `ROOT.zip` and `OTHERROOT.zip`. This is the point of the change — it makes grouping authorable from
  the file components, which is the only place a Hops Context Bake leaves you any control.

  Roots are matched literally, so `ROOT` and `Root` are two different archives. Folder names are
  case-sensitive on Linux and macOS, and silently merging them would be its own surprise.

  ## Migration

  **A definition whose files use two or more distinct `Sub Folder` values now downloads as several
  zips instead of one.** Nothing is lost — the same files with the same relative structure — but the
  count of downloaded archives changes, their names change, and one folder level moves out of the
  archive into its name:

  ```diff
    # Sub Folder = "Panels" on one component, "Frames" on another
  - files.zip
  -   Panels/a.3dm
  -   Frames/b.3dm
  + Panels.zip
  +   a.3dm
  + Frames.zip
  +   b.3dm
  ```

  To keep a single archive, give those components a shared root: `Group::Panels` and `Group::Frames`
  download as one `Group.zip` containing `Panels/a.3dm` and `Frames/b.3dm`.

  Definitions that leave `Sub Folder` empty are unaffected — still one flat archive named after the
  output widget.

  Browsers may prompt before saving more than one file per click ("Allow this site to download
  multiple files?"). That is inherent to producing several archives from one gesture.

  ## Fixes

  **`::` used to fail outright.** Baking to disk passed the raw value to `Directory.CreateDirectory`,
  which throws `IOException` on Windows because `:` is illegal in a directory name; the web path
  produced a literal folder named `ROOT::Panels`. Neither did what anyone typing it would expect, so
  no definition can have depended on the old behaviour. `/` and `\` are now accepted as separators
  too, and `.`, `..` and drive-letter segments are dropped on both paths.

  **The output widget's folder tree split on `/` only.** A `::` value rendered as one folder named
  after the separator — `Main::Panels` and `Main::Frames` showed as two sibling folders rather than
  one `Main` with two children, disagreeing with the archive the download actually produced. The
  tree and its duplicate-name check now use the same segmentation as the archive
  (`subFolderSegments`, exported from `@selvajs/compute/core` so a host rendering its own tree can
  agree with it).

  **File `metadata` reached cloud consumers but never local ones.** The WebSocket collector built its
  payload by hand and omitted the field, so the same definition returned metadata through
  Rhino.Compute and dropped it through the plugin's local server.

  **`additionalFiles` were dropped when every file had a root.** They attached only to the rootless
  archive, which does not exist in that case. They now ride with the first archive, and extras with no
  files at all still produce one.

  ## API

  New on `@selvajs/compute/core`:

  - `downloadFileDataByRoot(files, fallbackName, additionalFiles?)` — the per-root archive split.
    `fallbackName` names the archive for files with no root.
  - `groupFilesByRoot(files)` — just the grouping, no DOM. For consumers that write files themselves
    rather than zipping them; `downloadFileData` is browser-only and throws in Node, this is not.
  - `subFolderSegments(subFolder)` — the folder segments of one value. For rendering a tree that
    matches the archive.

  `downloadFileData` is unchanged and still exported.

  `@selvajs/ui`'s `downloadFiles` keeps its signature — its second argument is now the fallback name
  used only when files carry no root. The grouping logic it briefly owned moved into
  `@selvajs/compute`, where the `Sub Folder` convention already lived; a copy in the UI package would
  have been a third place to keep in sync with the plugin and the archive sanitizer.

- 4512068: `onViewerReady` on `<Viewer>` and `<ComputeApp>` hands the live three.js viewer to the host, so an
  app can draw into the same scene the solve renders into — a point cloud, draft lines, annotations —
  and register pointer tools. Return a cleanup function to tear down what you added. Previously the
  viewer handle died inside `onMount` and nothing could reach it.

  `ComputeApp`'s `onReady` also gains `getSession()`, so a host can drive solves from its own state
  (`setValue`/`solve`) and react to results, rather than only pushing values in through `loadValues`.

  The viewer-app types (`ThreeViewer`, `PointerTool`, `ToolRegistry`, `LabelLayer`, …) and the scene
  ownership helpers are re-exported from the public entrypoint so hosts can annotate without adding a
  direct `@selvajs/visualization` dependency.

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

### Patch Changes

- 4512068: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.
- 4512068: Drop the `rhino3dm` dependency. Curves now arrive pre-tessellated from the plugin, so the demo's
  lazy WASM loader is gone and nothing in this package needs it. No public API change — the loader
  lived in `src/demo/`, which is not exported.

  The demo fixture's curve items carried openNURBS blobs that only rhino3dm could decode; they now
  carry `points` baked with the same tessellation, so the demo renders identically.

- 4512068: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

- 4512068: Fix a type error in `Viewer.svelte`: its `onMeshMetadataClicked` handler declared its parameter as
  `Record<string, string>`, but the callback receives a Three.js object's `userData`, typed
  `Record<string, unknown>`. Callback parameters are checked contravariantly, so the narrower
  annotation failed to assign and `svelte-check` errored on the package.

  The handler now takes `Record<string, unknown>` and coerces the object name with `String(… ?? '')`
  before falling back to the localized placeholder. Nothing downstream changes shape —
  `hasUsefulMetadata`, `selectedMeshMetadata` and `MeshMetadataDialog` all already accept
  `Record<string, any>`.

## 6.0.0-beta.8

### Minor Changes

- f8560f1: **`Sub Folder` now names the download archive, so one output can produce several zips.** This
  changes what existing definitions download, without any authoring change — read the migration note
  below before releasing.

  The `Sub Folder` input on the Grasshopper file components (`Geometry To File`, `Data To File`,
  `Block To File`, `File From Path`, `Render PDF`, `Render SVG`) gains `::` as a nesting separator,
  matching Rhino's layer syntax. The **first segment is the root**, and it names the archive instead
  of becoming a folder inside it:

  | `Sub Folder`          | Downloads as                          |
  | --------------------- | ------------------------------------- |
  | _(empty)_             | `<widget>.zip` → `model.3dm`          |
  | `Panels`              | `Panels.zip` → `model.3dm`            |
  | `ROOT::Panels`        | `ROOT.zip` → `Panels/model.3dm`       |
  | `ROOT::First::Second` | `ROOT.zip` → `First/Second/model.3dm` |

  Files sharing a root travel in one archive; **distinct roots produce separate archives.** Two
  components writing `ROOT::Panels` and `OTHERROOT::Panels` into the same Context Bake now download as
  `ROOT.zip` and `OTHERROOT.zip`. This is the point of the change — it makes grouping authorable from
  the file components, which is the only place a Hops Context Bake leaves you any control.

  Roots are matched literally, so `ROOT` and `Root` are two different archives. Folder names are
  case-sensitive on Linux and macOS, and silently merging them would be its own surprise.

  ## Migration

  **A definition whose files use two or more distinct `Sub Folder` values now downloads as several
  zips instead of one.** Nothing is lost — the same files with the same relative structure — but the
  count of downloaded archives changes, their names change, and one folder level moves out of the
  archive into its name:

  ```diff
    # Sub Folder = "Panels" on one component, "Frames" on another
  - files.zip
  -   Panels/a.3dm
  -   Frames/b.3dm
  + Panels.zip
  +   a.3dm
  + Frames.zip
  +   b.3dm
  ```

  To keep a single archive, give those components a shared root: `Group::Panels` and `Group::Frames`
  download as one `Group.zip` containing `Panels/a.3dm` and `Frames/b.3dm`.

  Definitions that leave `Sub Folder` empty are unaffected — still one flat archive named after the
  output widget.

  Browsers may prompt before saving more than one file per click ("Allow this site to download
  multiple files?"). That is inherent to producing several archives from one gesture.

  ## Fixes

  **`::` used to fail outright.** Baking to disk passed the raw value to `Directory.CreateDirectory`,
  which throws `IOException` on Windows because `:` is illegal in a directory name; the web path
  produced a literal folder named `ROOT::Panels`. Neither did what anyone typing it would expect, so
  no definition can have depended on the old behaviour. `/` and `\` are now accepted as separators
  too, and `.`, `..` and drive-letter segments are dropped on both paths.

  **File `metadata` reached cloud consumers but never local ones.** The WebSocket collector built its
  payload by hand and omitted the field, so the same definition returned metadata through
  Rhino.Compute and dropped it through the plugin's local server.

  **`additionalFiles` were dropped when every file had a root.** They attached only to the rootless
  archive, which does not exist in that case. They now ride with the first archive, and extras with no
  files at all still produce one.

  ## API

  New on `@selvajs/compute/core`:

  - `downloadFileDataByRoot(files, fallbackName, additionalFiles?)` — the per-root archive split.
    `fallbackName` names the archive for files with no root.
  - `groupFilesByRoot(files)` — just the grouping, no DOM. For consumers that write files themselves
    rather than zipping them; `downloadFileData` is browser-only and throws in Node, this is not.

  `downloadFileData` is unchanged and still exported.

  `@selvajs/ui`'s `downloadFiles` keeps its signature — its second argument is now the fallback name
  used only when files carry no root. The grouping logic it briefly owned moved into
  `@selvajs/compute`, where the `Sub Folder` convention already lived; a copy in the UI package would
  have been a third place to keep in sync with the plugin and the archive sanitizer.

## 6.0.0-beta.7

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

## 6.0.0-beta.6

### Minor Changes

- d747039: `onViewerReady` on `<Viewer>` and `<ComputeApp>` hands the live three.js viewer to the host, so an
  app can draw into the same scene the solve renders into — a point cloud, draft lines, annotations —
  and register pointer tools. Return a cleanup function to tear down what you added. Previously the
  viewer handle died inside `onMount` and nothing could reach it.

  `ComputeApp`'s `onReady` also gains `getSession()`, so a host can drive solves from its own state
  (`setValue`/`solve`) and react to results, rather than only pushing values in through `loadValues`.

  The viewer-app types (`ThreeViewer`, `PointerTool`, `ToolRegistry`, `LabelLayer`, …) and the scene
  ownership helpers are re-exported from the public entrypoint so hosts can annotate without adding a
  direct `@selvajs/visualization` dependency.

## 6.0.0-beta.5

### Patch Changes

- a011c5e: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

## 6.0.0-beta.4

### Patch Changes

- 0e2c428: Clean up published tarballs. The monorepo-internal `source` export condition is renamed to `selva-source` so it can never collide with a consumer resolving the common `source` condition; published packages no longer ship raw `src/` TypeScript or compiled test files. Publish-time manifest rewriting is gone — the committed package.json is what ships, gated by `publint --strict` and a tarball contents check.

## 6.0.0-beta.3

### Patch Changes

- Updated dependencies [5292563]
  - @selvajs/schemas@5.0.0-beta.0

## 6.0.0-beta.2

### Patch Changes

- 9f60b66: Drop the `rhino3dm` dependency. Curves now arrive pre-tessellated from the plugin, so the demo's
  lazy WASM loader is gone and nothing in this package needs it. No public API change — the loader
  lived in `src/demo/`, which is not exported.

  The demo fixture's curve items carried openNURBS blobs that only rhino3dm could decode; they now
  carry `points` baked with the same tessellation, so the demo renders identically.

## 6.0.0-beta.1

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

### Minor Changes

- b9c9d6a: Make the reported `SolveResult` reachable from a `ComputeApp` host, so a commit path can pair the
  artifact it persists with the inputs that produced it.

  `source` and `values` travel correctly through the request/response driver's memo, but stopped at the
  session: `applySolveResult` merged `outputs` and discarded the rest, and `ComputeApp`'s only outbound
  seam was `onReady({ loadValues })`. So a host wanting the pair had to capture it inside its own
  `SolveFn` — which a memo hit never calls. Solve A, solve B, scrub back to A: the memo serves A, the
  viewer shows A, and the host commits B's geometry.

  `SolveSession` now exposes `lastResult: RetainedSolveResult | null` — the last reported result minus
  its meshes — and `ComputeApp` hands out `getLastResult()` alongside `loadValues`. Because the session
  fills it in `report()`, a memo hit populates it exactly like a fresh solve.

  Meshes are dropped from the retained slice rather than kept: they are GPU-backed and the viewer
  disposes what it renders on the next scene update, so retaining them would hand out disposed
  instances with no policy governing them. Live meshes stay on `session.meshes`. `rebuild()` nulls
  `lastResult` for the same reason it clears the driver memo; `reportError` deliberately leaves it, as
  the viewer still shows the geometry that produced it.

  `values` remains driver-supplied and absent on push transports (the plugin's WebSocket driver cannot
  attribute an unsolicited frame to a request) — documented on `SolveDriver` and `SolveResult`.

### Patch Changes

- b9c9d6a: Fix a type error in `Viewer.svelte`: its `onMeshMetadataClicked` handler declared its parameter as
  `Record<string, string>`, but the callback receives a Three.js object's `userData`, typed
  `Record<string, unknown>`. Callback parameters are checked contravariantly, so the narrower
  annotation failed to assign and `svelte-check` errored on the package.

  The handler now takes `Record<string, unknown>` and coerces the object name with `String(… ?? '')`
  before falling back to the localized placeholder. Nothing downstream changes shape —
  `hasUsefulMetadata`, `selectedMeshMetadata` and `MeshMetadataDialog` all already accept
  `Record<string, any>`.

- Updated dependencies [b9c9d6a]
- Updated dependencies [b9c9d6a]
  - @selvajs/solve@1.0.0-beta.5

## 6.0.0-beta.0

### Minor Changes

- 8b2c168: The solve session moves out of `@selvajs/visualization` into `@selvajs/solve/client`.

  `@selvajs/visualization` is now **mesh conversion + viewer, and nothing else**. The session was a
  schema-driven form state machine that typed meshes as `unknown` and never inspected one — its
  presence was why the package couldn't be described in a sentence. With it gone the package also
  drops its last Selva dependency (`@selvajs/schemas`), so every sub-path needs only `three`,
  `rhino3dm` and `fflate`.

  **Breaking — `@selvajs/visualization`:**

  - **The `/session` sub-path export is removed.** Import from `@selvajs/solve/client` instead
    (`createSolveSession`, `createRequestResponseDriver`, `SolveDriver`, `SolveReporter`,
    `createSolveMemo`, `stableInputKey`, the external-input storage helpers, the pure
    `solve-session-core` transitions). `SolveFn`/`SolveResult` come from `@selvajs/solve/shared`.
  - The root barrel no longer re-exports any of the above.
  - `@selvajs/ui` re-exports all of it unchanged, so hosts importing from `@selvajs/ui` or
    `@selvajs/ui/public` need no edit.

  **Renamed — `createComputeThrottle` → `createAsyncThrottle`** (`isComputing` → `isRunning`). It is
  generic over `T`, takes any `(values, signal) => Promise<void>`, and mentions neither Rhino.Compute
  nor HTTP nor geometry — plugin-ui drives it over a WebSocket. The old name said "compute" only
  because of where the file happened to live.

  **Mesh ownership is now injected, not assumed.** `SolveResult<TMesh>` is opaque and the result memo
  no longer imports `three`; the clone/dispose rules are a `MeshPolicy` passed in. The three.js
  implementation is `meshPolicy`, newly exported from `@selvajs/visualization/parse`:

  ```ts
  import { meshPolicy } from '@selvajs/visualization/parse';
  const driver = createRequestResponseDriver(onSolve, () => session, { meshPolicy });
  ```

  `ComputeApp` wires this for you. A custom driver must pass it, or a memo hit will serve geometry the
  viewer already disposed. `createSolveMemo(max)` accordingly becomes
  `createSolveMemo({ max, meshPolicy })`.

  **Fixed while extracting it:** the memo's mesh clone copied `geometry.userData` **by reference**, so
  a cloned geometry shared the cross-solve geometry cache's ownership flag. `clearScene` skips flagged
  geometries (the cache disposes those itself), which meant nothing ever freed the memo's clones. The
  clone now copies `userData` before dropping the flag, and `releaseSceneObjects` refuses to dispose
  genuinely cache-owned geometry.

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

### Patch Changes

- Updated dependencies [53da168]
- Updated dependencies [46327d9]
- Updated dependencies [8b2c168]
- Updated dependencies [49cac15]
- Updated dependencies [46327d9]
- Updated dependencies [49cac15]
- Updated dependencies [7751bd0]
- Updated dependencies [e3c4832]
  - @selvajs/compute@4.0.0-beta.0
  - @selvajs/visualization@1.0.0-beta.0
  - @selvajs/solve@0.2.0-beta.0

## 5.0.1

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

## 5.0.0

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

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 5.0.0-beta.6

### Minor Changes

- Adding advanced caching

## 5.0.0-beta.5

### Patch Changes

- a8e1b47: Export two utilities that had no publishable engine home, so downstream apps can share them instead of re-implementing them.

  - `@selvajs/platform` now exports `slugify(name)` alongside `SlugSchema` (in `organizations/schemas.ts`, re-exported from the org and root barrels). It coerces an arbitrary name into the shape `SlugSchema` validates — lowercase, non-alphanumeric runs collapsed to single hyphens, edge hyphens trimmed, capped at 63 chars — but does not itself guarantee validity (an all-symbol name yields `''` and reserved words pass through), so callers must still run the result through `SlugSchema`. The Selva app's private `server/slug.ts` copy is deleted and its six importers repoint to the package.
  - `@selvajs/schemas` now exports `getDefaultValue(paramType)` (the value an input carries when the schema supplies no explicit default), moved from `@selvajs/ui`'s `schema/defaults` so server-side callers can share it without pulling in the UI package. `@selvajs/ui/schema/defaults` keeps working as a thin re-export, so existing UI consumers are unaffected.

## 5.0.0-beta.4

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

## 5.0.0-beta.3

### Minor Changes

- aa2abf6: Beta release covering the pre-open-source hardening pass and follow-on work across the app stack:

  - **Audit/erasure**: user-deletion erasure now scrubs `audit_events`, `invites`, and redacts embedded emails from surviving `invite.created` payloads; `solve_metrics` is anonymized rather than cascaded.
  - **Logging**: structured logging via Pino with request-ID correlation, replacing ad hoc console logging across the server.
  - **Caching**: durable L2 solve-result cache with a memory backend, client-side result memoization (LRU), warm-client caching per server, backpressure controls, and definition byte caching; response wire-size tracking feeds caching efficiency metrics.
  - **Definitions**: extracted definitions server slice (`@selvajs/server/definitions`) with schema-version-aware extraction/caching and hardened schema-version parsing/error handling.
  - **Tests**: new e2e core-loop tests against a fake compute server, and per-file test isolation to fix flaky mocks.

## 5.0.0-beta.1

### Minor Changes

- 594b5ad: Adding advanced caching

## 5.0.0-beta.0

### Patch Changes

- Updated dependencies [2673995]
  - @selvajs/schemas@4.7.0-beta.0

## 4.12.5

### Patch Changes

- 1449c8c: Fix a browser freeze (`effect_update_depth_exceeded`) when a dynamic value list's computed options depend on the current selection. Such a definition oscillates — the empty/stale-selection fallback auto-picks a valid option and force-solves, the next solve returns options that exclude that pick, the effect fires again — looping without a fixed point until Svelte's effect scheduler exhausts its update depth and the tab hangs on every solve. The reconciliation effect now caps consecutive system-initiated auto-picks (reset by any real user selection); once the cap is hit it logs a warning naming the input and stops, keeping the empty-value invariant intact. This makes the UI resilient to a definition that can't produce stable value-list options (e.g. one whose upstream errors null out the option source), turning a hard freeze into a bounded warning.

## 4.12.4

### Patch Changes

- 6edd345: A dynamic value list input never dispatches an empty or stale value to solve anymore. The auto-pick fallback had two paths that leaked invalid values into the solve request: a user-cleared selection was honored as empty (but an empty selection is never a valid solve input — there is always at least one option), and the consecutive-auto-pick loop breaker gave up leaving whatever stale value was in place. Every terminal state now resolves to a currently-valid option, so the definition always receives a value it can match.

## 4.12.3

### Patch Changes

- 0815369: Diagnostic logging for the dynamic value list memory investigation: large options-payload parses log size, option count and duration (should fire once per distinct solve result — a storm means memoization is defeated); every system auto-pick on a value list logs itself so a reconciliation loop is visible as a numbered sequence; and the browser solve line includes a JS heap watermark (Chrome) so a retention leak shows as a monotonic climb across a session.
- 0815369: Bound the dynamic value list auto-pick fallback to 3 consecutive system-initiated picks (reset by any real user selection). A definition whose computed options depend on the current selection could oscillate — auto-pick → force-solve → new options invalidate the pick → auto-pick again — force-solving in an unbounded loop that can run the tab out of memory. The fallback now stops with a console warning identifying the input instead of looping.
- 0815369: Memoize dynamic value list payload parsing. In compute mode the options payload arrives as a JSON string — several MB for large option lists — and the options map derives from the live values, recomputing on every value change. Each recompute re-parsed the full string and allocated a fresh options object whose new identity re-rendered the entire dropdown subtree; with a measured 6.4 MB payload this drove the tab out of memory when fast (cached) solve results triggered several recomputes in one frame. Repeated payloads (including identical strings from later solves) now return the same parsed object, so unrelated value changes no longer touch the dropdown at all.

## 4.12.2

### Patch Changes

- 739b1cd: Refine the dynamic value list empty-selection fallback: it now only fills a selection that was never made. A user who deliberately clears the selection (e.g. unchecks every checklist entry) is no longer fought by the auto-fallback re-selecting the first option.
- 739b1cd: Move the solve-request values projection into the solve session itself. The session merges solve outputs into the same values map that inputs live in (so widgets like dynamic value lists can read them), and previously dispatched the whole map to the transport — the Selva app filtered it back down in its own onSolve, but any other app built on `@selvajs/ui` would unknowingly re-upload multi-MB output payloads (a measured 6.4 MB options list) on every solve. `dispatch()` now projects values down to schema-input ids before calling the driver, so every transport — HTTP, WebSocket, or custom — gets input-only values by contract, and the app-level filter is removed as redundant.

## 4.12.1

### Patch Changes

- 0a978ac: Dynamic value list inputs now fall back to the first available option when no selection was ever made (empty string or empty checklist), not only when a previous selection went stale. An empty selection solved as an empty string, cascading through definitions as null-data errors ("File not found", Text→Number conversion failures) and producing geometry-less results that the solve caches then replayed.

## 4.12.0

### Minor Changes

- 2173bef: Add an optional branding logo watermark to the 3D viewer. `Viewer` and `AppLayout` gain a `logoUrl` prop, and `ComputeApp` gains a `logo` prop; when set, the logo renders as a small, non-interactive watermark in the viewer's bottom-right corner (omitted/empty renders nothing). Note: `ComputeApp`'s `logo` now drives this viewer watermark rather than the app header.

## 4.11.0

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

## 4.10.0

### Minor Changes

- 728a3a6: Add `onValueChange` to `ClientSlotArgs`, letting a client slot commit a value back into the solve session like any built-in widget. Slots can now be interactive controls (e.g. a custom picker), not just display cells.

## 4.9.0

### Minor Changes

- 9d73f8e: Extend multi-language (en/de) support to the compute app shell. `<ComputeApp>` now takes a `lang` prop that provides the UI locale to its whole subtree, so the panel layout, calculate/solving controls, collapsed panel strip, and loading/empty states are localized alongside the viewer.

  Set the language with the `lang` prop on `<ComputeApp>` (or on a standalone `<Viewer>`), or drive it app-wide via the exported `setLocaleContext`. Defaults to English when unset. Schema-authored labels and Grasshopper-sourced names/metadata are not translated.

## 4.8.0

### Minor Changes

- e069192: Add multi-language (en/de) support to the Viewer and its panels. The viewer chrome — tools menu, view presets, scene manager, and metadata dialog — is now localizable. Set the language with the new `lang` prop on `<Viewer>`, or drive it app-wide via the exported `setLocaleContext`. Defaults to English when unset. Grasshopper-sourced names and metadata are not translated.

## 4.7.1

### Patch Changes

- 2d3e963: Expose `Viewer` and its `ViewerConfig` type from the published public API so external applications can embed the standalone 3D viewer directly (driven by a `meshes` array and an optional `viewerConfig`), without going through `ComputeApp`.

## 4.7.0

### Minor Changes

- 2655d2e: Add grid toggle to viewer tools menu. The grid can now be shown/hidden at runtime via a new `showGridToggle` prop (defaults to `true`). Grid starts hidden by default for a cleaner initial viewport. Hidden viewer helper objects (grid, floor, labels, measurement overlay) are now filtered from the scene object list.

### Patch Changes

- fa64d0e: Scene manager now labels line geometry as "Curve" instead of the internal Three.js class name
  (`Line2`/`LineSegments2`), which read as a 2D type. The relabel applies to both the object label
  fallback and the type column.

## 4.7.0-beta.2

### Minor Changes

- 2655d2e: Add grid toggle to viewer tools menu. The grid can now be shown/hidden at runtime via a new `showGridToggle` prop (defaults to `true`). Grid starts hidden by default for a cleaner initial viewport. Hidden viewer helper objects (grid, floor, labels, measurement overlay) are now filtered from the scene object list.

## 4.6.2-beta.1

### Patch Changes

- fa64d0e: Scene manager now labels line geometry as "Curve" instead of the internal Three.js class name
  (`Line2`/`LineSegments2`), which read as a 2D type. The relabel applies to both the object label
  fallback and the type column.

## 4.6.2-beta.0

### Patch Changes

- 8505304: Roll beta prerelease for @selvajs/ui.

## 4.6.1

### Patch Changes

- a196044: Update `@selvajs/compute` peer dependency to 2.0.0.

## 4.6.0

### Minor Changes

- 7db97cb: Support dynamic value lists in the preview runtime, plus a client-side file-size guard.
  - `buildDynamicValueListOptions` now takes the whole `UISchema` (was just `outputs`) and collects every `dynamicValueList` source from both `schema.outputs[]` and the layout. The layout pass is back-compat defense for schemas persisted by an older plugin that did not mirror dynamic outputs into `outputs[]`; for current schemas it finds nothing new. `TabLayout` is updated to pass the schema.
  - `FileInput` now rejects oversize uploads client-side (against `APP_DEFAULTS.FILE_UPLOAD.MAX_SIZE_BYTES`) instead of letting the request fail server-side with an opaque 413, matching the existing URL-import check.

### Patch Changes

- 9ea2137: Fix dev-mode binding warning by removing the redundant two-way binding on `values` in `AppLayout` and `TabLayout`. The `values` object is a `$state` proxy that is only ever mutated in place, so `bind:`/`$bindable()` was unnecessary and produced a "did not declare values as a binding" warning through the `AppShell` → `AppLayout` prop chain.

## 4.5.0

### Minor Changes

- d2f17d9: Surface the Solve Session API and fix the `onLoadValues` callback contract.

  **New public exports.** `createSolveSession`, `createRequestResponseDriver`, and the
  `SolveSession` / `SolveSessionArgs` / `SolveDriver` / `SolveReporter` types are now exported
  from the package root. This lets transports outside the package (e.g. a WebSocket driver)
  satisfy `SolveDriver` and drive a session. See `CONTEXT.md` for the vocabulary.

  **Fix — `AppLayout` `onLoadValues` forwards the loaded values.** Previously the callback
  fired with no argument (and its type was `() => void`), so a host subscribing to a preset
  load received `undefined`. The signature is now
  `onLoadValues?: (values: Record<string, unknown>) => void | Promise<void>` and the loaded
  values are passed through. Additive for callers that ignore the argument.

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

- b589841: Deepen the compute/footer/visibility internals for testability and locality.

  **New — Solve Session.** `createSolveSession` + a transport-agnostic `SolveDriver` seam
  (with `createRequestResponseDriver`) extract the value/lifecycle state machine out of
  `ComputeApp` into `lib/compute/`. Pure transition logic lives in `solve-session-core.ts`
  (unit-tested); the reactive wrapper is a thin shell. `SolveResult` is now exported from
  the public surface. See `packages/ui/CONTEXT.md` for the vocabulary.

  **New — `buildVisibilityMap` / `itemKey`** in `lib/schema/visibility-rules`: evaluate
  each layout item's visibility once per render instead of repeatedly across `Group` and
  `TabLayout`.

  **Tests.** Added coverage for `createComputeThrottle` (latest-wins, abort-on-retrigger,
  timeout, cancel) — the vitest config now loads the Svelte plugin so `.svelte.ts` rune
  modules run in tests.

  **⚠️ Footer registration API changed (potentially breaking).** `useFooterItem` and
  `FooterStore.register` now take a single typed options object instead of positional
  arguments, and `FooterItem` is generic over its component's props (no more `any`).

  Migrate call sites from:

  ```ts
  useFooterItem('ws-status', WsStatusFooter, () => ({ connected }), 'left', 10);
  ```

  to:

  ```ts
  useFooterItem({
  	id: 'ws-status',
  	component: WsStatusFooter,
  	getProps: () => ({ connected }),
  	position: 'left',
  	priority: 10
  });
  ```

  Released as a minor because the footer registration is used internally; bump to major
  in your own release if an external consumer relies on the old positional signature.

## 4.3.0

### Minor Changes

- 58edad5: Add an optional presentation mode for client-sourced inputs. An input with `source.kind === 'client'` can now set `source.client.presentation` to `'hidden'` (default, prefilled silently) or `'slot'`, where the host app renders its own element in the input's place via a new `clientSlot` snippet on `ComputeApp`. Selva reserves the cell and passes `{ inputId, displayName, slotLabel, value }` to the host snippet without interpreting it — e.g. an "Edit JSON" button that navigates back to a producer page. An optional author-set `slotLabel` is passed through untouched.

## 4.0.0

### Patch Changes

- Updated dependencies [9ded581]
  - @selvajs/schemas@4.0.0

## 3.1.0

### Minor Changes

- e6ec352: Expose customization hooks on `ComputeApp` for embedding the parameter app in external sites.
  - **Pluggable preset persistence**: new optional `onSaveState` / `onListStates` props on `ComputeApp` (threaded through `AppLayout` → `ParameterPresetManager`). When `onSaveState` is set, saving a parameter state calls it instead of downloading a `.sps` file; when `onListStates` is set, the Load dialog lists the returned presets (each routed through the existing validation flow) instead of showing a file input. Both fall back to the file-based behavior when unset, so existing apps are unchanged.
  - **Localizable preset UI**: new optional `presetLabels` prop accepts a `Partial<PresetLabels>` overriding every string in the Save/Load/validation dialogs. `PresetLabels` and `DEFAULT_PRESET_LABELS` are exported from the package root.
  - **Footer text**: new `copyrightName` and `footerText` props. `footerText` fully overrides the footer line with `{name}` / `{year}` substitution; otherwise the default `by {name} © {year}` is used.
  - **Bring-your-own header**: new `header` snippet on `ComputeApp` (and `AppShell`). When provided, it renders inside the standard sticky header bar at the fixed `--header-h` height — so the fixed-mode layout is unaffected — and takes precedence over `headerRight`.

## 3.0.0

### Patch Changes

- Updated dependencies [3e5ebe3]
  - @selvajs/schemas@3.0.0

## 2.0.11

### Patch Changes

- @selvajs/schemas@2.0.11

## 2.0.10

### Patch Changes

- @selvajs/schemas@2.0.10

## 2.0.9

### Patch Changes

- @selvajs/schemas@2.0.9

## 2.0.8

### Patch Changes

- @selvajs/schemas@2.0.8

## 2.0.7

### Patch Changes

- @selvajs/schemas@2.0.7

## 2.0.6

### Patch Changes

- @selvajs/schemas@2.0.6

## 2.0.5

### Patch Changes

- @selvajs/schemas@2.0.5

## 2.0.4

### Patch Changes

- @selvajs/schemas@2.0.4

## 2.0.3

### Patch Changes

- @selvajs/schemas@2.0.3

## 2.0.2

### Patch Changes

- @selvajs/schemas@2.0.2

## 2.0.1

### Patch Changes

- @selvajs/schemas@2.0.1

## 2.0.0

### Patch Changes

- 9cd112b: **v2.0.0 — consolidation release.** All four published packages now share one version, locked in fixed mode.
  - **CLI renamed:** `@selvajs/create` → `@selvajs/cli` (same bins, same behavior, more accurate name).
  - **Providers internalized:** `@selvajs/platform`, `@selvajs/local-provider`, `@selvajs/supabase-provider`, and `@selvajs/header-auth-provider` are no longer published. Their code is bundled into `@selvajs/selva`'s build artifact at compile time.
  - **Operator install simplified:** the only packages you install are `@selvajs/selva` (the app) and `@selvajs/cli` (the tool). Everything else is implementation detail.
  - **External UI consumers:** `@selvajs/ui` still publishes alongside `@selvajs/schemas` as a peer dependency for repos that consume the component library directly.

  See [`docs/Hotfix-CLI-Runtime.md`](https://github.com/VektorNode/selva/blob/main/docs/Hotfix-CLI-Runtime.md#migrating-an-existing-deployment-from-selvajscreate) for the one-time migration step on existing deployments.

- Updated dependencies [9cd112b]
  - @selvajs/schemas@2.0.0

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
  - @selvajs/schemas@1.2.0

## 0.9.0

### Minor Changes

- **WebDisplay: Layer input + Scene Manager rewrite**

  **Viewer refactor**
  - `Viewer.svelte` moved to `components/viewer/Viewer.svelte`; `index.ts` export updated accordingly
  - `Viewer` no longer accepts a `schema` prop — background color and feature flags are now passed via `viewerConfig`:
    - `showScreenshotButton`, `showFullscreenButton`, `showSceneManager`, `enableMeshClick`, `backgroundColor`
  - Mobile layout hides the scene manager panel by default (`showSceneManager: false`)

  **Scene Manager — full rewrite**
  - Layer-based grouping: meshes grouped by `userData.layer` (falls back to `userData.category` then `"Default"`)
  - Search bar to filter by layer name or mesh name
  - Collapsible layer groups with chevron toggle
  - Per-object and per-layer visibility toggle; partial-visibility state shown visually
  - Multi-select: `Ctrl+Click` (toggle), `Shift+Click` (range), bulk visibility toggle for selection

  **MeshMetadataDialog — new component**
  - Opens on mesh click; shows custom metadata key/value pairs
  - Filters internal keys (`name`, `layer`, `originalIndex`, `sourceComponentId`) from the table
  - Fullscreen-aware positioning via `data-viewer-fullscreen` attribute

  **Builder**
  - Visibility rules section now renders for both input and output items (was input-only)
  - `VisibilityRulesEditor` receives `isGroupCondition={true}` for output items

## 0.8.4

### Patch Changes

- Refactor: extract solve/state logic into self-contained `ComputeApp` component
  - Add `ComputeApp.svelte` — wraps all solve logic, throttling, solving indicator, definition switching, embed mode, custom primary color, and footer registration into one component
  - Add `showSaveButton`, `showLoadButton`, `stateManagerActions` props to `ComputeApp` and `AppLayout` for flexible state manager configuration
  - Add optional `header` and `children` snippets to `ComputeApp` for custom nav/layout
  - Extract `ActionButton` type to `shared/types/actionButton.ts` and `SolveFn`/`SolveResult` to `shared/types/solveFn.ts`
  - Move `hexToOklch` color utility from compute-app

## 0.8.3

### Minor Changes

- Pin dev dependencies so they resolve correctly in external projects
