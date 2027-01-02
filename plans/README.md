# Plans — what's open, what's done

Plan files are named by descriptive slug. **Status lives on the issue tracker, not here** — this
index just maps each plan to the issue that tracks it. See [CONVENTIONS.md](./CONVENTIONS.md).

Everything below was verified against the source tree on 2026-08-16, not taken from the plans' own
headers, several of which were badly wrong in both directions.

**These are design documents, not a backlog, and not user documentation.** They record why something
is built the way it is — the tradeoffs weighed and the alternatives rejected. For how to _use_ or
self-host Selva, see [`docs/`](../docs/README.md); `plans/` is excluded from the published website.
A plan may describe the tree as it was when written, so when a path here stops resolving, the plan
has drifted — that is not a sign the code is wrong.

- [`features/`](./features/) — new product surface.
- [`fixes/`](./fixes/) — defects, performance residue, and open audit items.
- [`archive/`](./archive/) — closed plans, kept for the reasoning.

## What to pick up

**Go to the [issue tracker](https://github.com/VektorNode/selva/issues), not this file.** Issues own
status, assignment and priority; plans own the reasoning. See [CONVENTIONS.md](./CONVENTIONS.md)
for why, and read it before adding a plan.

Issues carry Priority and Effort fields; sorted by Priority then Effort, the top rows are the work
worth starting. Issues labelled `good first issue` are the small, self-contained ones.

Each plan below links to its tracking issue at the top of the file.

| Plan                                                                         | Tracked in                                                                      |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [api-v1-residuals](./fixes/api-v1-residuals.md)                              | [#201](https://github.com/VektorNode/selva/issues/201)                          |
| [data-access-efficiency-audit](./fixes/data-access-efficiency-audit.md)      | [#203](https://github.com/VektorNode/selva/issues/203) (cheap wins only)        |
| [dynamic-value-list-loop](./fixes/dynamic-value-list-loop.md)                | [#208](https://github.com/VektorNode/selva/issues/208) (5 phases)               |
| [token-plan](./features/token-plan.md)                                       | [#97](https://github.com/VektorNode/selva/issues/97) (epic)                     |
| [admin-updates-yak-management](./features/admin-updates-yak-management.md)   | [#217](https://github.com/VektorNode/selva/issues/217) — Track A only           |
| [plugin-compat-gate](./features/plugin-compat-gate.md)                       | [#218](https://github.com/VektorNode/selva/issues/218)                          |
| [presolve-bundle](./features/presolve-bundle.md)                             | **unfiled** — parked on a storage decision                                      |
| [mcp-next](./features/mcp-next.md)                                           | **unfiled**: transport, tool surface, SDK v2, OAuth, evals, apps                |
| [cloud-binary-transport](./features/cloud-binary-transport.md)               | **unfiled** — deliberately deferred                                             |
| [incremental-display](./features/incremental-display.md)                     | **unfiled** — §1 and input-order streams built; §2–4 design only                |
| [slva-identity](./features/slva-identity.md)                                 | **unfiled** — in flight on `feat/mesh-compression`                              |
| [live-solve-channel](./features/live-solve-channel.md)                       | **unfiled** — design only; builds on solve-diagnostics                          |
| [solve-events-structure](./features/solve-events-structure.md)               | **unfiled** — review defects + event-kind catalog; builds on live-solve-channel |
| [viewer-hotspots](./features/viewer-hotspots.md)                             | **unfiled** — design only; wire-walk verified live in Rhino                     |
| [curve-inputs](./features/curve-inputs.md)                                   | **unfiled** — built; run live against local Rhino.Compute 9.1                   |
| [definition-inventory](./features/definition-inventory.md)                   | **unfiled** — components, plugins, obsolete warnings per version                |
| [publish-from-plugin](./features/publish-from-plugin.md)                     | **unfiled** — built; the bridge lockdown landed first, in its own commit        |
| [host-aware-elements](./features/host-aware-elements.md)                     | **unfiled** — steps 0–3 built; bake and `.3dm` upload not started               |
| [compute-sessions](./features/compute-sessions.md)                           | **unfiled** — design only; spans the compute fork and Selva                     |
| [async-solves](./features/async-solves.md)                                   | **unfiled** — design only; solves outlive the request                           |
| [preview-solves](./features/preview-solves.md)                               | **unfiled** — design only; replaces parafa's own preview mode                   |
| [dynamic-value-list-resolution](./features/dynamic-value-list-resolution.md) | **unfiled** — design only; revises two decisions in dynamic-value-list-loop     |
| [triggers](./features/triggers.md)                                           | **unfiled** — design only                                                       |
| [selva-app](./features/selva-app.md)                                         | **unfiled** — built for Windows on `felix/selva-app`; macOS not started         |
| [selva-flow](./features/selva-flow.md)                                       | **unfiled** — design only; typed outputs, then chained definitions              |
| [webhooks](./features/webhooks.md)                                           | **unfiled** — design only                                                       |
| [service-accounts](./features/service-accounts.md)                           | **unfiled** — design only                                                       |
| [notifications](./features/notifications.md)                                 | **unfiled** — package extracted; `notify()` and Selva-side magic links open     |
| [local-bridge-perf-audit](./fixes/local-bridge-perf-audit.md)                | **unfiled**                                                                     |
| [scaling-roadmap](./features/scaling-roadmap.md)                             | **unfiled** — design only; nothing built                                        |
| [architecture-hardening](./features/architecture-hardening.md)               | **unfiled** — fewer hand-made copies, no silent misses                          |
| [drawing-backlog](./fixes/drawing-backlog.md)                                | **unfiled** — three small items                                                 |
| [deployment-config](./features/deployment-config.md)                         | **unfiled** — design only                                                       |
| [canvas-add-to-ui](./features/canvas-add-to-ui.md)                           | **unfiled** — design only; hook and tab tested on Rhino 8 and 9 Mac             |

The unfiled plans have no issue on purpose. presolve-bundle and cloud-binary-transport are
blocked, and an issue for work nobody can start is noise; they stay as design documents until
something unblocks them. slva-identity is the opposite case — it is being
worked through directly, so the handoff lives in the plan rather than in a tracker.

## Closed since the last index

- **[plugin-upload-next](./archive/plugin-upload-next.md)** (+ [validation](./archive/plugin-upload-next-validation.md)): built.
- **[compute-cleanup-audit](./archive/compute-cleanup-audit.md)**: implemented and released as `@selvajs/compute` 5.0.0.
- **[directory-offboarding](./archive/directory-offboarding.md)** (+ [validation](./archive/directory-offboarding-validation.md)): built; SCIM and object-ID matching remain design only.

- **[rhino-panel](./archive/rhino-panel.md)**, **[rhino-player](./archive/rhino-player.md)**: built and
  merged (`Plugin/Selva.Panel`).
- **[host-prerequisites-and-pm2-audit](./archive/host-prerequisites-and-pm2-audit.md)**: items 1–5
  landed. Still owed by hand: one staging test of admin self-update under pm2 7.

- **[live-solve-channel](./archive/live-solve-channel.md)**, **[solve-events-structure](./archive/solve-events-structure.md)**,
  **[solve-diagnostics](./archive/solve-diagnostics.md)**: built and verified live on the local bridge
  and Rhino.Compute.
- **[publish-from-plugin](./archive/publish-from-plugin.md)**: built, bridge lockdown included.
- **[mcp-package](./archive/mcp-package.md)**: `@selvajs/mcp` and `/mcp` shipped; the follow-up work
  is in [mcp-next](./features/mcp-next.md).

Three plans were marked "not started" here while being substantially or entirely finished, and two
more were listed at paths that no longer exist. All are now accounted for:

- **[api-redesign-plan](./archive/api-redesign-plan.md)** — Phases A–E all shipped. `/api/v1/*` is
  the single versioned surface for browser and tokens, with an OpenAPI spec and a conformance test.
  Four residuals extracted to [api-v1-residuals](./fixes/api-v1-residuals.md).
- **[solve-result-host-seam](./archive/solve-result-host-seam.md)** — shipped and released. The
  host reads the result via a `getLastResult` getter on `onReady`; the `onSolveResult` callback
  alternative was rejected.
- **[compute-package-cleanup](./archive/compute-package-cleanup.md)** — all 8 steps done
  (2026-07-31), but **two pre-publish checks it deliberately left open still appear unclosed**:
  grep the two known downstream consumers for the five removed symbols (`processInputs` and `getValues` are the
  weakest-evidence cuts, and neither repo is in this monorepo's CI), and diff the published
  `3.1.1` tarball rather than a local build. Both are cross-repo and unverifiable from here — close
  them explicitly or they will read as done forever. Minor residue: `examples/simple-example.ts`
  still imports `../src/grasshopper` rather than the package name, and the changeset the plan
  points at was consumed by a release — the removed-symbol record is now in
  `packages/compute/CHANGELOG.md`.
- **solve-fn-raw-response** and **solve-engine-facade** — both **deleted from `features/`, not
  archived**, in commit `b9c9d6a6`, while still listed in this index. The first shipped in
  `@selvajs/solve@0.2.0-beta.4` (`64c954ef`); the second was an unstarted proposal, so its deletion
  discarded a design rather than a record. Recoverable from git history if either is wanted back.
  Separately, the `plans/refactors/` directory is gone — it only ever held compute-package-cleanup.

Earlier closures, kept for the _why_ — these hold reasoning that is still load-bearing:

- [visualization-package](./archive/visualization-package.md) and
  [visualization-standalone](./archive/visualization-standalone.md) — the **GPU-ownership rules**:
  `CACHED_GEOMETRY_USERDATA_FLAG`, who disposes what, why `clearScene` skips cache-tagged geometry.
  Two separate leaks have been found on that seam.
- [solve-package](./archive/solve-package.md) — the **client/server boundary rationale**: why there
  is no root barrel, and why the `@selvajs/server/compute` re-export shim was built and then
  deliberately removed (it left 14 of 24 exports borrowed, erasing the boundary the extraction
  existed to draw).
- [caching-simplification](./archive/caching-simplification.md) — ten cache names collapsed to
  three, the redundant L2 tier deleted (~840 lines). Records **what was deliberately kept** and why
  merging the two definition caches was rejected. Read before reviving any of them.
- [caching-audit-2026-07](./archive/caching-audit-2026-07.md) — found a live GPU leak (F1) by
  reading the caches **as a system**, which is the one class of bug a per-cache review cannot catch.
  **Its F2 is still marked open in its own header**, cross-referenced as solve-package Phase 5 —
  which was then superseded by caching-simplification, which collapsed the tiers instead of
  unifying their hash derivations. Nobody closed F2 against that; it is probably moot, but it is
  the one loose thread in an otherwise closed plan.
- [display-pipeline-open](./archive/display-pipeline-open.md) (+ its
  [full audit](./archive/display-pipeline-performance-audit.md)) and
  [edge-overlay-performance](./archive/edge-overlay-performance.md) — the **why behind the edge
  pipeline**: the per-_mesh_ triangle cap, the worker + content-cache design, why `clearEdges` is
  distinct from `removeEdges`. Edge Phase 4 (Rhino-authored edges) was never residue — it's an
  unstarted optional fidelity track and gets its own plan if pursued.
- [compute-monorepo-import](./archive/compute-monorepo-import.md).

**Retired without being completed**, filed separately because it is not a success story:

- [verify-slider-drag-solve-path](./archive/verify-slider-drag-solve-path.md) — a measurement plan
  that **was never run**. Its two live-stack claims folded into **C4** in
  [data-access-efficiency-audit](./fixes/data-access-efficiency-audit.md) as explicitly unverified.
  **Worth reading for one thing:** its headline number ("the 150ms debounce permits ~6.6
  solves/sec") was itself a static-reading error — it ignored the trailing-edge debounce and the
  single-in-flight throttle — and it survived two weeks inside the very document written to warn
  against static-reading errors. Treat code-reading claims about the solve path with corresponding
  suspicion.

## Why the statuses were wrong

Worth knowing, because it will happen again. Every error ran in the same direction as the reader's
attention: **plans that got worked on stopped being updated**, while plans nobody touched kept
accurate headers. The security audit and the value-list plan described themselves perfectly; the
two plans that shipped still said "not started".

A second failure mode is subtler and hit three plans: **adjacent work moved the ground without
closing the item.** api-redesign renamed the routes that data-access-efficiency cites, so its
findings read as fixed when only the paths changed. plugin-compat-gate's headline example
(curves vanishing silently) got fixed incidentally, undercutting the argument while leaving the
problem real at three other sites. C3's "cheapest win" was not fixed — it relocated.

So: **verify against the tree before trusting a status line here, including this one.** Re-verify
whenever a plan's citations start failing to resolve; that is the earliest signal that a plan has
drifted from the code rather than the code from the plan.
