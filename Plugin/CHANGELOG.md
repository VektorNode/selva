# Changelog

All notable changes to the Selva Grasshopper Plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Solve in** in the builder's app settings names the units Selva solves the definition in. It stays on millimetres until you change it, and a note appears when the open Rhino document is in other units. The preview in Rhino still uses the open document's units. Update Selva too: an older one refuses the newer schema.
- Selva app: **Export as app** remembers the icon a definition was last exported with. It is saved with the definition.
- Selva app (Mac): releases can include a signed, notarized `Selva-<version>.dmg` once Apple signing is set up. `SelvaApp` in Rhino for Mac now explains that the app runs its own Rhino: quit Rhino and open Selva from Applications.

### Changed

- UI schema 2.24.0: every input saves its `atMost`, and its `inputStructure` now says what the param takes: `tree` with Tree Access on, `list` with At Most above 1, else `item`. It said `item` for all of them before. Both follow the param on every save. Update Selva before the plugin on its Rhino.Compute server: an older Selva refuses the newer schema.

### Fixed

- An input that Selva sends empty falls back to what is wired into it, or to its first option, on Get Color, Get File, Get Image, Get Value List and Get Dynamic Value List. It solved with no data before.
- Get File, Get Image, Get Server File, Get Value List and Get Dynamic Value List wait for what is wired into them. When the input solved before its source, it solved as if nothing were wired.
- A text input placed before Selva has scanned it gets no placeholder. It read "Enter undefined" before.
- The sync preview in the builder opens for layouts with more than one line break. It failed with an error before.
- Applying name changes from the builder's sync dialog can be undone in Grasshopper, in one step that restores the layout and the names on the canvas.
- Uploading to Selva into a new project shows the **Creating the project** step while it runs.
- Hiding or disabling an input in the preview solves with its default right away. It solved once with the value set while the input was visible.
- The builder's settings search finds **Make files on download**, **Default view** and **Keep exact position**.
- A definition with no background colour opens on `#E6E6E6`, the colour the builder's settings show for it. It opened on a lighter grey before.
- The preview redraws the 3D view only when a solve brings new geometry, not on every edit or progress message.

## [0.27.0-beta.1] - 2026-12-03

### Added

- Selva app (Windows): **Export as app** in the builder saves a definition as a file that opens in its own window, with Rhino running out of sight. The `SelvaApp` command starts it, and `SelvaSetup.exe` installs Selva without Rhino's package manager. After a package manager install or update, app files open again once Selva has loaded in Rhino.

## [0.26.2] - 2026-12-02

### Fixed

- Curves under a surface no longer show through it in the panel's viewer, such as engraving on a sheet covered by another one, seen from a few metres away. Curves now draw 1 px wide unless they set their own width, as in Rhino. Every pixel across a wider line took the depth of its centre, and beside a surface seen at a shallow angle the outer pixel landed in front of it.
- With edges off, a part just behind a surface seen at a shallow angle no longer shows through it. Surfaces are pushed back in depth only while edge lines are shown, where the push keeps crease lines at full width.

## [0.26.1] - 2026-12-02

### Fixed

- Metal in the Rhino panel's viewer no longer turns black after the panel is resized across its narrow layout. The layout swaps viewers, and the new one kept the old one's reflections, which were already freed.

## [0.26.0] - 2026-12-01

### Added

- On Rhino.Compute, the plugin reads what a definition holds beyond its form, for Selva's version history: the plugins it was saved with and which the server loaded, its components and whether they are obsolete, values set on the canvas, script fingerprints and wiring. It also reads a script's code on request for a code diff. Scripts and panels that look like they hold a credential are flagged by rule name; the matched text never leaves the file.
- UI schema 2.22.0: a Get Geometry, Get Point, Get Line or Get Plane input saves its `atMost`, and a Get Geometry its type filter as `geometryTypes`. Both follow the param on every save. Selva reads them to offer its drawing tools only on inputs that take curves or points, and to stop at the count the input takes. A schema saved at 2.21.0 loads unchanged and gains both on its next save.
- UI schema 2.21.0: a number input can carry a `unit` (e.g. "mm"), set in the builder and shown after the value. A schema saved at 2.20.0 loads unchanged.
- Preview solves, for a schema with `previewSolves` on. A Rhino.Compute solve sent as a preview skips each Selva file component whose every recipient is a Context Bake the layout shows only as a Download, and lists those outputs in the verdict's `deferred`. A file component that feeds a Download but also anything else is made every solve; on the canvas a remark says why.
- Solve Mode (Selva › Utilities): its `Preview` output is true in a preview solve, to gate production-only work above the file components.
- Options Table (Selva › Utilities): one table of valid combinations fills Get Dynamic Value Lists that depend on each other. Table takes delimited text, one combination per line under a header line, so a Panel pasted from a spreadsheet works as is. Wire the output into the first input, that one into the next, and so on, and into a Context Bake. Each input reads the column named like it (else the next free column), offers the values the picks before it leave, and resolves its own pick in the same solve. One input may feed several, which then narrow independently. An input wired into By, such as a Get Value List or a Get Boolean, narrows the table without being filled from it. Columns no input reads stay in Grasshopper. An input that a Repeat is wired into as well narrows once per row. The web UI narrows the lists itself, without a solve. It only shapes the form: the inputs output plain text, so the definition still solves with the component deleted and the inputs swapped for Value Lists.
- Repeat (Selva › Utilities): shows the Get Dynamic Value Lists wired from its output once per row in the web UI, rows from Keys with optional Labels and Section. Options takes a Panel of names, one per line, and gives every row that list, so a repeated input needs no second component; leave it empty for an input that Set Dynamic Value List or Options Table fills. Each repeated input outputs one item per row, and finds its pick by row key, so a pick stays with its row when rows come and go.

### Changed

- A Get Dynamic Value List wired from Set Dynamic Value List, Options Table or Repeat resolves its pick in the same solve: a pick still offered stays, anything else takes the first option, with a remark. A chain of lists solves once instead of once per link. Set Dynamic Value List finds its target from that wire. With only a target picked in the builder it works as before, and a remark suggests the wire unless the options are computed from that input.
- Bake Files creates nested folders for a file name with slashes, the way the web download already did. A file name whose last part can't be a file name (`C:x`, `..`, `plan:v2`, `nul`) fails the bake with an error instead of writing somewhere unexpected.
- An older saved UI schema keeps its saved `lastModified` when loaded; it changes on the next save.

