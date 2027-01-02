---
'@selvajs/visualization': minor
'@selvajs/ui': patch
'@selvajs/mcp': patch
'@selvajs/selva': patch
---

Line Art works in the 3D view an AI client shows after a solve. It draws the edges it consists of; before, the view showed blank shapes with no lines.

Pictures from `selva_capture_preview` show the Arctic, X-ray, Line Art and Wireframe looks. They kept the model's own colours and only changed the light. The other looks are unchanged.

`@selvajs/visualization/render` exports `createSolveDisplay`, which replaces a viewer's objects after a solve and keeps its look and edges. `viewer.applyEdges` now returns a promise that resolves once every edge is drawn.
