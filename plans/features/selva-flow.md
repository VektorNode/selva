# Selva Flow: chaining definitions on a canvas

**Unfiled.** An experiment inside the Selva app, behind a flag. Outside it, only one new
method on `SolveEngine`.

A flow is a graph of uploaded definitions. Each node is one definition, each wire feeds one node's
output into another node's input, and Selva solves the graph in order. A façade definition hands its
panels to a nesting definition, which hands its sheets to a cost definition, and each stays a separate
file with its own author and versions.

[triggers](./triggers.md#output-side-deferred) rules out chaining until outputs are typed. This plan
types them, so it unblocks that too.

## What exists and what is missing

Compute already does most of the transport. Every Context Bake returns its whole data tree: branch
paths kept, a CLR type on each item, geometry as Rhino archive JSON. The input side reads the same
shape, so an output tree goes into the next request with only its param name changed. A chain of four
definitions, with lists of curves and trees of solids between them, ran this way unmodified.

What is missing is the contract, and Compute doesn't stand in for it. **It checks almost nothing:**

| Gap                                                                                                                                                                                                  | Consequence for a chain                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **An input left out of a request keeps the value of the last solve,** whoever sent it. Selva names every input in its schema. An input the schema or a remote caller doesn't list is still left out. | Only a remote URL solve, or another program solving the same file on that Compute, can set such an input. Compute's `/io` lists every input, so Selva can fill the gaps without a fork change. |
| Rhino's own Get params ignore At Most and Tree Access on Compute. An item input sent three numbers takes all three.                                                                                  | The definition quietly runs three times over. Only Selva can refuse it.                                                                                                                        |
| Get Geometry turns an **arc into a full circle** and a **rectangle into a circle** of the same perimeter, without a message. A box or plane arrives as nothing. A point answers 500.                 | The worst kind of failure: valid geometry, wrong shape.                                                                                                                                        |
| Get Line and Get Plane accept any geometry. A mesh becomes a line of zero length, a brep a plane of zeros, without a message.                                                                        | A wrong wire looks like a working one.                                                                                                                                                         |
| `SchemaOutput.type` is a display type (`text`, `number`, `file`, `chart`, `dynamicValueList`). A Context Bake carrying a curve or a mesh is left out of the schema.                                  | The outputs most worth chaining are invisible.                                                                                                                                                 |
| `inputStructure` and `atMost` are right only on schemas from 2.24.0 on. Older ones don't say.                                                                                                        | Until its author saves and uploads again, a list input on an older definition can't be told from an item.                                                                                      |
| Units are millimetres unless the author set them. The tolerance stays 0.001 in any unit, and Compute answers `Millimeters` either way.                                                               | A definition drawn in metres, with nothing set, feeds one drawn in millimetres 1000 times too small, silently.                                                                                 |
| The fork leaves null items out of its answer, and drops empty branches on the way in.                                                                                                                | `1, null, 3` arrives as `1, 3`, so two parallel lists no longer line up.                                                                                                                       |
| `TreeBuilder.fromValues` drops nulls and empty branches and clamps numbers to the slider's range.                                                                                                    | Fine for a form. On a wire it changes data without saying so.                                                                                                                                  |
| The fork ignores Get Data (any type).                                                                                                                                                                | Whatever is wired into it disappears.                                                                                                                                                          |
| A file output is `{ FileName, FileType, Data, … }`. A file input wants `{ file, type, fileEnding }`, with the dot in `.3dm`.                                                                         | File to file needs a conversion. With it, a 3DM from one definition loads in the next.                                                                                                         |

### What today's definitions offer

The 13 example definitions have 79 outputs. None is a typed number and none is raw geometry: geometry
goes into a Display, which is for people. 39 are text, and 26 of those hold a plain number such as
`"42.5"`. So a definition can be chained today in two ways: by reading numbers out of text, or by its
author adding a plain Context Bake with the geometry.

## The port contract

A port is one input or output of a definition, described the same way on both sides:

```ts
interface PortContract {
	kind: PortKind; // number, integer, boolean, text, color, point, line, plane, curve,
	//                 brep, mesh, subd, geometry, file, any
	structure: 'item' | 'list' | 'tree';
	source: 'declared' | 'observed';
	required?: boolean; // inputs
	accepts?: { geometryTypes?; formats?; options?; minimum?; maximum?; atMost? }; // inputs
}
```

It lives in `#lib/flow`, where triggers and MCP can read it too. The part Set Output declares moves into
the UI schema when that component exists.

### Ports are not form fields

A flow needs every input and output of a definition, whether or not a person sees it.

- **Inputs** are all in the schema already: the plugin adds every Get param on validation, placed on the
  form or not.
- **Outputs** are not. The schema lists only what the form can show, so a Context Bake with raw geometry
  is missing. Compute returns it anyway, so its port is read from the response and kept apart from
  `schema.outputs`. Nothing new appears in the form or the viewer.

The canvas lists every port on the node, and marks the ones that aren't on the form.

### Where an output's contract comes from

1. **Observed.** Selva solves the definition on its saved values and reads types and shape off the
   response. This needs no plugin update, so every definition already uploaded can be tried.
2. **Declared.** A new component, **Set Output**, sits in front of the Context Bake like Set Dynamic
   Value List does. The author picks a type and a structure from its menu. On every solve it casts
   each item to the type and checks the shape, and blocks the solve when either fails. It refuses
   nulls, since the fork would drop them.

**Observed contracts hold up better than expected.** Over 87 outputs (the examples plus five lab
definitions), each solved with its numbers at their minimum and at three or more random settings, two
changed: a tree of solids became one item when its count went to 1, and one output went empty. No
output changed type. One of the 120 solves failed. Two rules cover the rest:

- An observed `integer` is treated as `number`. Mass Addition returned an integer on the saved values,
  because the total happened to be whole, and a decimal once it was fed.
- An observed `item` may turn out to be a list. The check at run time catches it.

So an observed port may be published, with a warning. When its shape surprises, the run stops with a
message. The one thing Selva can't see is a dropped null. Set Output catches both, and can come later.

Reading the type off the param upstream of the bake would be a third source. It is wrong whenever
that param is generic and it can't know the structure, so we don't use it.

### Inputs

`paramType`, `geometryTypes`, `inputStructure` and `atMost` say what an input takes. Two rules:

- **An input without `inputStructure` is unknown,** not an item. That is every schema before 2.24.0.
- **Model units are a choice the author makes** in the builder, saved in the schema and sent with every
  solve. Unset means millimetres, as today. They are never read off the open Rhino document: saving from
  the wrong template would change every result. They are part of the node's key, because a warm document
  given new units and the same inputs doesn't solve again.

## Can these two ports connect?

One pure function, `checkConnection(from, to)`, answers `ok`, `adapt`, `unknown` or `no`, with a
reason a person can read. The canvas calls it while a wire is dragged, and the server calls it on save.

**Structure**

| From ↓ To → | item                                     | list      | tree |
| ----------- | ---------------------------------------- | --------- | ---- |
| item        | ok                                       | ok        | ok   |
| list        | adapt: `first` or `each`                 | ok        | ok   |
| tree        | adapt: `flatten`, then `first` or `each` | `flatten` | ok   |

`each` solves the node once per item and joins the results, one branch per item. Every item has its own
key, so changing one of twenty panels solves one panel. The executor caps the number of items.

There is a tempting shortcut: Compute accepts a list where one item is expected, and Grasshopper then
loops by itself, in one solve. Against separate solves it gave the right answer for 36 of 45 outputs.
Eight came back with results missing, and one had the right count and the wrong content. That last kind
can't be detected, so Flow doesn't use it.

**Type**

- Same kind: ok. `integer` to `number`: ok.
- `number` to `integer`: adapt with `round`, always. Compute answers 400 even to `0.0`.
- `text` to `number`: adapt with `parse`. It takes a plain number and refuses `62,904` or `12.5 m`.
- `line`, `curve`, `brep`, `mesh`, `subd`, `point`, `box` into `geometry`: ok when the input's type
  filter allows it.
- Into `line` or `plane`: only the same kind.
- `text` into a value list: ok, and the value must be one of the options when it runs.
- `file` to `file`: ok when the extension is accepted. The shape conversion is always applied.
- `chart`, `dynamicValueList` and display meshes: not connectable. They are for people.
- Get Data: not connectable until the fork reads it.
- Geometry between definitions with different units: no. With units missing: a warning.

**Arcs, rectangles, boxes and points are converted before they are sent.** Compute returns them as bare
numbers and misreads them on the way back in. Turning each into real geometry with rhino3dm on the
Selva server fixed all four. The bug is in McNeel's own code, so the lasting fix is theirs; Flow doesn't
wait for it.

An adapter is a name stored on the wire, from a closed list: `first`, `each`, `flatten`, `graft`,
`round`, `parse`. No expressions. Anything cleverer is a Grasshopper definition, which is already a node.

**Losing data is never automatic.** A list into an item input could quietly take the first item. The
author picks `first` or `each` instead, and the wire shows it.

### The same check runs again on real data

Before a node solves, its incoming trees are checked against the contract. This is the only guard there
is, because Compute accepts nearly anything. A mismatch stops that node and names the wire: "Panels sent
3 branches, Outline takes one curve". An out-of-range number stops it too. Clamping is right for a
slider and wrong here, because the result looks plausible.

## Recalculation

**A node's key is a hash of its version id, its own values, and a digest of each wired input.** Same
key, same result. That gives all of the behaviour we want:

- **Change a node down the line** and everything upstream keeps its key, so it comes from cache. Only
  that node and what it feeds solve again.
- **Change a node at the top** and the change stops where it stops mattering. If a node solves again
  and its output is identical, the nodes after it keep their keys.
- **Undo** is instant while the earlier result is still cached.

**The digest is what makes this cheap.** Each output is hashed once, when it arrives. Selva's solve cache
hashes the whole input tree on every lookup instead: with a 26 MB wire that is 40 ms per node each time,
only to learn that nothing changed, and the server does nothing else meanwhile. With digests, ten such
checks take under a millisecond.

So two things sit between the executor and the existing cache:

- **The solve cache accepts a ready-made key.** The bodies stay in that one cache, under its one memory
  budget.
- **A small index remembers each key's output digests,** a few hundred bytes per node. When a large
  result has been evicted, its digests are still known, and the node solves again only if something
  after it needs the data.

Losing either costs a slower run, never a wrong one.

Stopping early relies on equal geometry serializing to equal bytes. It does: 28 outputs, from numbers to
breps, meshes and SubDs, came back byte-identical on a repeat and after an edit and back. A mesh and
a tree of pipes were also compared across two Compute processes, and matched.

A prototype executor with these keys, on four chained definitions (lines feed solids and lengths, both
feed a cost):

| Edit                                          | Nodes solved |
| --------------------------------------------- | ------------ |
| First run                                     | 4            |
| Nothing                                       | 0            |
| Price, in the last node                       | 1            |
| Radius, in a middle node                      | 2            |
| Width 3000 to 3020, which rounds back to 3000 | 1            |
| Width to 4000                                 | 4            |
| Undo                                          | 0            |

With `each` on the wire into solids it made 12 solves in 58 ms, and the same solids as one solve with
the whole list.

**Other rules**

- **Every input is sent on every solve,** an empty one as an empty tree. Otherwise Compute fills it with
  the value of whoever solved before, and the wrong result is cached under a correct key.
- **Branches that don't depend on each other run in parallel,** as many as Compute has children, which
  Selva already knows. The rest wait in the executor and not in the solve queue, where
  `COMPUTE_QUEUE_WAIT_MS` could reject half a flow. A child solves one request at a time: on one child,
  two solves at once took almost twice as long as one; on two children, about 12% longer.
- **The latest change wins.** The new run starts before the old one is aborted. Single-flight then
  carries over any node solve both runs need, because it aborts only when its last caller leaves.
  This holds only for solves without a live-event callback, which are never shared. Compute finishes an
  abandoned solve unless `RHINO_COMPUTE_ABORT_ON_HANGUP` is on, so Flow should ask for that setting.
- **A node can be held.** It keeps its last result and shows as stale until someone presses Run. A
  definition saved with `instanceSolve: false` starts held. Holding is an editing aid: a published
  flow always runs everything.
- **A blocked, aborted or failed node stops what it feeds.** Other branches carry on.
- **A node whose file output is wired always solves in `full`.** A preview solve skips files.
- **Each node gets its own session id,** from user, flow and node. It helps only when nodes land on
  different children: a child keeps one warm document per definition, whatever the session. Two nodes
  with the same definition on one child each undo the other's warm state.
- **Only nodes that reach Compute count against the rate limit.** The default is 120 solves per 100 s,
  and a six-node flow would spend that in seconds if cache hits counted.

## Architecture

```
canvas (Svelte Flow)              #lib/flow          document, contracts, checkConnection, adapters
   │  values, known node keys          ▲
   ▼                                   │
POST /api/v1/flows/{id}/solve ──► #lib/server/flow   graph order, keys, digests, executor
   ▲                                   │ solveNode()
   │  one frame per finished node      ▼
   └──────────────────────────── SolveEngine.solveTrees() ──► Rhino.Compute
```

- **It lives in the app, not in a new package.** Everything that would use it (canvas, API, MCP,
  triggers) is in `@selvajs/selva`, and a published package is a promise we may not want to keep.
  `#lib/flow` stays free of Svelte, HTTP and providers, so it can move out later.
- **The executor takes a `solveNode` function,** so it is tested with a fake one. The prototype already
  works this way.
- **`SolveEngine.solveTrees()`** is new. `solve()` builds trees from form values and returns an encoded
  HTTP body; the executor has trees and needs the raw response. It takes the ready-made key. Both
  methods share the single-flight and pipeline code.
- **Resolving a definition moves out of `runSolve`.** Record, version, access and server lookup become
  one function that a single solve and a flow node both call. Two copies would drift on access.
- **The response streams a frame per node** as it finishes, each holding the existing binary solve body.
  The browser sends the keys it already has and gets "unchanged" for those. A steady stream also keeps
  proxies from timing out.
- **Raw geometry stays on the server.** The viewer draws Displays only, so a frame leaves the raw outputs
  out and says what they were: "12 curves". For 3,000 pipes that saves 2.4 MB per change, for a
  250,000-face mesh 5.9 MB, both already compressed.
- **API callers use the async solves Selva has.** A flow run is one more kind of work for
  `startAsyncSolve`, with the same 202 answer and result URL.

**The server runs the graph, not the browser.** Geometry would otherwise go down and back up on every
wire, and an API caller, a trigger or MCP could not run a flow at all.

**What this asks of authors:** an output that should be seen and also wired needs both a Display and a
Context Bake with the raw geometry. The canvas says so on a node that has only a Display.

### What a geometry wire costs

Measured on one PC with Rhino 9.1, so network time comes on top:

| Wire                  | Size    | Solve A | Get it out of A | Read it into B |
| --------------------- | ------- | ------- | --------------- | -------------- |
| Mesh, 40,000 faces    | 1.4 MB  | 16 ms   | 110 ms          | 45 ms          |
| Mesh, 250,000 faces   | 11.7 MB | 95 ms   | 1.0 s           | 0.2 s          |
| Mesh, 1 million faces | 47.7 MB | 0.4 s   | 6.6 s           | 0.6 s          |
| 1,000 capped pipes    | 8.7 MB  | 212 ms  | 40 ms           | 103 ms         |
| 3,000 capped pipes    | 26 MB   | 650 ms  | 210 ms          | 452 ms         |

Moving a mesh takes longer than making it, but stays around a second up to 250,000 faces. That is good
enough to build on, so geometry travels over the wire. Two limits follow:

- **Compute refuses requests over a set size,** 50 MB by default, which is about one million faces. The
  executor checks the size first and names the wire, instead of showing Compute's error.
- **Solids are cheaper than meshes** per megabyte, by a factor of more than 10 on the way out. The canvas
  can say so on a slow wire.

### The document

```ts
interface FlowDocument {
	formatVersion: 1;
	nodes: { id; definitionGuid; version: 'live' | VersionId; values; hold?; ports }[];
	edges: { id; from: { node; output }; to: { node; input }; adapt?: Adapter[] }[];
	view: Record<NodeId, { x; y }>; // apart, so moving a node changes nothing that solves
}
```

- Ports are matched by Grasshopper GUID, which survives a rename. The nickname Compute needs is read
  from the pinned version's schema when the flow runs.
- `ports` is the contract each node had when it was wired, kept to compare against a newer version.
- One wire per input and no cycles. Both are checked on save.

### Storage

A flow lives in a project, in its own store: an optional `flows?: IFlowStore` on `IDataProvider`, as
`apiTokens` and `groups` are. The local provider gets it first, as it did with groups, so the experiment
needs no database migration. The whole feature sits behind `SELVA_FLAG_FLOW`.

The alternative is to make a flow a kind of definition, which would bring versions, share links and
the library for free. It also means every place that assumes a version is a `.gh` file has to learn
otherwise, including a database constraint, for something we may drop. So the experiment stays
separate, with one rule that keeps the door open: **a flow compiles to a normal `UISchema`** of its
unwired inputs and chosen outputs. If Flow stays, it can become a definition kind then.

Compiled ids are derived from node and param together, since one definition can appear twice. Rules
and targets that refer to a param id are rewritten with them.

### Versions

- **A draft follows each definition's live version. Publishing pins exact ones.** A published flow
  never changes because somebody published a definition.
- When a used definition gets a new live version, `diffSchemas` and the stored `ports` decide between
  "update available" and "this update breaks these wires".
- A version a published flow pins can't be deleted, as with live and draft today.
- Solving an explicit version is editor-only. The pin was authorized at publish, so the executor
  passes it as trusted configuration, as [triggers](./triggers.md) does.

### Access and privacy

- An author can add any definition they can solve in the same organization.
- **A flow grants nothing.** Each node is checked against the person running it. If one fails, the run
  is refused before anything solves, without naming the definition. Publishing warns when the flow's
  project is open to more people than one of its nodes.
- No share links at first. A share token covers exactly one definition.
- The record holds `createdBy` and `updatedBy`, and node values may hold personal data. Both go into
  the [data-privacy](../../docs/self-hosting/concepts/data-privacy.md) inventory and the erasure path.
  Logs carry flow, node and definition ids, never values or trees.

## The canvas

- [`@xyflow/svelte`](https://svelteflow.dev) 2.1 (MIT, Svelte 5). Loaded only on the flow route.
- **Wires look like Grasshopper's:** a single line for an item, a double line for a list, a dashed
  double line for a tree. The port's colour is its type.
- A node shows its name, version, ports, state and solve time. States: fresh, stale, running, held,
  blocked, failed, waiting.
- Selecting a node opens its normal form. A wired input is read-only and says where its value comes
  from.
- The viewer shows the selected node or the whole flow.
- Dragging from a port dims every port it can't reach, and the tooltip gives the reason.

## Build order

Each step is worth having if the next one never happens.

1. **Release the fixes that don't need Flow:** every input sent, `inputStructure` and `atMost` for every
   input, and the units setting. The Selva app goes before the plugin on Compute, because an older app
   rejects a 2.24.0 schema.
2. **Contracts.** `checkConnection`, observed ports, the adapters, the geometry conversion and the check
   at run time, all in `#lib/flow`.
3. **Executor.** Digest keys, `solveTrees()`, the route (marked `internal` in the v1 registry). Testable
   with no canvas.
4. **Canvas.** Drafts only, behind the flag, on the local provider.
5. **Publish.** Pinned versions, upgrade checks, the compiled form as a run page, and the Supabase store.
6. **Set Output.** Worth adding once people chain definitions for real. It has the longest rollout:
   Selva app first, then the Compute server's plugin, then authors.

## Open questions

- **How many items may `each` solve?** Two thousand items at one second each hold a Compute child for over
  half an hour. The cap needs a number, and the canvas should show the count before it runs.
- **Converting units** instead of refusing them. rhino3dm can scale geometry on the server; plain
  numbers carry no unit and can't be converted safely.
- **Nulls in the fork.** Writing an explicit null item would fix the shifting at its source. Until then
  an observed output can lose items unseen; only Set Output refuses them.
- **Not measured:** a real network between Selva and Compute, stopping a run half way, and several people
  running flows at once.

## Rejected alternatives

- **Hops inside Grasshopper.** It chains definitions today, but inside one author's file: no result per
  step, no access check per definition, no versions, and the outer solve holds a Compute child while
  the inner one needs another.
- **Merging the `.gh` files into one document.** It loses versions and ownership, GUIDs collide when a
  definition is used twice, and one edit re-solves the lot.
- **An external engine such as n8n.** Good in front of a trigger or behind a webhook. It knows nothing
  about trees, geometry or which nodes are stale. In return Flow has no scripts, HTTP calls or
  conditions: its nodes are definitions.
- **Rhino 9 Compute's `Grasshopper` data format for wires.** It keeps nulls and empty branches. Only the
  9.x fork has it, and it sets every input on every solve, which would end warm solves.
- **Leaving geometry on Compute and passing a reference.** The best answer for very large models, but it
  ties a flow to one child process. The sizes above don't call for it.