### Fixed

- Display no longer hangs a Rhino 9 solve on a long, thin face such as a sheet-metal bend. Rhino 9's mesher never returned on one under its default settings, holding a Compute worker until it was restarted. Without its own Meshing Settings, Display now meshes with Rhino's defaults minus the grid aspect ratio; ordinary geometry gets the same mesh as before.

### Security

- On Rhino.Compute, Get File and Get Image refuse a file path that arrives in the solve request. A caller could name any file on the server's disk, or a UNC share that then received the server's credentials; share-link visitors could too. A request now names only data it sends or a URL. Paths wired into the component on the canvas, and files picked in Rhino, work as before.
- Image and file URL inputs refuse an IPv6 address that wraps a private or link-local IPv4 address (NAT64, 6to4, IPv4-compatible, IPv4-translated, Teredo), which could reach a cloud metadata endpoint.
- Get Server File refuses a path that leaves the data folder through a symlink or junction.
- Bake Files keeps every file inside its base folder: a Sub Folder segment containing `: < > " | ? *` or a control character, ending in a dot, or naming a Windows device (`CON`, `NUL`, `COM1`) is dropped, and a file name like `../../x` can no longer escape.

## [0.25.2] - 2026-11-17

### Fixed

- A definition saved with a newer plugin (for example a beta) no longer fails on a Selva server as "authored with a newer Selva plugin": the plugin restamps a newer minor schema format to its own.

## [0.25.1] - 2026-11-06

### Added

- The UI Bridge answers `readLayout` and `applyLayout`: scripts and agents read and lay out the form by parameter nickname over the bridge's WebSocket, without the canvas. Player sessions can only read.
- A finished local solve reports its five slowest components in `solveEnded`, by nickname and milliseconds.
- Plastic presets in Material Preset: glossy, satin, matte, textured, soft-touch, clear and frosted. Wire one into a Three Material's Base and set its Color. Textured carries a moulded grain, the new Molded finish, which Finish Strength deepens; soft-touch has a soft glow at grazing angles.
- Wood presets in Material Preset: Oak, oiled; Maple, lacquered; Wenge, oiled. Matching Oak, Maple, Wenge and Walnut finishes on Three Material. Every wood finish now draws growth rings with the arched figure of a flat-sawn board, matched to photos of each species: open pores on walnut and oak, hairline rings on maple, high-contrast bands on wenge. The Walnut preset is darker and less red, and uses the Walnut finish.
- Stone and paving presets in Material Preset: Limestone, honed; Travertine, honed; Granite, flamed; Marble, polished; Slate, cleft; Terrazzo; Concrete paving; Granite setts; Gravel. Matching finishes on Three Material, drawn at real size with World mapping: slab and sett joints, travertine voids, marble veins, cleft relief and pebbles.
- Three Material has Thickness and Tint inputs for glass. With a Thickness the glass refracts what is behind it and takes on the Tint through its depth.

### Changed

- Glass without a Thickness (the Glass preset included) renders as a thin pane: panes behind panes now show, reflections stay at full strength, and the viewer no longer draws the scene twice a frame for it. Glass no longer casts a black shadow, darkens what is behind it with ambient occlusion, or gets outlined like a solid.
- Rough glass and clear plastic (roughness 0.2 and up) render frosted, blurring what is behind them. Frosting redraws the scene a second time each frame, as glass with a Thickness does.
- Part mapping measures V around curved faces instead of projecting it, so wood grain and brushed or rolled metal no longer jump at every facet of a tube, a turned leg or a bent panel. On a face cut across the grain, U now follows the part's widest direction instead of an arbitrary one. A bent board's grain follows the board around the bend, where it used to turn 90° at the seam between the bend and a long flat; a folded profile strip keeps its grain along the strip.
- Metal sheet keeps its colour at every angle. A standing panel no longer turns brass olive or copper brown, and a sheet lying face-up no longer clips to white in the sun.
- Three Material's Anisotropy stretches highlights across the grain, as grooves do, not along it. Panels with vertical grain no longer wash out to a pale card, a ball keeps its spun swirl at the pole, and brushed grain stays linear at a few metres instead of breaking into speckle.
- Wood finishes no longer repeat on long or wide surfaces: planks vary in width, shade, taper and where the pith sits. Pores are thin, sparse dashes instead of dark blotches that hid the grain on edges.
- The night look is lit by the model's lamps instead of fill. A surface away from any lamp goes dark, and polished metal no longer mirrors a lit studio.
- The Rhino panel's launcher page follows the web UI's design tokens: surface, raised and well fills, the shared borders and radii, and a neutral accent. The green accent and the text-colour tints are gone, and the icon tile is neutral.

### Fixed

- A Drawing View with dimensions, leaders or text prints at the size and scale it was given. Their offsets and text sizes are paper millimetres but were measured as model units: in a model drawn in metres, a Length 170 plan printed at 52 mm, and in a millimetre model the dimensions hung outside the view.
- A Title Block inside a Grid, Stack or Frame, on the page or in a header or footer, fills in `{page}`, `{pages}`, `{date}` and `{scale}`. It printed the tokens as written, and `{scale}` ignored the views in a Grid.

### Obsolete components

- **Three Material** (`8313D290` → `938B5C95`): appends optional `Thickness` and `Tint` inputs, hidden until asked for. Old definitions upgrade on request with every wire and value kept.

### Upgraders

- `GH_ThreeMaterialUpgrader_To_0_24_2`: `8313D290` → `938B5C95` (appends two optional inputs).

## [0.24.2-beta.5] - 2026-11-04

### Changed

- The Compute render switch moved from the builder's Compute panel to a new Rendering section in the Viewer panel.
- The viewer no longer shows a progress bar along its top edge while a solve runs.
- Dropdowns open up to a fixed height instead of filling the space left on screen.
- Shorter wording in the Selva upload dialog and its result screen for live and draft versions.

## [0.24.2-beta.4] - 2026-11-03

### Added

