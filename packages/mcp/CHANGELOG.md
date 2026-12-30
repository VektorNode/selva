# @selvajs/mcp

## 0.3.1

### Patch Changes

- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.

## 0.3.1-beta.0

### Patch Changes

- Dependency updates, including SvelteKit 3.5, Svelte 5.61, Vite 8.4 and the MCP SDK 2.6.
- Updated dependencies
  - @selvajs/visualization@1.8.4-beta.0

## 0.3.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

### Patch Changes

- 48087f3: The `selva_solve` 3D view now shows its form and geometry in Claude even when the client's declared capabilities leave out MCP Apps. Before, the server dropped the view's data for such clients, and Claude still drew the view, which then showed only the result text.

## 0.3.0-beta.1

### Patch Changes

- 48087f3: The `selva_solve` 3D view now shows its form and geometry in Claude even when the client's declared capabilities leave out MCP Apps. Before, the server dropped the view's data for such clients, and Claude still drew the view, which then showed only the result text.

## 0.3.0-beta.0

### Minor Changes

- fc1edf9: Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.

## 0.2.0

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

- e3c4338: Serve MCP App views. A tool names the view its results show in with `ui: { resourceUri, visibility? }`
  (sent as `_meta.ui`), `appResource()` serves that view as `text/html;profile=mcp-app` with its CSP,
  and a tool's `meta` becomes the result's `_meta`: data for the view, kept out of the model's context.
  `visibility: ['app']` makes a tool only its view can call. A tool naming a view no `appResource`
  serves is refused at startup.

  `@selvajs/mcp/view` is the browser side: `connectView` connects a view to its host and follows
  its theme, and `mountSolveViewer` draws a Rhino.Compute response in 3D. `solveView()` serves a
  ready-made 3D view (`SOLVE_VIEW_URI`) that draws what a tool hands it under `SOLVE_VIEW_KEY`,
  inline or through an `['app']` tool it calls.

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

- 3bbc0fe: `api.call` sends a `FormData` body as multipart, and returns a binary body's bytes with `bytes: true`. `@selvajs/mcp/capture` renders a Rhino.Compute response to a PNG in a headless Chromium, with the optional peer `playwright-core`.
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

- 692d4dc: A tool without `output` no longer sends `structuredContent`. Clients showed that JSON in place of the text and dropped its hints; a tool that wants structured results declares `output`, which lists it as `outputSchema`.
- 692d4dc: `onToolCall` classifies an `ApiCallError` found through `cause`, so a tool that rewrites the error text with `throw new Error(text, { cause: err })` still reports `timeout` and the call's code. `ToolCallRecord` gains `status`, the failing call's HTTP status.
- 3bbc0fe: A solve view can carry a `form` of inputs to change and solve again (`SolveViewForm`, drawn by `renderViewForm`). `captureSolve` takes `look`, `background` and `hdr`. `evals/` runs a task set against an MCP endpoint with Claude as the agent; it is not published.

### Patch Changes

- 1781cb5: `selva_capture_preview` falls back to an installed Chrome, Edge or distro Chromium when Playwright's own Chromium is missing.

## 0.2.0-beta.6

### Minor Changes

- 1781cb5: `selva_capture_preview` takes free cameras (azimuth, elevation, zoom, target), several per call as separate pictures or one contact sheet, fits the camera to the geometry, and can hide layers or cut away the walls facing the camera. `selva_solve` reads computed lists back as each input's current options and pick, and charts as labels and numbers; `selva_describe_definition` says which lists are computed in the solve. A capture whose HDR can't be read renders with the generated environment instead of failing, and the Selva build fails when `baseHDR.hdr` is missing from `build/client`. The form model (`buildFormModel` and its helpers) moves to `@selvajs/schemas`; `@selvajs/ui` still exports it.

  `captureSolve` resolves `images` (a PNG, label and cut-away list per camera) and `layers` in place of the beta's `pngs`.

### Patch Changes

- 1781cb5: `selva_capture_preview` falls back to an installed Chrome, Edge or distro Chromium when Playwright's own Chromium is missing.

## 0.2.0-beta.5

### Minor Changes

