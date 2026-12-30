# @selvajs/visualization

## 1.8.4

### Patch Changes

- 4303059: Call the required Rhino.Compute fork "the Selva compute fork" in docs, type comments and the Compute admin page.
- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.

## 1.8.4-beta.1

### Patch Changes

- 4303059: Call the required Rhino.Compute fork "the Selva compute fork" in docs, type comments and the Compute admin page.

## 1.8.4-beta.0

### Patch Changes

- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.

## 1.8.3

### Patch Changes

- 7dafb8b: A curve fades out once it is under about 10 px across on screen and is gone at 4 px, instead of folding into a dark speck. Engraved part labels seen from across a model no longer cover it in black dots. Close up they draw as before.

## 1.8.2

### Patch Changes

- 9251a1f: Curves under a surface no longer show through it from a distance, such as engraving on a part covered by another sheet. Curves now draw 1 px wide by default, as in Rhino, unless the item sets its own width. Surfaces are also pushed back in depth only while edge lines are shown.

## 1.8.1

### Patch Changes

- f8d9480: Metal no longer renders black after the layout swaps viewers (e.g. resizing the Rhino panel across the narrow breakpoint): a mesh still pointing at the previous viewer's disposed studio probe now gets the current one.

## 1.8.0

### Minor Changes

- 41a4c29: A solve can now come back as a binary frame that carries each display mesh as raw bytes, not base64 inside JSON. The server no longer gzips megabytes of base64, and the browser no longer holds the whole body as text and decodes it on the main thread. Only a client that sends `Accept: application/vnd.selva.solve+binary` gets it; everything else keeps getting JSON. `createComputeFetchSolveFn` asks for it whenever `meshes` is set. `SolveEngine.solve` takes `accept`, and `@selvajs/solve/server` exports `responseVariant`. Mesh normals are now normalized `Int16Array`s, half the memory on the CPU and the GPU. The solve debug log now reports bytes on the wire, parse and mesh time, and triangle, vertex and geometry-memory totals. A signed-in caller now also gets the VektorNode fork's `X-Compute-Profile` (the slowest Grasshopper components), and the debug log prints it; a share-link caller does not, since component names describe the definition. `ServerTiming` gains `wait`, the fork proxy's wait for a free child, and the log shows it inside `queue+link`. `@selvajs/solve/server` exports `computeProfileHeader` and `COMPUTE_PROFILE_HEADER`.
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

- e3c4338: `environment.hdrPath: false` loads no HDR: the generated reflection environment lights the scene
  alone, for a page that may not fetch, such as an MCP App view.

### Patch Changes

- 4ed062b: Concrete finish no longer shows jagged dark dashes and stipple: bug holes are now sparse and round, over broad pour clouds and a faint sand grain.
- 43a9046: The client's solve memo is capped by geometry bytes as well as by entries: 256 MB by default, `maxBytes` to change it. Every entry is a full copy of the scene's geometry, so a 13-million-triangle scene held about 390 MB per remembered solve, and a few solves could exhaust the tab. A result larger than the whole budget is not memoized and is fetched again instead. `MeshPolicy` gains an optional `byteSize`, which `meshPolicy` from `@selvajs/visualization/parse` implements.
- 01eb0f4: Meshes that share a writer-minted id on one layer are one object: one outliner row (`SceneEntry.parts`), hidden, hovered, selected, clicked and framed together. A writer uses this for one object drawn in two materials. `setHover` also takes a list of targets.
- 81a6dd2: A transparent or partly opaque mesh no longer writes depth, so geometry inside or behind it shows through instead of being hidden.
- a54f70a: The viewer frames a model to fill the view: opening, fit-to-view, presets and `frameBounds` fit every corner across both the width and the height of the canvas with a 10% margin, instead of the largest side against the height with 50% to 300% slack. A fit is redone when the canvas changes shape until the user moves the camera, so a viewer in an opening dialog no longer keeps the framing of its first size.
- d424587: `parseMeshBatchBlob` and the other mesh-batch entry points throw `VisualizationError` for every corrupt blob, as documented. An out-of-range index in a batch large enough to assemble off the synchronous path threw a plain `Error`, and blob metadata that was not an object, or whose `groups`, `materials` or meshes had the wrong shape, threw a `TypeError` (or parsed to an empty scene).

## 1.8.0-beta.8

### Patch Changes

- a54f70a: The viewer frames a model to fill the view: opening, fit-to-view, presets and `frameBounds` fit every corner across both the width and the height of the canvas with a 10% margin, instead of the largest side against the height with 50% to 300% slack. A fit is redone when the canvas changes shape until the user moves the camera, so a viewer in an opening dialog no longer keeps the framing of its first size.

## 1.8.0-beta.7

### Minor Changes

- 41a4c29: A solve can now come back as a binary frame that carries each display mesh as raw bytes, not base64 inside JSON. The server no longer gzips megabytes of base64, and the browser no longer holds the whole body as text and decodes it on the main thread. Only a client that sends `Accept: application/vnd.selva.solve+binary` gets it; everything else keeps getting JSON. `createComputeFetchSolveFn` asks for it whenever `meshes` is set. `SolveEngine.solve` takes `accept`, and `@selvajs/solve/server` exports `responseVariant`. Mesh normals are now normalized `Int16Array`s, half the memory on the CPU and the GPU. The solve debug log now reports bytes on the wire, parse and mesh time, and triangle, vertex and geometry-memory totals. A signed-in caller now also gets the VektorNode fork's `X-Compute-Profile` (the slowest Grasshopper components), and the debug log prints it; a share-link caller does not, since component names describe the definition. `ServerTiming` gains `wait`, the fork proxy's wait for a free child, and the log shows it inside `queue+link`. `@selvajs/solve/server` exports `computeProfileHeader` and `COMPUTE_PROFILE_HEADER`.

## 1.8.0-beta.6

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

## 1.8.0-beta.5

### Minor Changes

