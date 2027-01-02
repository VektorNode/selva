---
'@selvajs/visualization': minor
'@selvajs/ui': patch
'@selvajs/selva': patch
---

The schema builder shows the viewer's real default background. Its colour field started at #E0E0E0, while the viewer paints #E6E6E6 when a definition sets no colour.

`@selvajs/visualization/defaults` is a new import path with that colour as `DEFAULT_VIEWER_BACKGROUND`. It doesn't load `three`, so a server can use it.