- 6ef880e: A definition can save the view it opens in. Schema format 2.23.0 adds `viewerOptions.camera`: a direction the viewer looks along and zooms to fit, so the angle holds when the model changes size, plus an optional exact position and target.

  - The builder's viewer settings gain "Default view": "Use view from Preview" saves the view Preview last showed, "Keep exact position" stores its position too, and "Clear" drops it.
  - Selva's viewer, the plugin's preview and the MCP 3D view open the first solve in that view.
  - `selva_capture_preview` gains a `default` view, now its default: the saved view, or iso without one. `captureSolve` takes the saved view as `camera`.
  - `CameraController` gains `getCameraView` and `setCameraView`, and `CameraView` is exported from `@selvajs/visualization/render`. `ViewerConfig` takes `camera`.

## 0.2.0-beta.4

### Minor Changes

- 1bff6e0: Previews cost less compute and show more:

  - `selva_capture_preview` takes `views` (up to four) and returns a picture and preview id per view, all from one solve. It replaces `view`.
  - `selva_solve` returns a solve id, held for an hour. `selva_capture_preview` with `solve` draws that result without solving again.
  - `selva_capture_preview` takes a `look`, e.g. `night` to see a model's lamps, instead of always the definition's own.
  - `captureSolve` takes `views` and resolves `pngs`, a PNG per view; `view` and `png` still work for one.

## 0.2.0-beta.3

### Minor Changes

- 31874ec: The MCP solve view lights and reads like Selva's own viewer, and `selva_solve` reads the outputs it used to report as a type count:

  - The 3D view opens in the definition's look and background (`SolveViewData.look`, `background`). After each solve it fits the sun's shadows to the new geometry and lights glowing parts, so `night` shows a model's lamps. A look picker in the header switches look, and "Hide inputs" leaves only the model.
  - `mountSolveViewer` takes `{ look, background }`; `SolveViewer` gains `setLook` and `redraw`; `toLook` and `LOOKS` are exported from `@selvajs/mcp/view`.
  - A Dynamic Value List output is listed as the options it computed, under the label of the input they fill, and an Options Table as its valid combinations. The view's form offers those options instead of the author's defaults.
  - A Plotly chart output is listed as its title and each trace's labels and values.
  - `selva_capture_preview` no longer fails in a production build with `read_asset_missing` for the viewer's environment map.
  - `selva_describe_definition` says a dynamic list's options come from the solve, and gives its defaults.

## 0.2.0-beta.2

### Minor Changes

- 3bbc0fe: `api.call` sends a `FormData` body as multipart, and returns a binary body's bytes with `bytes: true`. `@selvajs/mcp/capture` renders a Rhino.Compute response to a PNG in a headless Chromium, with the optional peer `playwright-core`.
- 3bbc0fe: A solve view can carry a `form` of inputs to change and solve again (`SolveViewForm`, drawn by `renderViewForm`). `captureSolve` takes `look`, `background` and `hdr`. `evals/` runs a task set against an MCP endpoint with Claude as the agent; it is not published.

## 0.2.0-beta.1

### Minor Changes

- 692d4dc: A tool without `output` no longer sends `structuredContent`. Clients showed that JSON in place of the text and dropped its hints; a tool that wants structured results declares `output`, which lists it as `outputSchema`.
- 692d4dc: `onToolCall` classifies an `ApiCallError` found through `cause`, so a tool that rewrites the error text with `throw new Error(text, { cause: err })` still reports `timeout` and the call's code. `ToolCallRecord` gains `status`, the failing call's HTTP status.

## 0.2.0-beta.0

### Minor Changes

- e3c4338: Serve MCP App views. A tool names the view its results show in with `ui: { resourceUri, visibility? }`
  (sent as `_meta.ui`), `appResource()` serves that view as `text/html;profile=mcp-app` with its CSP,
  and a tool's `meta` becomes the result's `_meta`: data for the view, kept out of the model's context.
  `visibility: ['app']` makes a tool only its view can call. A tool naming a view no `appResource`
  serves is refused at startup.

  `@selvajs/mcp/view` is the browser side: `connectView` connects a view to its host and follows
  its theme, and `mountSolveViewer` draws a Rhino.Compute response in 3D. `solveView()` serves a
  ready-made 3D view (`SOLVE_VIEW_URI`) that draws what a tool hands it under `SOLVE_VIEW_KEY`,
  inline or through an `['app']` tool it calls.

### Patch Changes

- Updated dependencies [e3c4338]
  - @selvajs/visualization@1.8.0-beta.2

## 0.1.0

### Minor Changes

