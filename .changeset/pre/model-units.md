---
'@selvajs/schemas': minor
'@selvajs/compute': minor
'@selvajs/solve': minor
'@selvajs/selva': minor
---

A definition can name the units Selva solves it in. The author picks them under **Solve in** in the builder's app settings, and the 3D view, measuring and drawn inputs follow. Without a choice it solves in millimeters, as before. A definition drawn in meters keeps solving in millimeters until its author picks meters, saves and uploads a new version. Comparing versions lists a change of units.

`@selvajs/schemas`: the schema gains an optional `modelUnits`.

`@selvajs/compute`: `modelunits` can be set per solve, on `GrasshopperClient.solve` and the scheduler, and is part of the solve cache key (`withModelUnits`). A response reports the units that were sent, because Rhino.Compute answers `Millimeters` whatever it solved in.

`@selvajs/solve`: `SolveEngine.solve` takes `modelUnits`.
