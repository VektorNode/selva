# Architecture hardening: fewer copies, no silent misses

**Shipped:** all four steps, in #423, with the follow-ups in #426 (undo for synced names) and #427 (audit events on org delete).
**Decided:** keep the package split, and remove copies or make a missed one fail a build or a test.

A feature touches a median of 14 files across four packages; a fix touches two (git history,
August to December 2026). The package split is not the cause: there are no package cycles, and the
layers hold. The cost is that one fact is written by hand in several places, and forgetting a copy
fails silently. So this plan removes copies, and turns a missed one into a compile error or a
failing test. It does not move packages around.

Each item lands on its own. The order matters in one way: the checks in step 2 come before the
refactoring in steps 3 and 4, which rely on them.

## 1. Defects the review found

- **Sync preview fails on a layout with two line breaks.** They share the empty param id, and the
  lookup was a `ToDictionary`. The comparison moves out of the Rhino file so a test can reach it.
- **The 2.24 schema migration is keyed on the current version.** The next bump would run it again
  on 2.24 files and drop `inputStructure`.
- **The Supabase handshake passes databases the stores can't read.** The floor must cover every
  column. Migrate first, then update, is already the documented order.
- **Hiding an input solves with its old value.** The reset ran in a layout effect, after the solve
  was sent. It belongs to the session, before anything leaves.
- **The pm2 template recommends cluster mode.** Running solves live in one process.

## 2. Make forgetting loud

- **Input and output types:** every switch on a type is exhaustive at compile time. None may throw
  at runtime: a newer schema can carry a kind this build doesn't know.
- **Bridge commands, page to plugin:** one shared fixture per command, read by the C# parser test
  and the TypeScript client test. The other direction already works this way. `send()` and the mock
  Grasshopper take their commands from one typed map.
- **Stored fields:** the conformance suites round-trip a record with every field set. A new field
  doesn't compile until the fixture has it, and fails until each provider maps it.
- **Boundaries:** a script checks the allowed package edges, no `three` in compute, and no rhino3dm
  value import in ui.
- **Releases:** a change in a package that `@selvajs/selva` bundles needs a selva changeset, or the
  fix never reaches an installation.
- **Lint** covers the providers and the CLI. Every setting in the manifest is in `.env.example`.

## 3. Remove the copies

- **API response types** live in `@selvajs/server`; the UI and MCP import them as types.
- **Param-type traits** (default widget, holds a value, resend when unchanged, initial value) are
  generated from `ui-schema.json` for both languages. Migration steps that change nothing go.
- **The solve session** passes through the app shell as one object. `AppLayout` is public API, so
  the old props stay, deprecated.
- **Viewer refresh and look policy** sit in `@selvajs/visualization`, used by the app and the MCP
  view.
- **Selva's client requests** share one helper for errors.

## 4. Split three files

- **`WebSocketTransport`** loses its Rhino ties, so its ordering, merging and cancel can be tested.
- **`runSolve`** splits into resolving the target, executing, and the HTTP adapter. Triggers and
  Flow need the first two without a request. Access is checked before a 404, as today.
- **`hooks.server.ts`** gives up route policy, startup and response headers. The auth gate stays one
  sequence: its order is the security property.

Also here: async results are dropped soon after they are read, and the pm2 memory limit exceeds
what the caches may hold together. By default they can reach about 1.28 GB against a 1 GB limit.

## Rejected

- **Merging or re-splitting packages.** No boundary was found in the wrong place. `notifications`
  could fold into `server`, but it is published and the gain is small.
- **One registry or descriptor per input type across both stacks.** Props, parsers and Grasshopper
  components differ for real reasons, and it would pull Svelte into packages that must not have it.
- **Generating route, OpenAPI and MCP tool from one definition.** The registry and its conformance
  test already pin the first two. Most MCP tools are workflows, not endpoints.
- **Dropping a storage backend.** The second costs about one file per field.
- **Redis, a job queue, autoscaling.** Nothing in the repo needs a second instance yet. See
  [scaling-roadmap](../features/scaling-roadmap.md).
- **Splitting files for their length.** `solve-scheduler.ts`, `messages.ts`, `WebSocketServer` and
  `SelvaAccountManager` are long and coherent.