- edb568d: New package: serve a host's `/api/v1` as MCP tools over stdio or streamable HTTP.

  - Built on `@modelcontextprotocol/server` v2: protocol `2026-07-28`, and 2025-era clients statelessly.
  - `handle(request, { fetch })` answers as the request's own `Authorization: Bearer selva_…` key, never a configured one, and sends API calls with `credentials: 'omit'`. A missing or non-Selva bearer gets 401 with `WWW-Authenticate`.
  - `refuseEarly` runs the origin and key checks before a server is built. `allowedOrigins` widens the accepted `Origin`s.
  - `grantedActions` hides tools the key can't use and answers a call with an `insufficient_scope` challenge; `challenge` adds `resource_metadata` and `scope` for OAuth clients.
  - Tools take `output` schemas, return `images`, and get annotations, error mapping, 429 handling and `solveTimeoutMs` for `x-long-running` operations from the spec.
  - `onCall` and `onToolCall` report each API and tool call without argument values.

## 0.1.0-beta.8

### Patch Changes

- a565aae: chore(deps): bump the npm group across 1 directory with 20 updates

## 0.1.0-beta.7

### Minor Changes

- a723f1a: Telemetry seams a host wires once: error reports that group and scrub, request and upstream timing, and MCP tool-call records.

  - `@selvajs/platform`: `ErrorContext` takes `level` (`fatal`, `error`, `warning`) and `kind`, which groups reports of one fault whose message varies.
  - `@selvajs/server/errors`: `scrubEvent`, `scrubBreadcrumb`, `withoutQuery` and `sampleRate` keep cookies, auth headers, bodies, query strings and anything but a user's id out of Sentry-shaped events, server or browser, without importing Sentry. `SentryErrorReporter.create` installs them and takes `tracesSampleRate`. `SentryErrorReporter.fromClient` wraps an SDK the host initialized itself, such as a framework SDK that also traces requests. `capture` sends `level`, tags `kind`, and fingerprints by it.
  - `@selvajs/server/http`: `createRequestTiming` times a request's spans and every outbound fetch by upstream, stamps `Server-Timing`, and logs a `[timing]` record for a slow, sampled (`sampleRate`, default 0.1) or first request, with each upstream's call count, total, median and max. The first request also logs `[coldstart]` with the boot time `markBooted` recorded. Every record carries a per-process `instance` and the host's `labels`.
  - `@selvajs/supabase-provider`: `supabaseUpstream` names a Supabase call's service (`db`, `auth`, `storage`) and table or RPC for `createRequestTiming`.
  - `@selvajs/server/api`: an endpoint with `longRunning` (it runs Compute without the `solve` scope) is emitted with `x-long-running`.
  - `@selvajs/mcp`: an `x-long-running` operation gets `solveTimeoutMs`, not the default timeout. `ApiClientOptions.onCall` is told of each settled call (operation, status, error code, attempts, duration). `McpServerOptions.onToolCall` is told of each tool call: outcome (`ok`, `error`, `timeout`, `invalid_arguments`), the API calls it made, argument names with their sizes, never values, and the response size.
  - `@selvajs/selva`: requests are timed through `createRequestTiming`, MCP tool calls log an `[mcp]` record, and `SENTRY_TRACES_SAMPLE_RATE` sets Sentry's trace sampling. Sentry events are scrubbed before they leave.

## 0.1.0-beta.6

### Patch Changes

- a409b68: A new API scope action, `create_projects`: create private projects that nobody joins on upload, org-wide only. `write` includes it. `POST /projects` now asks for it, so a 403 there names `create_projects:org:<id>` instead of `write:`. The built-in Grasshopper OAuth client may request it; registered clients can't. A key holding it may be held by anyone who may create a project in the org, so an org admin with no projects can sign in the plugin.

  Creating a project checks the same visibility rules as `PATCH`: only org owners and admins create public projects. Project creation through API keys has a per-owner limit (20 an hour by default, `projectCreateLimiter` in deps). `GET /me` returns `capabilities.createProjects`. `DELETE /me/token` works for a key whose owner no longer qualifies to hold it.

  Upload to Selva in the plugin: the connection moves to its own dialog, Upload shows only for a key Selva accepted in this Rhino session, the first connection to an instance is confirmed in Rhino, a pasted key is refused as an address, and an upload can go into a new private project.

## 0.1.0-beta.5

### Minor Changes

