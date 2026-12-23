---
'@selvajs/compute': minor
'@selvajs/solve': minor
'@selvajs/server': minor
'@selvajs/selva': minor
---

A solve no longer sees a value from an earlier solve. Rhino.Compute keeps a definition open between requests and changes only the inputs a request names, so an input left empty kept whatever the previous caller, possibly another user, had sent. Selva now names every input of the stored schema in every solve, and sends an empty tree for one that has neither a value nor a default. This works with the Compute servers already deployed.

An empty input falls back to the value saved in the file. One case loses it: a Get Geometry, Get Point, Get Line or Get Plane whose default is computed by a component wired into it. Selva cannot read such a default, so the input now solves empty when nobody fills it.

`@selvajs/compute`: `TreeBuilder.fromValues` and `TreeBuilder.fromInputParams` return a tree for every entry, empty when it has no value, instead of dropping the entry. A caller that wants an input left as it is must leave the entry out.

`@selvajs/server`: `applySavedValues` and `savedValuesFromRecord` are exported from `/definitions`.