- 6d8dc82: Get Line, Get Point and Get Geometry inputs work on Selva. The form offers Point, Line, Polyline and Curve, drawn in the viewer with vertex and grid snaps, typed lengths (`1250` or `1250<45`), Shift angle lock, undo and editable dimension labels, plus import from DXF and 3DM. Values reach Rhino.Compute as stock Get Point and Get Line JSON or Rhino archive JSON, so the Compute fork needs no change.

  - New package `@selvajs/sketch`: `/model` (curve and point types, math, Grasshopper paths), `/io` (DXF reader, rhino3dm codec, 3DM reader), `/tool` (the draw tool for a `@selvajs/visualization` viewer, with `createCurveLayer` and `createPointPicker` it is built from, and `DrawModeSpec` for a host's own shapes). An item can carry a `path`, sent as a data tree branch, and `attributes`, sent to a Get Geometry as Rhino user strings.
  - `@selvajs/schemas`: UI schema 2.22.0. `SchemaInput` gains `geometryTypes` (a Get Geometry's type filter) and `atMost`, written by the plugin from the param. Selva offers the curve and point tools only where the filter lets them through and stops at `atMost`; a schema saved earlier has neither and is offered both without a limit. `GeometryKind` moved from the wire schema to the UI schema; the export is unchanged. Roll out in the usual order: Selva app, then the Compute server's plugin, then authors' plugins.
  - `@selvajs/ui`: `ComputeApp` takes `loadRhino`. Pass a rhino3dm loader to enable Get Geometry inputs and 3DM import; without it only Get Line and Get Point inputs and DXF work. `onReady` gives `getSketch()`, a `SketchController` that reads and replaces an input's items, starts a draw mode and undoes; `getSketchContext` reaches it from a client slot. `layoutItemKind` returns the new `'sketch'` kind for an input that takes lines, points or curves, supported on both hosts; `'geometry'` now means the rest, and `drawableKinds` says what an input takes.
  - `@selvajs/compute`: `Line`, `Point` and `Plane` are known input types, parsed like `Geometry` (`GeometryInputType.paramType` widens to all four). They were reported as an unknown paramType and lost their default, so a Get Line that takes several lines showed none of the definition's own.
  - `@selvajs/visualization/render` exports `raycastVisible`, the BVH pick the measure tool uses.

### Patch Changes

- 81a6dd2: A transparent or partly opaque mesh no longer writes depth, so geometry inside or behind it shows through instead of being hidden.

## 1.8.0-beta.4

### Patch Changes

- 01eb0f4: Meshes that share a writer-minted id on one layer are one object: one outliner row (`SceneEntry.parts`), hidden, hovered, selected, clicked and framed together. A writer uses this for one object drawn in two materials. `setHover` also takes a list of targets.

## 1.8.0-beta.3

### Patch Changes

- 4ed062b: Concrete finish no longer shows jagged dark dashes and stipple: bug holes are now sparse and round, over broad pour clouds and a faint sand grain.

## 1.8.0-beta.2

### Minor Changes

- e3c4338: `environment.hdrPath: false` loads no HDR: the generated reflection environment lights the scene
  alone, for a page that may not fetch, such as an MCP App view.

## 1.7.1-beta.1

### Patch Changes

- d424587: `parseMeshBatchBlob` and the other mesh-batch entry points throw `VisualizationError` for every corrupt blob, as documented. An out-of-range index in a batch large enough to assemble off the synchronous path threw a plain `Error`, and blob metadata that was not an object, or whose `groups`, `materials` or meshes had the wrong shape, threw a `TypeError` (or parsed to an empty scene).

## 1.7.1-beta.0

### Patch Changes

- 43a9046: The client's solve memo is capped by geometry bytes as well as by entries: 256 MB by default, `maxBytes` to change it. Every entry is a full copy of the scene's geometry, so a 13-million-triangle scene held about 390 MB per remembered solve, and a few solves could exhaust the tab. A result larger than the whole budget is not memoized and is fetched again instead. `MeshPolicy` gains an optional `byteSize`, which `meshPolicy` from `@selvajs/visualization/parse` implements.

## 1.7.0

### Minor Changes

- 8d47f38: The `night` look is now lit by the model's lamps instead of by fill. Before, a white surface away from any lamp still read at half brightness, and polished metal mirrored a lit studio, so a chrome lamp looked like a daytime product shot. Now:

  - the fill is cut so the lamp lights the scene
  - metal reflects about as much as white paint does in the same dark
  - lamp light is scaled up 3×, so a lamp lights its desk without lifting the background

  A glow sent without lumens now lights like the lamp its strength stands for (strength × 160 lm), the same as one sent with lumens. It used to be scaled to the scene's size, so the same glow lit a large scene far more than a small one.

  `LookPreset` gains `metalReflection` (how much a fully metallic material reflects, default 1) and `emissiveLightScale` (a multiplier on the light glowing parts cast, default 1).

### Patch Changes

- 8d47f38: Brushed and rolled metal now stretch highlights across the grain, as grooves do, not along it. Panels with vertical grain no longer wash out to a pale card, and a ball keeps its spun swirl at the pole instead of a black notch. Brushed grain also stays linear at a few metres, where it used to break into speckle.
- 8d47f38: Procedural wood no longer repeats on long or wide surfaces. Planks now vary in width, shade, taper and where the pith sits, and the pith drifts along each plank. Before, every plank was 180 mm wide and repeated the same arch about every half metre. Pores are now thin, sparse dashes that settle to an even tone when smaller than a pixel. Before, they were dark blotches that hid the grain on edges and on faces seen head-on.

## 1.7.0-beta.0

### Minor Changes

- e9166a7: The `night` look is now lit by the model's lamps instead of by fill. Before, a white surface away from any lamp still read at half brightness, and polished metal mirrored a lit studio, so a chrome lamp looked like a daytime product shot. Now:

  - the fill is cut so the lamp lights the scene
  - metal reflects about as much as white paint does in the same dark
  - lamp light is scaled up 3×, so a lamp lights its desk without lifting the background

  A glow sent without lumens now lights like the lamp its strength stands for (strength × 160 lm), the same as one sent with lumens. It used to be scaled to the scene's size, so the same glow lit a large scene far more than a small one.

  `LookPreset` gains `metalReflection` (how much a fully metallic material reflects, default 1) and `emissiveLightScale` (a multiplier on the light glowing parts cast, default 1).

## 1.6.1

### Patch Changes

- 4b74938: The viewer works better on phones. A phone held sideways gets the parameters as a sheet on the right instead of the desktop columns. The viewer no longer runs under the drawer, so its tools button stays clear of the drawer handle. On touch, the viewer tools stay open until you tap elsewhere, and holding a tool shows its name. A tap just beside a thin or small object selects it, and a double-tap works on iOS too. The header is shorter on phones, and the footer drops the copyright line there.
- 4b74938: On touch, only a deliberate tap selects or measures: a pinch, a one-finger orbit that drifts more than a few pixels, a long press, or a cancelled touch no longer counts, however close the finger lifts to where it landed.

## 1.6.1-beta.0

### Patch Changes

- 61ca6b3: The viewer works better on phones. A phone held sideways gets the parameters as a sheet on the right instead of the desktop columns. The viewer no longer runs under the drawer, so its tools button stays clear of the drawer handle. On touch, the viewer tools stay open until you tap elsewhere, and holding a tool shows its name. A tap just beside a thin or small object selects it, and a double-tap works on iOS too. The header is shorter on phones, and the footer drops the copyright line there.
- 61ca6b3: On touch, only a deliberate tap selects or measures: a pinch, a one-finger orbit that drifts more than a few pixels, a long press, or a cancelled touch no longer counts, however close the finger lifts to where it landed.

## 1.6.0

### Minor Changes

- edb568d: A night look, real-size materials, faster large meshes, and a measure tool that scales.

  - `night` look: emissive materials become shadow-casting point lights with bloom; a lighter tier runs on phones (`render.lowPower`).
  - Built-in wood, concrete, plaster, brick and corten at real size with no texture files. Softer sun shadows, a softbox studio for metals, and idle refinement that averages frames for true penumbras (`render.idleRefineFrames`, `render.lightOrbitFrameMs`). Lights now survive a solve. three is 0.187.
  - Measure tool: BVH picking (new `three-mesh-bvh` dependency), a live rubber band, vertex-snap feedback, persistent measurements until Escape, and `MeasureTool.cancel()`. Hidden objects aren't pickable.
  - Scene manager hover and selection tint objects in the viewport (`setHover`, `selectEntries` on `ThreeViewer`). Double-clicking empty background frames everything.
  - Byte-identical geometry is reused across solves (`clearGeometryCache()` from `/parse`), and merging by material gathers every group of a material.
  - Large meshes decompress in a worker: about 20% faster, and under 2 ms of main-thread blocking per solve for 2.7M triangles. Edge overlays build 2–7× faster on dense meshes and cover 8M triangles. Clearing 100k meshes takes 0.2 s instead of 2.9 s, and base64 decoding in Node is about 7× faster. The plugin's optional `CLSD` chunk skips the closed-solid check.
  - Glass: a pane (transmission without `thickness`) blends instead of using three's transmission, so panes behind panes show, reflections keep full strength, and the scene isn't drawn a second time each frame. Glass with `thickness` refracts and tints by `attenuationColor`. Glass casts no shadow, and AO and the edge pass see through it.
  - Metal: the studio reflection room grades from dark floor to light ceiling instead of dark walls, and the sun's highlight on metal drops to a tenth, so flat sheet keeps its colour at any angle instead of going muddy standing up and white lying flat.
  - Plastic: a `molded` finish (spark-eroded mould grain from mm UVs) and `sheen`, `sheenColor`, `sheenRoughness` wire fields for rubber and soft-touch. Transmissive materials with roughness 0.2 and up use transmission without a `thickness`, so frosted glass and plastic blur what is behind.
  - Wood: the `wood` finish is redrawn as growth rings with flat-sawn arches, ring-to-ring variation, pores and distance-proof streaks, and `oak`, `maple`, `wenge` and `walnut` finishes join it. Ring spacing, pores and colours are matched to photos of each species.
  - Stone: `limestone`, `travertine`, `granite`, `marble`, `slate` and `terrazzo` finishes, plus `paving` (600 x 400 mm concrete slabs), `setts` and `gravel`.
  - Fixed: the closed-solid check no longer welds a vertex to two neighbours, and merging 100k+ meshes no longer overflows the stack. `dist` is no longer minified.

## 1.6.0-beta.11

### Minor Changes

- d6c00fd: Measure tool: meshes are picked through a BVH, so hovering stays responsive on large models. Hidden objects and hidden merged members are no longer pickable, the line/point grab band follows the orbit target instead of the world origin, and on-demand rendering now repaints the hover preview. A rubber band with a live readout follows the cursor after the first click, the hover marker shows whether it snapped to a vertex, fat curves snap to their segment endpoints, measurements persist until Escape, and labels no longer switch to exponent notation above 999 units. Adds `MeasureTool.cancel()` and the `three-mesh-bvh` dependency.

## 1.6.0-beta.10

### Patch Changes

- a565aae: chore(deps): bump the npm group across 1 directory with 20 updates

## 1.6.0-beta.9

### Minor Changes

- 3ff7284: Schema 2.19.0: an optional `viewerOptions.look` sets the look a definition opens in. A new `night` look lights the scene from what the model emits: a material carrying `emissive` and `emissiveIntensity` gets a shadow-casting point light and bloom. `emissiveLight` sets that light's intensity directly. The plugin's new Emissive Material component makes any material glow, from a colour and strength, or from a real source's Kelvin and Lumens.
- 3ff7284: The `night` look now runs lighter on phones: one emissive source casts light, with no bloom or ambient occlusion, capped at 1.5x pixel ratio. A phone is a coarse pointer on a screen under 600px wide. Set `render.lowPower` to force the tier on or off.
- 3ff7284: Built-in wood, concrete, plaster, brick and corten surfaces, drawn at real size with no texture files. Sun shadows are softer and lighter. Lights now survive a solve: `clearScene` was removing them, which left only the environment map after the first solve. The sun stays outside building-sized scenes, so everything casts a shadow. Night's fill light no longer blows out large models, and a glow spread across a facade no longer burns a hot spot into it.

## 1.6.0-beta.8

### Minor Changes

- a9a8704: Scene manager: hovering a row tints that object amber in the viewport, and selecting rows tints them with the selection color. A surface already close to the tint turns blue instead. Adds `setHover` and `selectEntries` to `ThreeViewer`.

## 1.6.0-beta.7

### Minor Changes

- b500603: Scene manager: hovering a row outlines that object in the viewport, and selecting rows tints them. Adds `setHover` and `selectEntries` to `ThreeViewer`.

## 1.6.0-beta.6

### Patch Changes

- 7c8e1e1: Edge overlays build up to 18x faster on dense meshes and now cover meshes up to 8M triangles (was 4M). Dense meshes parse about 2x faster when the plugin sends its closed-solid verdict (new optional `CLSD` container chunk; older containers are computed as before). Clearing a scene of 100k meshes no longer takes seconds, merging 100k+ meshes of one material no longer overflows the stack, and box-like parts carry 40% fewer vertices after crease splitting.

## 1.6.0-beta.5

### Patch Changes

- e0aa942: Large meshes decode faster and no longer freeze the page while they unpack. For a 2.7M-triangle frame, decoding takes about 20% less time and the time the page is blocked per solve drops from about 70 ms to under 2 ms, because the geometry is now decompressed in a worker instead of on the main thread. The decoder also copies roughly 40 MB less per solve.

## 1.6.0-beta.4

### Minor Changes

- d5376af: Parsing a mesh batch whose geometry is byte-identical to an earlier one reuses its `BufferGeometry` and extracted edges, so a solve that only changed materials, names or layers neither re-decodes the scene nor uploads it to the GPU again. The cache owns those geometries: `updateScene` frees the GPU copy of every cached geometry the new scene doesn't draw, so switching back to a cached variant costs an upload but no decode. New `clearGeometryCache()` from `/parse` empties the cache; `Viewer` calls it when it is destroyed.

  Merging by material now gathers every group of a material, wherever it sits in the batch, into one mesh. The plugin keeps meshes in input order, so a material can head several groups.

## 1.6.0-beta.3

### Patch Changes

- e39d929: chore(deps): bump the npm group across 1 directory with 34 updates

## 1.6.0-beta.2

### Patch Changes

- 4125e70: The closed-solid check welds each vertex once per member instead of once per corner, so a vertex can no longer weld to two different neighbours and make a closed part read as open. It is also faster on large meshes. A mesh batch is read once even when the worker declines it; the worker now gets copies of the UVs and colours, so the main-thread fallback still has them if the worker fails.

## 1.6.0-beta.1

### Patch Changes

- 2322937: Decoding a base64 payload in Node is about 4× faster on large inputs, and accepts and rejects exactly the same strings as before.

## 1.6.0-beta.0

### Minor Changes

- 3890e17: With `enableDoubleClickZoom` on, double-clicking empty background frames all content, animated. It is the way back after framing a small part, which on touch otherwise takes many pinches.

## 1.5.0

### Minor Changes

- 78727bf: Fix z-fighting on thin closed parts (sheet metal, hems) up close. Meshes detected as closed, outward-facing solids now cull their back faces, and the dynamic near plane fits to the nearest geometry in view instead of the whole scene's bounding sphere. Surfaces' slope-based polygon offset is halved, so parts just behind a surface seen at a grazing angle no longer show through it from about 2 m away.

  `cullBackfaces: true` now forces `FrontSide` on every mesh; left off, only detected closed solids are culled. `LookMaterialOverride` takes an optional `side`, which the x-ray and wireframe looks set to `DoubleSide` so culled solids still show their far side.

- 78727bf: Metals reflect a soft studio room instead of the scene HDR. The HDR's hard horizon over a near-black ground made a metal face split into a blown-out white band and a black one, jagged wherever roughness varied. Non-metals keep the HDR, so the looks don't change for them. The studio probe is each metal material's own `envMap`, which also makes three honour the material's `envMapIntensity` (a wire material's own value, else the look's blended toward 1 by metalness); with only `scene.environment`, three overwrites `envMapIntensity` with `scene.environmentIntensity` on every draw. The automatic satin clearcoat on metals is gone; set `clearcoat` on the wire material to get a coat back. Saved metal materials render differently after this change.

  Meshes with UVs get a `tangent` attribute built from them, so anisotropy and normal maps no longer use noisy screen-space derivatives, and stay finite where U or V is constant.

  Wire materials take optional `mapSize` (mm one texture repeat covers; maps then use `RepeatWrapping`), `finish` (`'brushed'` or `'rolled'`: procedural scratch fibres along the grain, in roughness, brightness and the normal, with brushing-pass bands that still read at a distance), `finishStrength` (scales the finish; 0 off), `transmission` and `ior` (glass).

### Patch Changes

- 78727bf: Fix shading and aliasing artifacts on sheet-metal models. Normals are recomputed from a full weld, area-weighted and split at creases sharper than 30°, so faces welded across a fold no longer smear into streaks around holes, and identical parts shade alike however the writer welded their seams. Closed-solid detection welds seam copies that float32 rounding left a step or two apart, so closed Breps are culled reliably. With ambient occlusion on, the scene renders with 4× MSAA below 2× DPR and at the full pixel ratio (`aoPixelRatio` now caps only the AO buffers), removing dashed highlights, jagged silhouettes and HiDPI blur. The dynamic near plane measures triangles clipped to the view, so a large mesh beside the camera no longer pins it to the floor.

## 1.4.1

### Patch Changes

- 7f0da02: Republish of the previous release. npm staged that release instead of publishing it and then dropped it, so those versions were never installable and npm won't accept them again. No code changes.

## 1.4.0

### Minor Changes

- 5bff576: Wire materials take optional `envMapIntensity`, `clearcoat`, `clearcoatRoughness`, `anisotropy`, `anisotropyRotation`, `roughnessMap` and `normalMap`. A material's own `envMapIntensity` wins over the look's, and `setLook` keeps it except in looks with a `materialOverride`. An explicit `clearcoat` replaces the automatic satin coat on metals. Anisotropy applies only when the batch carries UVs. SLVM `slvm:tex:N` references resolve in all three texture slots.

### Patch Changes

- 5bff576: Fix hiding single objects inside a merged mesh. Hidden members kept drawing because three ignores geometry groups on a single-material mesh, and selecting a member overwrote the hidden ranges. Hiding and selection highlight now compose, hidden members are no longer pickable, their edge overlay segments are dropped, and showing one member of a hidden layer turns the mesh back on.

## 1.3.1

### Patch Changes

- cf41e54: chore(deps): bump the npm group across 1 directory with 26 updates

## 1.3.0

### Minor Changes

- ff73858: Fix the scene panel crashing with `each_key_duplicate` on scenes holding duplicate object identities

  `SceneEntry.key` is a _visibility_ key, and it is deliberately not unique: an object with no
  writer-minted id falls back to name + layer, so two identity-less meshes sharing both collide, and
  that collision is what makes them hide together. The panel keyed its `{#each}` on it anyway, so any
  scene containing such a pair took Svelte's `each_key_duplicate` error and the whole scene manager
  failed to open — intermittently, since it depended on what the last solve happened to produce.

  Entries now also carry `rowKey`: the same identity, with repeats suffixed (`key`, `key#1`, `key#2`)
  so it is unique across one `getSceneEntries` call. The panel keys rows on that and still reads
  `key` for hiding and selection, so colliding objects keep hiding together as before.

## 1.2.0

### Minor Changes

- f24ae8d: Add merged-mesh picking, lineart/wireframe looks, and fix material state leaking between looks

  Merging by material collapses thousands of source objects into a handful of `THREE.Mesh`
  instances, which is what keeps an IFC-scale model renderable — the cost was that a raycast could
  only ever name the merged mesh, not the individual wall or panel under the cursor. Each merged
  mesh now carries its members' index-buffer windows in `userData.members`, so a raycast hit
  resolves face → index range → member: selection and the metadata panel report the one object
  clicked, even though rendering is still per-material-group.

  Two new look presets, lineart (edges only) and wireframe (mesh-as-wireframe, no shading), join
  the existing shaded/hidden-line/x-ray set. The outliner gains layers and per-member visibility as
  first-class entry kinds, so a scene's structure survives past top-level objects.

  Switching looks used to mutate material properties in place, so a look's changes bled into
  whatever look came next — a red x-ray highlight could survive a switch back to shaded. Applying a
  look now snapshots and restores each material's original properties first.

- 4e24b20: Decode SLVA v4 mesh blobs, which shrink display payloads 28–50% on typical geometry

  The plugin's mesh writer gained a fourth wire-format version that stores its delta-filtered
  vertex, index and UV streams as byte planes (all X deltas, then Y, then Z, low bytes before
  high) instead of interleaving them. Near-zero deltas turn the high planes into runs of zeros,
  so the DEFLATE pass that follows compresses far better: measured on blobs produced by the real
  writer, a welded 65k-vertex surface drops from 144 KB to 104 KB (−28%), a 262k-vertex surface
  from 636 KB to 409 KB (−36%), and a 3000-part CAD scatter from 116 KB to 58 KB (−50%). Cloud
  delivery multiplies each saving by 1.33× because the payload is base64-encoded.

  The layout is chosen per blob and flagged in the header — the plugin measures both and keeps the
  smaller, since batches made mostly of byte-identical repeated parts compress better interleaved.
  So this parser now handles both v4 layouts plus every earlier version; blobs persisted by older
  plugins (saved `.gh` files, `.slvm` mesh files, cached compute results) decode unchanged, pinned
  by frozen pre-v4 golden fixtures on both stacks.

  Decoding is slightly faster than before, despite the extra plane merge, because there is less to
  inflate. `parseBinaryMeshBatchRaw` gains `planarByteSplit` and `uint16Indices` on its result, and
  `AssemblyInput` requires them — both are internal wire-level surfaces.

- 4e24b20: Move the mesh container to SLVM v3 and rework object identity to a single tracking key

  The mesh payload is now an `SLVM` v3 chunked container — the same bytes on the wire, in `.gh`
  archives, and on disk as `.slvm`. It replaces three nested layers: the `DMF1` file sidecar, the
  JSON metadata embedded in the geometry blob, and a duplicate copy of that metadata the old file
  carried (a 12,679-mesh scene shrinks from 3.05 MB to 1.33 MB on disk). The object table is
  columnar and pays only for what's present: vertex/index windows are prefix sums, auto-numbered
  names cost one byte total, and namespaced attr keys (`gh:branch`, `ifc:guid`, …) give hosts a
  first-class slot for per-mesh provenance. Everything old still reads — `DMF1` files, bare
  SLVA/SLVZ blobs in saved `.gh` files, every geometry blob back to v1 — but new bytes are always
  SLVM v3, so decoding a fresh batch needs this release.

  Object identity moved from `sourceComponentId` + `originalIndex` to a single minted
  `userData.trackingKey`. The old pair couldn't tell two merges apart when both started at member
  index 0, so hiding one hid the other; a merged mesh now carries one tracking key per member in
  `userData.members`, and hidden state, selection, and per-object overrides all key on it directly.
  `getStableKey`/`getTrackingKey` read the new field; callers that read `sourceComponentId` or
  `originalIndex` off `userData` directly need to switch to `trackingKey`.

## 1.1.0

### Minor Changes

- 90e448d: `createSceneOutliner` accepts a search query, filtering layer groups and selection

  The animation loop and `initThree` setup were reworked alongside it.

## 1.0.1

### Patch Changes

- e782803: chore(deps): bump the npm group across 1 directory with 12 updates

## 1.0.0

### Major Changes

- 4512068: Curves arrive pre-tessellated. rhino3dm is gone from this package entirely — no dependency, no
  optional decode path, nothing in the browser that reads Rhino geometry.

  `DisplayCurve.points` (flat `[x,y,z, …]`, Rhino's Z-up frame) is now **required**, and
  `DisplayCurve.json` is deleted. The plugin tessellates; `items/curves.ts` builds the `Line2`
  straight from the result.

  **Removed — all of these were the rhino3dm fallback:**

  - `MeshExtractionOptions.rhino` and `MeshExtractionOptions.loadRhino`
  - `DisplayItemParseOptions` in its entirety — `parseDisplayItems(items)` now takes one argument
  - `DisplayCurve.json`

  ```diff
  -getThreeMeshesFromComputeResponse(response, { rhino: await loadRhino() })
  +getThreeMeshesFromComputeResponse(response)

  -parseDisplayItems(items, { rhino })
  +parseDisplayItems(items)
  ```

  **A curve without `points` now throws `VisualizationError` instead of rendering.** It means the
  definition was solved by a Display component predating backend tessellation, and the message says
  so — upgrade it in Grasshopper (Solution → Upgrade obsolete components) and re-save. Skipping was
  the wrong call: a scene quietly missing its curves is indistinguishable from a definition that has
  none, so the failure had to be loud enough to act on. The throw aborts the batch; every other
  unrenderable item is still logged and skipped.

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

- 4512068: Remove the deprecated no-ops left on the public surface. Nothing in this repo relied on their
  behaviour — all three were already documented as inert.

  - **`applyTransforms` is gone** from `MeshBatchParsingOptions` and `DisplayItemParseOptions`. Selva
    keeps one coordinate frame end to end — the Three scene _is_ Rhino's Z-up frame — so the flag
    never rotated anything. Drop it from call sites; geometry lands where it already landed.

    ```diff
    -parseMeshBatchBlob(blob, { mergeByMaterial: false, applyTransforms: true })
    +parseMeshBatchBlob(blob, { mergeByMaterial: false })
    ```

  - **`ViewGizmo.update()` and `ViewGizmo.isAnimating` are gone.** The wrapper hit-tests the axis
    sprites and drives the camera controller directly, so it never animates: `update` was an empty
    function and `isAnimating` was hardcoded `false`. Both existed only to mirror three's `ViewHelper`
    shape. The per-frame `gizmo.update(delta)` call is removed from the animation loop.

  - **`rhinoToThree` and `Vec3` are gone** from the internal `shared/` barrel, along with
    `disposeMaterialWithTextures` (an alias for `disposeMaterial`). None were reachable from a
    published entrypoint.

- 4512068: Trim the public API to what consumers actually need. The package exported ~110 symbols across five
  entrypoints while consumers used 23 — the surface described the package's file layout rather than
  its contract, and every re-exported internal was a compatibility promise nobody had asked for.

  Nothing in this repo imported a removed symbol; the four in-repo consumers (`@selvajs/ui`,
  `@selvajs/plugin-ui`, `@selvajs/selva`, plus tests) are unchanged.

  ## Breaking — removed entrypoints

  **1. `@selvajs/visualization/shared` is gone.** It is now the internal cross-layer import surface.
  What consumers need is re-exported from `/render`:

  ```diff
  -import { setLogger, VisualizationError, LOOKS } from '@selvajs/visualization/shared';
  +import { setLogger, VisualizationError, LOOKS } from '@selvajs/visualization/render';
  ```

  `parseColor`, `applyOffset`, `computeCombinedBoundingBox`, `rhinoToThree`, `decodeBase64ToBinary`,
  `Vec3` and `CACHED_GEOMETRY_USERDATA_FLAG` are no longer public.

  **2. The root `.` entrypoint re-exports nothing.** It was `export *` over all four layers, which
  defeated the sub-path split. Import from the layer you need — the layering is now enforced by the
  import graph rather than merely documented.

  ```diff
  -import { initThree } from '@selvajs/visualization';
  +import { initThree } from '@selvajs/visualization/render';
  ```

  ## Breaking — `/render`

  `initThree` already owns the toolkit: it builds the camera controller, grid, gizmo, measure tool,
  render pipeline and near-plane fitter from `ThreeInitializerOptions` and returns the live instances
  on `ThreeViewer`. Their factories are no longer exported — configure through the options, reach
  through the viewer (`viewer.grid`, `viewer.measureTool`, `viewer.applyEdges`/`clearEdges`, …).

  Removed: `createCameraController`, `createGrid`, `createViewGizmo`, `createMeasureTool`,
  `snapToVertex`, `createRenderPipeline`, `createLabelLayer`, `createNearPlaneFitter`,
  `EdgeDetectionPass`, `addEdges`, `addEdgesAsync`, `removeEdges`, `isEdgeOverlay`,
  `EDGE_USERDATA_KIND`, `EDGES_SKIPPED_TRIANGLE_CAP`, `applyDefaults`,
  `disposeMaterialWithTextures`, `clearScene`, `computeContentBounds`, the `Materials` namespace, the
  `up-axis` helpers (`buildUpBasis`, `environmentRotationFor`, `isoOffset`, `sunOffset`, `upToAxis`),
  and the types `GridOptions`, `EdgeOptions`, `MeasureOptions`, `RenderPipeline`,
  `RenderPipelineOptions`, `EdgeDetectionOptions`, `LabelLayer`, `LabelHandle`, `NearPlaneFitter`,
  `ResolvedOptions`, `UpBasis`.

  Kept: `initThree`, `updateScene`, `ThreeViewer`, the full `ThreeInitializerOptions` config surface,
  the handle types (`CameraController`, `CameraProjection`, `ViewPreset`, `Grid`, `ViewGizmo`,
  `MeasureTool`), and — newly surfaced here — the errors, logger seam and look vocabulary.

  ## Breaking — `/parse`

  The SLVA binary wire format is now private to `parseMeshBatch*`; it is an implementation detail that
  changes without a major bump. Removed: `parseBinaryMeshBatch`, `BINARY_MESH_MAGIC`,
  `COMPRESSED_MESH_MAGIC`, `BINARY_MESH_VERSION`, `MIN_SUPPORTED_VERSION`, all `FLAG_*` and
  `UV_FORMAT_*` constants, `BinaryMeshMetadata`, `ParsedBinaryMeshBatch`.

  Also removed: `parseMeshBatch` (use `parseMeshBatchObject` / `parseMeshBatchBlob`),
  `cloneSceneObjects` / `releaseSceneObjects` (reach them as `meshPolicy.clone` / `.release`),
  `clearTextureCache`, `TEXTURE_CACHE_MAX_ENTRIES`, and the deprecated `MeshBatch` alias — use
  `DisplayBatch`.

  `setTextureAnisotropy` stays: it is the host's half of the `onMaxAnisotropy` seam that keeps
  `render/` from importing `parse/`.

  ## Breaking — `/scene`

  `createSceneOutliner` composes this layer, so its parts are no longer exported individually — reach
  them via `outliner.visibility` / `.selection` / `.layerGroups()`. Removed: `HELPER_IDS`,
  `isSceneContent`, `getSceneObjects`, `prettyType`, `DEFAULT_LAYER`, `groupByLayer`,
  `filterLayerGroups`, `getStableKey`, `createVisibilityState`, `createSelectionState`.

  Kept: `createSceneOutliner`, `SceneOutliner`, `SceneOutlinerOptions`, the state handle types
  (`VisibilityState`, `SelectionState`, `SelectionModifiers`), and the helpers a host needs while
  rendering an outliner row — `getObjectLabel`, `getTypeLabel`, `getTrackingKey`.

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

- 4512068: Viewer app seam: host apps can now own scene content and pointer input.

  - `initThree` returns a `tools` registry. Register a `PointerTool` and it competes for canvas
    clicks ahead of object selection, ordered by priority; `setActive` enforces one active tool.
    Measure and the view gizmo are pre-registered as `'measure'` and `'gizmo'`.
  - `addUserGeometry(object, appId?)` takes an owner id, tagging `userData.source = 'app:<id>'`, and
    `clearUserGeometry(appId?)` clears one app's geometry instead of everything. Untagged `'user'`
    geometry keeps working as before. `clearScene` spares both, so host content survives a solve.
  - `labelLayer` is on `ThreeViewer` and always built. It was previously created only when
    `measure.enabled`, leaving other annotation consumers with no way to reach one.
  - `pickThreshold` and `snapToVertex` are public, so a host tool's grab band and vertex snapping
    match the built-in tools instead of drifting from them.

  No new tools ship here — apps bring their own. See `src/render/VIEWER-APPS.md`.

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

- 4512068: `@selvajs/visualization` no longer depends on `@selvajs/compute`.

  Mesh conversion and the viewer now work for a consumer who has neither Selva nor Rhino.Compute:
  `shared/`, `parse/`, `render/` and `scene/` need only `three`, `rhino3dm` and `fflate`. Four things
  moved in-package:

  - **`VisualizationError` replaces `RhinoComputeError`** in the parse layer. The old name described a
    transport the failure had nothing to do with — on the plugin's WebSocket path a corrupt mesh blob
    never went near Rhino.Compute. **The `code` values are unchanged** (`VALIDATION_ERROR`,
    `INVALID_STATE`, `ENVIRONMENT_ERROR`), so catch-sites matching on `error.code` keep working; only
    code matching on `instanceof RhinoComputeError` or `error.name` needs updating.
  - **A local logger** (`getLogger`/`setLogger`/`enableDebugLogging` from
    `@selvajs/visualization/render`). It defaults to no-op, exactly as compute's does, so output is
    unchanged. For one sink across both packages:

    ```ts
    import { setLogger } from '@selvajs/visualization/render';
    import { getLogger } from '@selvajs/compute';

    setLogger(getLogger());
    ```

  - **A local `decodeBase64ToBinary`**, copied from compute rather than imported.
  - **The Grasshopper response envelope is now declared structurally** as `DisplayComputeResponse`
    (exported from `@selvajs/visualization/parse`) — only the fields the parser actually reads.
    `getThreeMeshesFromComputeResponse` is otherwise unchanged and compute's
    `GrasshopperComputeResponse` stays assignable to it, so existing calls need no edit.

  The package now depends on nothing from Selva at all: the solve session, which was the one part
  still reaching for `@selvajs/schemas`, has moved to `@selvajs/solve/client`.

### Patch Changes

- 4512068: Fix `initThree`'s `edges` options being silently dropped: `maxTriangles`, `maxSegments` and
  `screenSpaceFallback` never reached the edge pipeline.

  All three are documented on `EdgesConfig` and read at runtime — `applyEdges` forwards the two caps to
  `addEdgesAsync`, and `updateEdgeFallback` checks `screenSpaceFallback` before switching the
  screen-space edge pass on. But `applyDefaults` never copied them out of the caller's options, so they
  resolved to `undefined` on every viewer: the triangle cap was pinned to its 4M default (a host could
  neither lower it to protect a weak GPU nor raise it), and `screenSpaceFallback: false` did nothing.

  `ResolvedOptions` is `Required<>` only at the top level, so `edges` kept `EdgesConfig`'s optional
  members and the omission type-checked. `applyDefaults` now passes the three through — left
  `undefined` when unset, so `resolveOptions` in `edges/options.ts` stays the single owner of the 4M /
  2M defaults instead of a second copy free to drift. A regression test asserts every `EdgesConfig` key
  survives resolution.

  Found by GPU-verifying the screen-space edge pass in a real browser, which no unit test can cover.

- 4512068: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

## 1.0.0-beta.4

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

## 1.0.0-beta.3

### Minor Changes

- d747039: Viewer app seam: host apps can now own scene content and pointer input.

  - `initThree` returns a `tools` registry. Register a `PointerTool` and it competes for canvas
    clicks ahead of object selection, ordered by priority; `setActive` enforces one active tool.
    Measure and the view gizmo are pre-registered as `'measure'` and `'gizmo'`.
  - `addUserGeometry(object, appId?)` takes an owner id, tagging `userData.source = 'app:<id>'`, and
    `clearUserGeometry(appId?)` clears one app's geometry instead of everything. Untagged `'user'`
    geometry keeps working as before. `clearScene` spares both, so host content survives a solve.
  - `labelLayer` is on `ThreeViewer` and always built. It was previously created only when
    `measure.enabled`, leaving other annotation consumers with no way to reach one.
  - `pickThreshold` and `snapToVertex` are public, so a host tool's grab band and vertex snapping
    match the built-in tools instead of drifting from them.

  No new tools ship here — apps bring their own. See `src/render/VIEWER-APPS.md`.

## 1.0.0-beta.2

### Patch Changes

- a011c5e: Unify the vitest setup across the workspace behind `@selvajs/config/vitest`.

  Packaging fix: `@selvajs/compute`, `@selvajs/solve`, `@selvajs/visualization`
  and `@selvajs/schemas` had no test-file exclusion in `files`, so a change of
  build tool would have shipped tests to npm. All publishable packages now carry
  the same exclusion.

  `@selvajs/platform`'s test suite was never wired to a runner and had never
  executed; it now runs with the rest.

## 1.0.0-beta.1

### Major Changes

- 9f60b66: Curves arrive pre-tessellated. rhino3dm is gone from this package entirely — no dependency, no
  optional decode path, nothing in the browser that reads Rhino geometry.

  `DisplayCurve.points` (flat `[x,y,z, …]`, Rhino's Z-up frame) is now **required**, and
  `DisplayCurve.json` is deleted. The plugin tessellates; `items/curves.ts` builds the `Line2`
  straight from the result.

  **Removed — all of these were the rhino3dm fallback:**

  - `MeshExtractionOptions.rhino` and `MeshExtractionOptions.loadRhino`
  - `DisplayItemParseOptions` in its entirety — `parseDisplayItems(items)` now takes one argument
  - `DisplayCurve.json`

  ```diff
  -getThreeMeshesFromComputeResponse(response, { rhino: await loadRhino() })
  +getThreeMeshesFromComputeResponse(response)

  -parseDisplayItems(items, { rhino })
  +parseDisplayItems(items)
  ```

  **A curve without `points` now throws `VisualizationError` instead of rendering.** It means the
  definition was solved by a Display component predating backend tessellation, and the message says
  so — upgrade it in Grasshopper (Solution → Upgrade obsolete components) and re-save. Skipping was
  the wrong call: a scene quietly missing its curves is indistinguishable from a definition that has
  none, so the failure had to be loud enough to act on. The throw aborts the batch; every other
  unrenderable item is still logged and skipped.

## 1.0.0-beta.0

### Major Changes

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

- 46327d9: Remove the deprecated no-ops left on the public surface. Nothing in this repo relied on their
  behaviour — all three were already documented as inert.

  - **`applyTransforms` is gone** from `MeshBatchParsingOptions` and `DisplayItemParseOptions`. Selva
    keeps one coordinate frame end to end — the Three scene _is_ Rhino's Z-up frame — so the flag
    never rotated anything. Drop it from call sites; geometry lands where it already landed.

    ```diff
    -parseMeshBatchBlob(blob, { mergeByMaterial: false, applyTransforms: true })
    +parseMeshBatchBlob(blob, { mergeByMaterial: false })
    ```

  - **`ViewGizmo.update()` and `ViewGizmo.isAnimating` are gone.** The wrapper hit-tests the axis
    sprites and drives the camera controller directly, so it never animates: `update` was an empty
    function and `isAnimating` was hardcoded `false`. Both existed only to mirror three's `ViewHelper`
    shape. The per-frame `gizmo.update(delta)` call is removed from the animation loop.

  - **`rhinoToThree` and `Vec3` are gone** from the internal `shared/` barrel, along with
    `disposeMaterialWithTextures` (an alias for `disposeMaterial`). None were reachable from a
    published entrypoint.

- 49cac15: Trim the public API to what consumers actually need. The package exported ~110 symbols across five
  entrypoints while consumers used 23 — the surface described the package's file layout rather than
  its contract, and every re-exported internal was a compatibility promise nobody had asked for.

  Nothing in this repo imported a removed symbol; the four in-repo consumers (`@selvajs/ui`,
  `@selvajs/plugin-ui`, `@selvajs/selva`, plus tests) are unchanged.

  ## Breaking — removed entrypoints

  **1. `@selvajs/visualization/shared` is gone.** It is now the internal cross-layer import surface.
  What consumers need is re-exported from `/render`:

  ```diff
  -import { setLogger, VisualizationError, LOOKS } from '@selvajs/visualization/shared';
  +import { setLogger, VisualizationError, LOOKS } from '@selvajs/visualization/render';
  ```

  `parseColor`, `applyOffset`, `computeCombinedBoundingBox`, `rhinoToThree`, `decodeBase64ToBinary`,
  `Vec3` and `CACHED_GEOMETRY_USERDATA_FLAG` are no longer public.

  **2. The root `.` entrypoint re-exports nothing.** It was `export *` over all four layers, which
  defeated the sub-path split. Import from the layer you need — the layering is now enforced by the
  import graph rather than merely documented.

  ```diff
  -import { initThree } from '@selvajs/visualization';
  +import { initThree } from '@selvajs/visualization/render';
  ```

  ## Breaking — `/render`

  `initThree` already owns the toolkit: it builds the camera controller, grid, gizmo, measure tool,
  render pipeline and near-plane fitter from `ThreeInitializerOptions` and returns the live instances
  on `ThreeViewer`. Their factories are no longer exported — configure through the options, reach
  through the viewer (`viewer.grid`, `viewer.measureTool`, `viewer.applyEdges`/`clearEdges`, …).

  Removed: `createCameraController`, `createGrid`, `createViewGizmo`, `createMeasureTool`,
  `snapToVertex`, `createRenderPipeline`, `createLabelLayer`, `createNearPlaneFitter`,
  `EdgeDetectionPass`, `addEdges`, `addEdgesAsync`, `removeEdges`, `isEdgeOverlay`,
  `EDGE_USERDATA_KIND`, `EDGES_SKIPPED_TRIANGLE_CAP`, `applyDefaults`,
  `disposeMaterialWithTextures`, `clearScene`, `computeContentBounds`, the `Materials` namespace, the
  `up-axis` helpers (`buildUpBasis`, `environmentRotationFor`, `isoOffset`, `sunOffset`, `upToAxis`),
  and the types `GridOptions`, `EdgeOptions`, `MeasureOptions`, `RenderPipeline`,
  `RenderPipelineOptions`, `EdgeDetectionOptions`, `LabelLayer`, `LabelHandle`, `NearPlaneFitter`,
  `ResolvedOptions`, `UpBasis`.

  Kept: `initThree`, `updateScene`, `ThreeViewer`, the full `ThreeInitializerOptions` config surface,
  the handle types (`CameraController`, `CameraProjection`, `ViewPreset`, `Grid`, `ViewGizmo`,
  `MeasureTool`), and — newly surfaced here — the errors, logger seam and look vocabulary.

  ## Breaking — `/parse`

  The SLVA binary wire format is now private to `parseMeshBatch*`; it is an implementation detail that
  changes without a major bump. Removed: `parseBinaryMeshBatch`, `BINARY_MESH_MAGIC`,
  `COMPRESSED_MESH_MAGIC`, `BINARY_MESH_VERSION`, `MIN_SUPPORTED_VERSION`, all `FLAG_*` and
  `UV_FORMAT_*` constants, `BinaryMeshMetadata`, `ParsedBinaryMeshBatch`.

  Also removed: `parseMeshBatch` (use `parseMeshBatchObject` / `parseMeshBatchBlob`),
  `cloneSceneObjects` / `releaseSceneObjects` (reach them as `meshPolicy.clone` / `.release`),
  `clearTextureCache`, `TEXTURE_CACHE_MAX_ENTRIES`, and the deprecated `MeshBatch` alias — use
  `DisplayBatch`.

  `setTextureAnisotropy` stays: it is the host's half of the `onMaxAnisotropy` seam that keeps
  `render/` from importing `parse/`.

  ## Breaking — `/scene`

  `createSceneOutliner` composes this layer, so its parts are no longer exported individually — reach
  them via `outliner.visibility` / `.selection` / `.layerGroups()`. Removed: `HELPER_IDS`,
  `isSceneContent`, `getSceneObjects`, `prettyType`, `DEFAULT_LAYER`, `groupByLayer`,
  `filterLayerGroups`, `getStableKey`, `createVisibilityState`, `createSelectionState`.

  Kept: `createSceneOutliner`, `SceneOutliner`, `SceneOutlinerOptions`, the state handle types
  (`VisibilityState`, `SelectionState`, `SelectionModifiers`), and the helpers a host needs while
  rendering an outliner row — `getObjectLabel`, `getTypeLabel`, `getTrackingKey`.

### Minor Changes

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

- e3c4832: `@selvajs/visualization` no longer depends on `@selvajs/compute`.

  Mesh conversion and the viewer now work for a consumer who has neither Selva nor Rhino.Compute:
  `shared/`, `parse/`, `render/` and `scene/` need only `three`, `rhino3dm` and `fflate`. Four things
  moved in-package:

  - **`VisualizationError` replaces `RhinoComputeError`** in the parse layer. The old name described a
    transport the failure had nothing to do with — on the plugin's WebSocket path a corrupt mesh blob
    never went near Rhino.Compute. **The `code` values are unchanged** (`VALIDATION_ERROR`,
    `INVALID_STATE`, `ENVIRONMENT_ERROR`), so catch-sites matching on `error.code` keep working; only
    code matching on `instanceof RhinoComputeError` or `error.name` needs updating.
  - **A local logger** (`getLogger`/`setLogger`/`enableDebugLogging` from
    `@selvajs/visualization/render`). It defaults to no-op, exactly as compute's does, so output is
    unchanged. For one sink across both packages:

    ```ts
    import { setLogger } from '@selvajs/visualization/render';
    import { getLogger } from '@selvajs/compute';

    setLogger(getLogger());
    ```

  - **A local `decodeBase64ToBinary`**, copied from compute rather than imported.
  - **The Grasshopper response envelope is now declared structurally** as `DisplayComputeResponse`
    (exported from `@selvajs/visualization/parse`) — only the fields the parser actually reads.
    `getThreeMeshesFromComputeResponse` is otherwise unchanged and compute's
    `GrasshopperComputeResponse` stays assignable to it, so existing calls need no edit.

  The package now depends on nothing from Selva at all: the solve session, which was the one part
  still reaching for `@selvajs/schemas`, has moved to `@selvajs/solve/client`.

### Patch Changes

- 46327d9: Fix `initThree`'s `edges` options being silently dropped: `maxTriangles`, `maxSegments` and
  `screenSpaceFallback` never reached the edge pipeline.

  All three are documented on `EdgesConfig` and read at runtime — `applyEdges` forwards the two caps to
  `addEdgesAsync`, and `updateEdgeFallback` checks `screenSpaceFallback` before switching the
  screen-space edge pass on. But `applyDefaults` never copied them out of the caller's options, so they
  resolved to `undefined` on every viewer: the triangle cap was pinned to its 4M default (a host could
  neither lower it to protect a weak GPU nor raise it), and `screenSpaceFallback: false` did nothing.

  `ResolvedOptions` is `Required<>` only at the top level, so `edges` kept `EdgesConfig`'s optional
  members and the omission type-checked. `applyDefaults` now passes the three through — left
  `undefined` when unset, so `resolveOptions` in `edges/options.ts` stays the single owner of the 4M /
  2M defaults instead of a second copy free to drift. A regression test asserts every `EdgesConfig` key
  survives resolution.

  Found by GPU-verifying the screen-space edge pass in a real browser, which no unit test can cover.