- 69ff76a: - **Breaking:** OAuth consent offers and mints a key only in the session's acting org. `consentOrgs` returns at most that org and `mintConsentToken` refuses any other, since the token page can list and revoke keys only there.
  - `readForm` parses a request's form body once. The idempotency fingerprint and the upload handlers share it, so a definition upload is no longer buffered and parsed twice. On an idempotent route, read forms through it: `request.formData()` throws once the fingerprint has used the body.
  - The CSRF exemption reads the bearer as `resolveApiToken` does, so `Bearer selva_x extra` no longer skips the Origin check.
  - OAuth codes are opened with a fixed 16-byte GCM tag.
  - `@selvajs/mcp` exports `refuseEarly`, the origin and key checks `handle` runs first. Selva's `/mcp` runs it against the configured origins before building a server, so neither an anonymous request nor a page on a rebound name can trigger a build.
  - Step sizes count decimals at 15 significant digits: `16384.2` gets a step of 0.1, not 1e-12.

## 0.1.0-beta.4

### Patch Changes

- 65786d5: API tokens have a fourth action, `upload`: creating definitions, uploading versions, making a version live and previewing a file's schema, and nothing else. `upload` includes `read`, and `write` includes `upload`; `apiScopeActionCovers` says which action covers which. `canCreateDefinition` is the rule for adding a definition to a project. Definitions carry `sourceDocumentId`, the Grasshopper document GUID of the last upload that had one, and `DefinitionListOptions.sourceDocumentId` filters by it in the store query.

  **Breaking:** `narrowApiTokenContext` takes the token's `expiresAt`, and `ctx.apiScope` carries it.

## 0.1.0-beta.3

### Minor Changes

- 873470a: - Built on `@modelcontextprotocol/server` v2: `handle` serves protocol `2026-07-28` and, statelessly, 2025-era clients. `tools/list` carries a five-minute private cache hint.
  - `handle` answers 403 to a request whose `Origin` is neither the host's nor in the new `allowedOrigins` option.
  - An unknown tool, resource or prompt is a JSON-RPC `-32602` error, not a tool result.
  - New `grantedActions(api)` option: `tools/list` leaves out tools the request's key can't use, and calling one returns 403 with an `insufficient_scope` challenge naming every scope the tool needs. A 401 from the hook becomes a 401 with `error="invalid_token"`.
  - New `challenge` option adds `resource_metadata` and `scope` to the 401 and 403 challenges, for OAuth clients.
  - Tools and `fromOperation` take `output` (Zod or JSON Schema), listed as `outputSchema`.

## 0.1.0-beta.2

### Minor Changes

- ef94b55: - `handle` answers 401 to a bearer that isn't a Selva API key (`selva_…`), and API calls send `credentials: 'omit'`. A host whose `fetch` forwards the incoming request's cookies can no longer run tools as the browser session.
  - `handle(request, { fetch })` takes a per-request `fetch`, so a host can build the server once and still use a request-bound fetch.
  - `idempotentHint` is set only when every call is a GET, PUT or DELETE. Accepting an `Idempotency-Key` makes a retry safe, not a repeat tool call.

## 0.1.0-beta.1

### Minor Changes

- 80a7ed1: **Breaking:** `handle(request)` answers as the request's own `Authorization: Bearer` key and never the configured `apiKey`, which only `listen` and `verify` use; a request without a key gets 401 with `WWW-Authenticate: Bearer`. Before, every HTTP caller ran as the server's key. `apiKey` is now optional: a host serving only HTTP drops it, and can stop parsing the bearer itself.
- 80a7ed1: A tool can return pictures: `ToolOutput.images` (`{ data, mimeType }`, base64) go out as MCP image content after the text, for a model that can see. Clients render PNG, JPEG, GIF and WebP, not SVG.

## 0.1.0-beta.0

### Minor Changes

- 075919c: New `@selvajs/mcp`: serve a host's `/api/v1` as MCP tools over stdio or streamable HTTP, with key auth, error mapping, 429 handling and annotations from the spec.

  `@selvajs/server/api` exports `buildOpenApiDocument(endpoints, options)` and the `Endpoint` type, so every host publishes the same spec shape. `Endpoint.scope` is required and emitted as `x-scope`.

  Selva serves `GET /api/v1/openapi.json` and an MCP endpoint at `/mcp`: send an API key as `Authorization: Bearer <key>`. Tools: `selva_list_projects`, `selva_list_definitions`, `selva_describe_definition`, `selva_solve`.