- The schema builder selects several rows at once: Shift-click parameters in the sidebar or items on the canvas, then drag them together.
- Dragging a parameter or item over another tab opens that tab's group list, so you can drop it into a group there or into a new group without switching tabs first.

### Changed

- The UI typeface is Hanken Grotesk, replacing Familjen Grotesk.

## [0.24.2-beta.3] - 2026-11-03

### Added

- Display To File records the document's units in the `.slvm`, and Display From File and Combine Display warn when a file's units differ from the open document's. Before, a file from a millimetre document loaded into a metre document displayed 1000 times too large with no message.

## [0.24.2-beta.2] - 2026-10-30

### Fixed

- The release build's Rhino 8 verification found no Rhino SDK assemblies, which blocked 0.24.2-beta.1 from publishing. It has the same content as that release.

## [0.24.2-beta.1] - 2026-10-30

### Fixed

- The Selva panel follows the Grasshopper canvas. Switching tabs or opening another definition moves the panel to that document's UI Bridge, or back to the launcher if it has none. Before, it stayed on the old document and its input went unanswered.

## [0.24.1] - 2026-10-30

**Requirements:** Rhino 9, or Rhino 8.21 or later. The plugin targets .NET 10 on Rhino 9 and .NET 8 on Rhino 8. The .NET Framework 4.8 build is gone, so Rhino 8 in .NET Framework mode and Rhino 8 before 8.21 can't load it. Earlier releases stay installable there.

### Changed

- Builds against the stable Rhino 9 SDK (9.0.26300) instead of the first Rhino 9 beta.

## [0.24.0-beta.2] - 2026-10-30

**Requirements:** Rhino 8.12 or later. On Rhino 8 the plugin targets .NET Framework 4.8 and .NET 8 (was .NET 7), and on Rhino 9 it targets .NET 10.

**Older plugins and new schemas:** a schema with geometry inputs or button-style checkboxes loses them when saved by a plugin older than this release. A schema with option icons or thumbnails needs plugin 0.24.0, so 0.23.0 betas refuse it and don't strip the pictures. Update the plugin on every machine that edits these files.

### Added

- Selva panel: the web UI opens in a Rhino panel that docks or floats, instead of the browser. Enabling the UI Bridge opens it. The component's Open UI item brings it back, and Shift shows Open UI in Browser.
- Player sessions: the panel's launcher, the `SelvaOpen` command (it takes a path, for toolbars and scripts) and Open another… open a definition with Grasshopper's editor hidden. The definition runs from its UI and nothing is written back to the file. Edit in Grasshopper, or showing the editor, turns the session into an author session. The launcher lists recent definitions.
- Get Geometry, Get Point, Get Line and Get Plane inputs (schema 2.16.0): in the Selva panel, the UI picks objects in the Rhino viewport, and Esc cancels the pick. Selva leaves these inputs out and solves with the definition's own values.
- Track picked objects (schema 2.18.0), a switch in the builder's Local panel: geometry picked in the viewport follows its Rhino objects, so editing or moving one re-solves and deleting one drops it. Off, a pick is a snapshot, as before.
- Esc aborts a bridged solve on a quick tap, not only when held. It still waits for the running component to finish.
- A boolean input can show as a button (`displayAs: 'button'`). Pressing it sets the toggle for one solve.
- Value lists show as a button row or as image tiles, and each option can carry an icon or a thumbnail (schema 2.17.0). The `.gh` stores each picture once.
- In the panel, file inputs, presets and downloads use Rhino's own open and save dialogs.
- `SchemaLayout.Read` and `Apply` lay out a definition's form by parameter nickname, for scripts and AI agents: the whole layout as one JSON spec, ids kept for what survives, refused with every error named.

- Upload to Selva: the builder signs in to a hosted Selva instance through your browser, or with a pasted API key, and uploads the open definition as a new definition or as a new version of the one this file went to before. The key stays in your system's credential store (Credential Manager on Windows, the keychain on macOS) and never reaches the web UI. An upload lands as the draft unless Make live is on.
- Builder: the App panel sets the definition's category and tags next to its name and description, marked Compute since only Selva uses them. Selva copies all four in when the definition is uploaded.

### Changed

- Display meshes Breps and surfaces with Rhino's Default meshing when nothing is wired to Meshing Settings, instead of FastRenderMesh. On Rhino 9 a sphere drops from about 9,900 vertices to 560, so curved geometry meshes, sends and caches roughly 18 times faster and smaller, and looks slightly more faceted. Wire a Meshing Settings value to get the old density back.
- Display stops filling the mesh cache with geometry that changes every solve. After three solves in which under a tenth of its items were reused (a slider moving every object, say), it stores only items that repeat from the solve before, so a drag no longer evicts meshes other solves would reuse. One solve that mostly reuses its meshes turns full caching back on.
- Builder: the sidebar splits into Parameters, App, Local and Compute panels that remember their folds and filters, each tab gets a settings bar (icon, name, panel side, visibility), and a Save button highlights while there are unsaved edits. App holds what applies everywhere, Local what only this plugin's preview uses (Local render), Compute what only Selva uses (Compute render, and a list of inputs filled by something other than the form). The panel tabs shrink to icons when the sidebar is narrow.
- Builder: an input's value source sits in a Compute only section at the end of its card, picked with Form, Client app or Server buttons, and a collapsed card shows a chip when its value comes from a client app or the server.
- PDF export runs on PDFsharp 6.2.4 instead of PdfSharpCore and ImageSharp, and renders about twice as fast on large drawings. Rendering the same drawing twice on the same machine gives identical bytes. Windows and Mac re-encode images differently, so the same drawing gives different bytes on each. A JPEG from Draw Image now embeds at quality 92 instead of being re-compressed to quality 75, so photos look sharper and files with many photos get somewhat larger.
- Draw Image: WebP images are skipped in PDF output, with a warning; SVG output still embeds them. The same goes for PNG and JPEG on a machine without System.Drawing. Images from the Selva web UI arrive as PNG or JPEG.
- Render PDF warns when it can't make the file deterministic, instead of writing a dated file without saying so.
- UI Bridge: Open UI in Browser is now Open UI and shows the Selva panel. The browser option appears when you hold Shift.
- Local render and Compute render each drive one host: the plugin's preview shows the 3D viewer only with Local render on, Selva only with Compute render on. Either switch used to turn the viewer on in both.
- Get Color, Get File, Get Image, Get Server File, Get Value List and Get Dynamic Value List behave like Rhino's own Get params. Right-clicking one sets Prompt, At least, At most and Tree Access. They pass on as many values as At most allows instead of only the first, and keep the branches Rhino.Compute sends. In Grasshopper Player each asks for its value (a color picker, an open-file dialog, or a pick from the list's options) instead of ending the command. Saved files open unchanged.
- Get Image passes on every item of a wired source instead of only the first.
- Three Material, Title Block, Path Style, Layout Override, Table, Text Style, Linear Dimension and Angular Dimension show only their common inputs when placed, like Rhino 8's Model components. Zoom in and click the chevron under the inputs, Shift + double-click, or right-click > Show all parameters for the rest; the chevron above, Ctrl + double-click or Hide unused parameters hides every input that is neither wired nor changed from its default. A hidden input keeps its default. The zoomed-in + and − between inputs add or remove one at a time.

