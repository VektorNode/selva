---
'@selvajs/ui': minor
'@selvajs/selva': patch
---

`AppLayout` takes the solve as one `session`, from `useSolveSession`. The single props it replaces (`meshes`, `isSolving`, `live`, `onabort`, `hasPendingChanges`, `oncalculate`, `ensureSolved`, `values`, `onValueChange`, `onLoadValues`) keep working and are deprecated. One that is set wins over the session.

The 3D view redraws only when a solve brings new geometry. Before, each edit and each progress message rebuilt the scene, which costs time on a large model.