### Fixed

- With the panel and a browser tab both open, one page that stops reading (the panel while Rhino solves) no longer holds up the other, and no message is dropped for it: each page has its own send queue, and a page that falls hundreds of megabytes behind is disconnected and reconnects with the current state. A solve's result and its mesh frames go out back to back, so a following solve can no longer slip between them and show the previous solve's meshes as the new result.
- A number or integer value outside its widget's min/max is clamped to the range before it reaches Grasshopper, with a warning. The page already clamped, but a stale page or a hand-written request didn't, and a sphere count of 9999 against a maximum of 250 froze Rhino for over a minute.
- A rejected value (not a number, an unknown value-list item) no longer leaves an error on the UI Bridge that every later solve reported as its own until the bridge restarted. The page shows the rejection as a notification instead.
- A cancel that arrives just after a value change, before the solve has started, now stops that solve. It used to be lost and the solve ran to the end.
- The UI no longer goes dead when a scheduled solve never starts (a disabled solver, say). Updates held back for it apply after two seconds instead of waiting forever.
- An error while collecting or sending a solve's results no longer leaves pressed buttons latched or drops the value updates held back during that solve.
- Cancelling a solve stops Display from meshing the remaining items, and Display leaves a core free for Rhino while it works.
- A cancelled solve no longer flashes full progress before it ends.
- Builder: dragging a tab or group two or more places forward drops it where you let go, instead of only one place forward.
- Builder: an item card's Span field shows 1 when the item has no span saved, instead of an empty box.
- Builder: tab and group edits mark the draft unsaved and can be undone, so the unsaved-changes prompt fires and a Grasshopper broadcast no longer drops them. Edits made while a save is in flight stay unsaved.
- Get Image receives its value on Rhino.Compute. It solved on its wired fallback, because Compute had no handler for it. Needs a Rhino.Compute fork build with the generic contextual handler; value lists keep working on older fork builds.

### Security

- PDF export no longer bundles ImageSharp, which had five unfixed advisories on the version PdfSharpCore could use. Draw Image decodes PNG and JPEG with System.Drawing and re-encodes them, so the PDF library only ever reads images that encoder wrote.
- UI Bridge: the local WebSocket only talks to the page the component opened. It refuses connections from any other origin or with a forged `Host`, and a socket must first send the secret the plugin puts in the page URL's fragment. Until now any web page open in the same browser could connect while the bridge was enabled, read the schema and values, and change inputs, the saved schema and parameter names. A browser tab opened before this update has to be reopened from the component.

### Obsolete components

- **Three Material** (`31100A9A` → `8313D290`), **Title Block** (`A2501A92` → `B0FA5F7E`), **Path Style** (`3F5C21A9` → `4CEFA814`), **Layout Override** (`3F5F0E10` → `6B443A70`), **Table** (`2B7C8D3E` → `2CF47AC1`), **Text Style** (`D37B61DB` → `6D5CCE51`), **Linear Dimension** (`90160C4E` → `1F0FE0F9`) and **Angular Dimension** (`A90C4D76` → `2D0CD233`): same inputs in the same order, rarely used ones hidden until asked for. Old definitions keep working and upgrade on request; the upgrade keeps every wire and value and hides the unused inputs.

### Upgraders

- `GH_ThreeMaterialUpgrader_To_0_24`, `GH_TitleBlockUpgrader_To_0_24`, `GH_PathStyleUpgrader_To_0_24`, `GH_LayoutOverrideUpgrader_To_0_24`, `GH_TableUpgrader_To_0_24`, `GH_TextStyleUpgrader_To_0_24`, `GH_LinearDimensionUpgrader_To_0_24`, `GH_AngularDimensionUpgrader_To_0_24`: one hop each to the hiding version.

## [0.23.0-beta.3] - 2026-10-13

### Changed

- PDF export is faster on documents with many drawing views: a path's bounds are computed once instead of on every layout measure pass, which nested grids and stacks repeat many times.
- An image repeated on every page (a header logo) is embedded in the PDF once instead of once per page, so it is decoded once and the file shrinks; pages render identically.

## [0.23.0-beta.2] - 2026-10-09

### Fixed

- WEBP images in PDF export embed lossless with transparency. PdfSharpCore had re-encoded them as JPEG, which smudged logos and put them on a grey box.

## [0.23.0-beta.1] - 2026-10-08

### Security

- PDF export embeds only PNG, JPEG and WEBP images, checked by their file signature. Other formats (TIFF among them) are skipped instead of handed to ImageSharp, which has open TIFF decoder advisories.
- Five ImageSharp 2.1.13 advisories (2026-10-07) are suppressed in `Selva.Drawing`: their fix needs ImageSharp 4.x, which the PDF stack can't load. The rest are unreachable from Selva; a crafted embedded image can still cost memory.

## [0.22.0] - 2026-10-03

### Added

**Hidden tabs** (schema 2.15.0)

- Tabs take an optional `visible` flag, toggled with the eye button on a tab in the builder. A hidden tab never shows in the web UI; its inputs still solve with their current values.
- A tab whose groups are all hidden (by `visible: false` or visibility conditions) is hidden too, and a side panel with no visible tabs collapses away. Saved schemas upgrade automatically; absent means visible.
- Update Selva Cloud before installing this plugin on a Rhino.Compute server: an older Selva rejects 2.15 schemas.

**Material Preset component** (`Selva > Display`)

- Outputs a ready material for a real finish: stainless steel brushed, aluminium mill finish, galvanised steel, weathered titanium zinc, copper, coil-coated (RAL), wood, concrete, glass, brass, titanium. Metal and concrete base colours are measured values from physicallybased.info. Wire it into a Display, or into Three Material's `Base` to override parts of it.
- Materials carry an optional `FinishStrength` (wire `finishStrength`) that scales the brushed or rolled finish; 0 turns it off. Presets can set it; Three Material passes its `Base`'s through.

**Live solve channel**

- The plugin reports each solve while it runs: `solveStarted`, `progress`, diagnostics and `solveEnded` as `SolveEvent`s. Locally they ride the WebSocket; on Rhino.Compute (VektorNode fork) the plugin POSTs them to the callback named in the request's `selvaevents` block, batched with a heartbeat. In plain Grasshopper they are dropped.
- Abort from the web UI: a `cancelSolve` WebSocket message locally, the callback reply's `abort` flag on Compute. Either sets Grasshopper's abort flag, so the solve stops at the next component.
- The plugin decides each solve's verdict once (`SolveOutcome`: diagnostics, blocked, aborted). Locally it travels on the `outputs` envelope as `outcome`; on Compute the fork returns it as the response's `selva` block. A blocked or aborted solve sends empty outputs, so the client clears the previous result.

**Message component** (`Selva > Utilities`, hidden)

- Raises a remark, warning or error when `Condition` is false and passes `Condition` through as `Passed`. An error blocks the solve's outputs from reaching the web UI; downstream components still compute, so gate expensive work on `Passed`.
- `Level` (Remark/Warning/Error) and `Notify` (Popup/Log) are integer inputs with named values on right-click. Log adds the message to the list without interrupting; errors always interrupt.

**Report Progress component** (`Selva > Utilities`, hidden)

- Wired inline before a step, it passes `Data` through and shows `Message` with a progress bar in the web UI. The plugin derives the fraction from which reporters run this solution, weighted by each step's last timing, so authors never write one and the bar only moves forward.

### Fixed

- Changing a Value List from the web UI no longer solves the definition twice.
- Upgrading an obsolete component keeps values internalized in its colour, file and other non-primitive inputs. They were dropped, so an upgraded Three Material with a set colour turned white.
- Web Display's grain UVs (anisotropic materials) no longer tilt on coarse flat parts or squeeze texture on faces oblique to the grain, follow each leg of a mitred corner piece instead of running vertical, and are now in millimetres whatever the model unit.

### Added

**Prepare UI Inputs**

- New `Selva > UI` component, `Prepare UI Inputs` (`Plugin/Selva.GH/Features/UIBuilder/Components/GH_PrepareUIInputs.cs`). Registers existing Number Sliders, Value Lists, Boolean Toggles, and Panels by instance GUID, previews the contextual parameter (`Get Number`, `Get Integer`, `Get Value List`, `Get Boolean`, `Get String`) each one infers from its live data, and inserts it between the control and the inputs it drives - or beside a disconnected control - as one undoable, previewed operation. Existing compatible `Get` parameters are recognized and can be adopted, renamed, or repaired. Removal reverses the insertion and never deletes a node the component did not create or explicitly adopt.
- Ported from a WASPer plugin prototype (`Components/1.2_Studies/Sm06`) per `00_Plans/SELVA_PREPARE_UI_INPUTS_PLAN.md`; the classification and inference math live in `Services/PrepareUIInputInference.cs`, split out with no Grasshopper dependency so it is covered by unit tests in `Plugin/Selva.Tests`.

### Changed

**`sourceComponentId` is now `batchId`**

- The field was never "the component that made this mesh" — it is the batch's identity namespace, which with a mesh's `originalIndex` forms the key that survives a solve (hidden state, selection, per-object overrides). It is usually the producing Display's InstanceGuid, but a combined batch takes the combiner's id, and the old name actively misled there. "Which component produced this mesh" is the per-mesh `gh:component` attr instead.
- Renamed in the C# API and in the SLVM `EXTN` chunk. **The JSON wire name is unchanged** (`sourceComponentId` in the values envelope and on mesh `userData`): it is the contract with published `@selvajs/*` releases and is baked into every pre-v3 blob, `.gh` archive and `.slvm` file. Containers written with the old `EXTN` spelling are still read, on both stacks, pinned by a regression test each side.

**SLVM v3 — one chunked container for wire and file**

- The mesh payload is now an `SLVM` v3 chunked container (magic `SLVM`, fourcc chunks, unknown types skipped by length) — the same bytes on the wire, in `.gh` archives, and on disk as `.slvm`. It replaces three nested layers: the `DMF1` file sidecar, the JSON metadata embedded in the geometry blob, and the duplicate copy of that metadata the old file carried (a 12,679-mesh scene shrinks from 3.05 MB to 1.33 MB on disk).
- The object table is columnar and pays only for what's present: vertex/index windows are prefix sums (never stored), auto-numbered names cost one byte total, layers/names dedupe through a string pool, and per-mesh metadata is stored as sparse attr columns — the key once, then only the objects carrying it. Namespaced keys (`gh:branch`, `ifc:guid`, …) give hosts and users a first-class slot for per-mesh provenance.
- Grasshopper concepts left the core format: `sourceComponentId` and the Rhino NURBS JSON behind curves now live in a namespaced `EXTN "selva.gh"` chunk a foreign reader can skip. Object identity now travels inside the container's own table, so `Display From File` no longer restamps it on load — its `Id` input is gone; see **Obsolete components** below.
- Curves and points became core objects in the file: their polylines/positions are stored through the same quantize+delta codec as meshes (`CRVS`/`PNTS` chunks) instead of JSON double arrays. Data-URI textures are extracted into binary `TEXR` chunks and reconstructed on read.
- Everything old still reads: `DMF1` files, bare SLVA/SLVZ blobs in saved `.gh` files, and every geometry blob back to v1 — readers dispatch on the leading magic. New bytes are always SLVM v3, so the web app must run a matching `@selvajs/visualization` release.
- The codec (reader/writer, container, identity) moved into its own Rhino-free `Selva.Slva` project, so it builds and tests independently of `Selva.GH`. See [Selva.Slva/README.md](./Selva.Slva/README.md).

**WebDisplay → Mesh cast: bulk join, honest validity**

- Casting a Web Display into a Mesh param now appends the whole mesh sequence in one call instead of one `Append` per mesh — quadratic before, 27 s → 35 ms on a 12,679-mesh batch — and validates the joined mesh with `IsValid` instead of `Faces.Count > 0`, so a failed join fails the cast instead of leaking corrupt geometry downstream.
- Degenerate faces produced by quantization (triangles thinner than one int16 step collapse to a line) are culled when meshes are rebuilt from a batch, so previews, casts and the new components below always hand Grasshopper valid meshes.

### Added

**Deconstruct Display component**

- Unpacks a Web Display into one Rhino mesh per entry in its mesh table — with names, layers and material colours as parallel lists — instead of forcing the single-mesh join. The route that preserves per-mesh identity on large batches.

**Combine Display component**

- Collapses every branch of a Web Display tree into one payload on the same path: a branch holding five Displays becomes one. The tree structure survives, so a downstream **Display To File** writes one file per branch instead of one per item, and the viewer receives one payload per branch.
- Merging is a real re-encode, not a concatenation. Materials dedupe across a branch, so Displays sharing a material collapse into one group — one draw call in the browser instead of several — and the geometry is re-quantized over the branch's union bounding box for a single optimal blob. Measured on two real scenes (6,043 + 12,679 meshes): 2.31 MB of separate payloads → 1.90 MB combined, in 0.7 s.
- Each merged payload takes its own id (the component's, plus the branch path) for web pick identity, so every mesh records where it came from in the `gh:component` / `gh:originalIndex` metadata attrs — provenance survives the merge, and survives a second merge too. An unreadable input is skipped with a warning naming its branch instead of failing the whole combine.

### Performance

**WebDisplay: SLVA v4 — 28–50% smaller mesh payloads**

- The mesh wire format gained a fourth version. Its delta-filtered vertex, index and UV streams can now be stored as byte planes (all X deltas, then Y, then Z, low bytes before high) instead of interleaved values. Near-zero deltas turn the high planes into runs of zeros, so the DEFLATE pass compresses far better. Measured through the real writer: a welded 65k-vertex surface 144 KB → 104 KB (−28%), a 262k-vertex surface 636 KB → 409 KB (−36%), a 3000-part CAD scatter 116 KB → 58 KB (−50%). Cloud delivery multiplies each saving by 1.33×, since the payload is base64-encoded.
- **The layout is chosen per blob, by measurement.** Neither layout wins everywhere: planar byte-split wins on locally-coherent geometry, but interleaved wins by up to 44% when a batch is mostly byte-identical repeated parts (an arrayed screw, an instanced facade panel), because it keeps each copy's bytes contiguous for DEFLATE's LZ77 window to match as one run. The crossover sits near 75–80% identical repeats — too close for a heuristic — so the writer trial-deflates both layouts and keeps the smaller, recording the choice in a flag bit. On every measured shape the emitted blob is now no larger than either fixed layout, and an instanced part-array is 3.5% of its quantized payload (was 4.6%).
- The probe costs two extra `CompressionLevel.Fastest` DEFLATE passes over the vertex stream, and is skipped below 4,096 vertices. Encoding already runs on the component's background task, so this never blocks the solver thread. Decoding is unaffected — slightly faster, in fact, since there is less to inflate.
- Blobs written by older plugin versions keep decoding unchanged: saved `.gh` files, `.slvm` mesh files and cached compute results. Frozen pre-v4 golden fixtures pin that on both the C# and TypeScript sides.
- Quantization is untouched, so visual output is identical — this is a pure byte-layout change.

### Obsolete components

- **Three Material** (`80CD38E5-BC9E-47E4-88EE-8F35B7E109CC` → `31100A9A-AA13-43EF-9C2C-8F3C56BC6D68`): appends optional `Base`, `Mapping`, `Texture Size`, `Finish`, `Transmission` and `IOR` inputs. `Base` takes a material to start from, such as a Material Preset; every wired input overrides its value. `Mapping` picks the texture coordinates: Surface (Rhino's), Part (along each part's grain, in mm, offset per part), World (box projection in mm) or Authored (the input mesh's own UVs in model units, such as flat-pattern positions from a sheet-metal unroll; Part when it has none). `Texture Size` is the real width one texture repeat covers, in mm. `Finish` adds procedural brushed or rolled streaks along the grain. `Transmission` and `IOR` are for glass. Color, Metalness, Roughness, Opacity and Transparent lost their persistent defaults so a base can fill them; unwired and without a base they fall back to the old defaults. Old definitions upgrade automatically.
- **Three Material** (`B7665E1A-C4CC-49D6-8EDB-4AAEF045D9A8` → `80CD38E5-BC9E-47E4-88EE-8F35B7E109CC`): appends optional `Reflection`, `Clearcoat`, `Clearcoat Roughness`, `Anisotropy`, `Anisotropy Rotation`, `Roughness Map` and `Normal Map` inputs. Unwired, each stays off the wire and the viewer keeps its default. `Reflection` beats the look's value so a metal stays reflective in every look; `Clearcoat` replaces the automatic satin coat on metals. Anisotropy and the two maps make Web Display carry the mesh's texture coordinates; anisotropy is dropped for meshes that have none. Old definitions upgrade automatically.
- **Display From File** (`8B2E5C71-9A34-4F6D-B017-3C4D5E6F7A81` → `B9FCCDF3-DBA3-47C0-BEAA-078ABFB92241`): the `Id` input is gone now that SLVM v3 carries object identity in the container's own table, so loading no longer needs to restamp it. Old definitions upgrade automatically; the `Id` wire is dropped.

### Upgraders

- `GH_ThreeMaterialUpgrader_To_0_22`: `80CD38E5` → `31100A9A` (appends six optional inputs).
- `GH_DisplayFromFileUpgrader_To_0_18`: `8B2E5C71` → `B9FCCDF3` (drops the `Id` input).
- `GH_ThreeMaterialUpgrader_To_0_21`: `B7665E1A` → `80CD38E5` (appends seven optional inputs).

## [0.14.0-beta.2] - 2026-06-29

### Added

**WebDisplay: transform & geometry casting**

- The `Web Display` param now responds to spatial transforms. Move, Rotate, Scale, Orient, Mirror (and any `Transform` component) and `SpaceMorph` deformers relocate the displayed geometry: `DisplayBatchTransformer` decodes the batch, moves the mesh vertices and curve/point items, and re-encodes a fresh batch. Viewport preview and the web payload both follow.
- A `Web Display` can now be cast straight into a `Mesh`, `Curve`, or `Point` param: the mesh cast joins every mesh in the batch into one; the curve/point cast returns the first item of that kind. Existing `DisplayBatch` / JSON-string casts are unchanged and take lower priority.

### Fixed

- A selected downstream `Web Display` param now highlights green (GH selection shade material / wire colour) like every other geometry param, instead of always drawing its baked batch colours.

## [0.11.2] - 2026-06-09

### Added

**File output: Metadata input**

- New optional `Metadata` input (`M`, list of `"key=value"` lines) on `Create File`, `File From Path`, `Block to File`, and `Geometry To File`, parsed via `FileMetadataParser` and attached to `FileData.Metadata` for downstream tagging/indexing.

**Upgraders**

- `GH_DataToFileGenericUpgrader_To_0_11_1`, `GH_FileFromPathUpgrader_To_0_11_1`, `GH_BlockToFileUpgrader_To_0_11_1`, `GH_GeometryToFileUpgrader_To_0_11_1`: migrate the old (pre-metadata) file-output components to their new component GUIDs, remapping every existing input 1:1 and leaving the new `Metadata` input empty.

**Obsolete components**

- `OBSOLETE_DataToFileGeneric_UntilV0_11_0`, `OBSOLETE_FileFromPath_UntilV0_11_0`, `OBSOLETE_BlockToFile_UntilV0_11_0`, `OBSOLETE_GeometryToFile_UntilV0_11_0`: hidden snapshots of the pre-metadata shapes (keeping their original GUIDs) so definitions saved before v0.11.2 load and auto-upgrade cleanly.

### Fixed

- The `Metadata` input had been added to the four file-output components in beta without versioning (same component GUID, extra param), which would have silently corrupted parameter alignment in saved definitions. Each component now carries a new GUID with a matching obsolete snapshot + upgrader.

## [0.9.0] - 2026-04-14

### Added

**WebDisplay: Layer Input**

- New `Layer` input parameter (`L`) on `WebDisplay` for grouping meshes in the scene manager (e.g. `"Structure/Walls"`)
- `MeshMetadata` now carries `layer` and `originalIndex` fields for traceability back to the GH input tree
- `MeshBatch` now carries `sourceComponentId` (the component `InstanceGuid`) so the viewer can identify which GH component produced each batch
- `MeshBatchProcessor.CreateBatch` accepts the new optional `layers` and `sourceComponentId` parameters

**Upgrader**

- `GH_WebDisplayUpgrader_To_0_9`: migrates old `WebDisplay` component (GUID `9B5515B2`) to new one (GUID `4F7A9C2E`), remapping all existing inputs to their new indices and leaving the new `Layer` input empty

**Obsolete Component**

- `OBSOLETE_WebDisplay_UntilV0_8_3.cs` added for backward compatibility with definitions saved before v0.9.0

### Changed

- `WebDisplay` component GUID updated (`9B5515B2` → `4F7A9C2E`) to reflect the breaking input layout change
- `Name` input label shortened from `"Mesh Name"` to `"Name"` for consistency
- Metadata merging improved: when a branch has more metadata strings than geometry items, all metadata entries are merged into a single dictionary for that mesh (useful for one-mesh, many-metadata patterns)
- Minor code style cleanup (single-line catch blocks, removed blank lines in `ParseMetadataString`)

## [0.7.1] - 2026-03-12

### Fix

- `RhinoDocumentConverter`: added `GC.SuppressFinalize(this)` to `Dispose()`, fixed secure wipe to regenerate random bytes per chunk (was reusing a single buffer), removed redundant variable declaration in `DocToBase64`
- `FileImporter`: replaced hardcoded `MAX_FILE_SIZE_BYTES` constant with `AppConfig.ValueLimits.MaxFileSizeBytes` to stay in sync with global config, wrapped `FileReadOptions` in `using` in `ImportObj`, guarded `doc.Layers[layerIndex]` with bounds check to prevent `IndexOutOfRangeException` on objects with invalid layer indices, disposed duplicated geometry on transform failure to prevent resource leak

Changed data input of [GH_DataToFileGeneric](Selva.GH/Features/FileIO/Components/GH_DataToFileGeneric.cs) from item to list to allow input strings like csv

## [0.7.0] - 2026-03-08

### Added

**Color Input Component**

- New `GH_GetColor` contextual parameter (`Params > Util`) that accepts a color from the web UI
- Colors are transferred as hex strings (e.g. `#FF5733`) and converted to `GH_Colour`; supports `GH_Colour`, `GH_String`, and raw string inputs
- Full `IGH_ContextualParameter` implementation with `AssignContextualData` and `AssignContextualDataTree` (for Rhino.Compute via reflection)
- Read/Write serialization for Grasshopper file persistence

**Schema System (v2.3.0)**

- Schema version bumped to `2.3.0`
- `GrasshopperParamType` extended with `"color"` variant for `Param_Colour` parameters
- `SchemaInput.inputStructure` field added (`"item"` | `"list"` | `"tree"`) to declare Grasshopper data access mode — stored for future use by the value applicator and compute pipeline; defaults to `"item"` (backward-compatible)
- Migration function `MigrateTo_2_3_0` registered in `SchemaMigrator`; no data transformation required — the C# model default handles it transparently

**Testing**

- Added `SchemaFixtureTests` — fixture-driven round-trip tests that load every `TestFiles/schemas/v*.json` file, migrate it, and assert no validation errors
- Expanded `SchemaValidatorTests` with full coverage of all validation rules: `BasicStructureRule`, `ParameterValidationRule`, `LayoutValidationRule`, `WidgetConfigRule`, `VersioningRule`, and `ConstraintsRule`
- Refactored `SchemaMigratorTests` with clearer test names and added `MigrateJson` inference tests (flat vs. tabbed layout type detection)
- Added sample schema fixture files under `Plugin/Selva.Tests/TestFiles/schemas/`

### Changed

**Code Quality & Refactoring**

- Extracted `ContextualiseIcon` helper into a shared `Utils` class (`ComputeIO/Components/Utils.cs`) — previously duplicated in `GH_Contextual_Value_List` and referenced in the new `GH_GetColor`; both `GetValueListParameter` and `GetFileParameter` now call `Utils.ContextualiseIcon`
- `BridgeCommunicationService`: added `GetSchemaFromContextBake` private method; standardized indentation across the file
- `SchemaManager`, `ValueCollector`, `BridgeCommunicationService`: reformatted from tab to space indentation for consistency with `.editorconfig`
- `FileDataGoo`: reformatted indentation (tabs → spaces), no logic changes
- `SchemaMigrator`: fixed migration dictionary to register `MigrateTo_2_0_0` under version `2.0.0` (not `CURRENT`) and added `MigrateTo_2_3_0` under the new current version
- `DocumentSynchronizationService`, `ValueApplicator`: minor cleanup

### Fixed

- `SchemaMigrator` migration dictionary previously registered the `2.0.0` migration under the `CURRENT` key — migrations after `2.0.0` would never be applied; now each migration is keyed to its own target version
- `GetFileParameter`: removed stale `_isFromContextual = false` resets in `AssignContextualData` / `AssignContextualDataTree` that were immediately overwritten; removed generic volatile data fallback for non-`Param_FilePath`/`Param_String` sources to prevent unintended data capture

## [0.3.0] - 2026-01-13

### Added

**Web Viewer Enhancements**

- Mesh selection system with click event detection via raycasting
- Optional mesh metadata callback (`onMeshMetadataClicked`) to retrieve custom metadata from clicked meshes
- Configurable selection highlight color (`selectionColor`) - defaults to red, supports any CSS color or THREE.Color
- Material cloning on selection to highlight only selected mesh without affecting other meshes sharing the same material
- Event handler control flags:
  - `enableEventHandlers` - Master switch for all event listeners (defaults to true)
  - `enableClickToFocus` - Individual control for click-to-focus behavior
  - `enableKeyboardControls` - Individual control for keyboard shortcuts (F, Space, ESC)

**Type Safety & API Improvements**

- Proper TypeScript types for viewer configuration (`EventConfig`, `ThreeInitializerOptions`)
- Type-safe model unit handling with `ModelUnit` type derived from valid scale factors
- Improved `ViewerState` interface with proper Three.js types (THREE.Scene, THREE.PerspectiveCamera, OrbitControls)
- `ProcessMeshBatchesOptions` interface for explicit mesh batch processing options

**Documentation & Code Quality**

- Enhanced JSDoc comments for all viewer-related functions
- Cleaner API surface with re-exports from core visualization module

### Changed

- Simplified web viewer API in the TypeScript helpers (now `@selvajs/compute`): wrapper functions replaced with direct calls to `initThree`, `updateScene`, and `parseMeshBatchObject`

### Fixed

- No double `.3dm` ending on file export with block export

## [0.2.0] - 2025-12-31

### Added

**New Components**

- `GH_Environment` component for compute environment detection
- `GH_EvaluateSchema` component with basic structure for schema evaluation
- `GH_ValueListDataGoo` class for handling ValueList data structures

**Core Library Documentation**

- Comprehensive README.md for Selva.Schema library with architecture overview
- Detailed documentation for schema validation and migration system

**Testing & Quality**

- Unit tests for SchemaMigrator with comprehensive validation scenarios
- Unit tests for SchemaValidator
- JsonSchemaTests with valid schema fixtures
- Test infrastructure improvements

### Changed

**Schema System Refactoring**

- Refactor schema versioning and migration logic for better maintainability
- Implement modular validation system for UISchema
- Enhance SchemaManager and SchemaCleanupService
- Improve schema persistence service
- Update generated UISchema models

**UIBuilder Service Architecture**

- Enhance UIBuilderService with new services and session management
- Refactor GH_UIBuilderComponent to utilize UIBuilderService for improved service management
- Improve dependency injection and service lifecycle management
- Add centralized logging mechanism

**Communication & WebSocket**

- Enhance WebSocket handling with better error recovery
- Improve CommunicationHandler and WebSocketServer reliability
- Streamline LocalWebServer implementation
- Improve DocumentEventManager for better event handling

**File Handling**

- Remove GH_Base64Parser component (functionality integrated elsewhere)
- Enhance GH_DataToFile and GH_BlockToFile components
- Improve RhinoDocumentConverter with better error handling
- Add FileDataGoo for type-safe file data handling

**Display System**

- Refactor ThreeMaterial and related services
- Improve MaterialCache for better performance
- Enhance MeshBatchProcessor with optimized batching
- Update GeoMeshProcessor with improved geometry handling
- Optimize CompressionHelper for web delivery

**Code Quality**

- Standardize code formatting across all C# files
- Simplify exception handling by removing unused exception variables
- Improve readability and maintainability throughout codebase
- Clean up formatting in Logger class and test files

**Configuration & Build**

- Streamline production build steps
- Update AppConfig with new settings
- Improve .gitignore patterns

### Fixed

- Icon loading issues resolved (removed IconPluginF4R resources)
- Exception handling simplified and made more consistent
- URL construction for embedded web server
- Schema serialization edge cases

### Removed

- GH_Base64Parser component (replaced by ValueListData handling)
- Outdated validation architecture document
- Unused icon resources (IconPluginF4R.svg, IconPluginF4R.png)

[Unreleased]: https://github.com/vektornode/selva/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/vektornode/selva/compare/v0.7.1...v0.9.0
[0.7.1]: https://github.com/vektornode/selva/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/vektornode/selva/compare/v0.3.0...v0.7.0
[0.3.0]: https://github.com/vektornode/selva/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/vektornode/selva/releases/tag/v0.2.0
