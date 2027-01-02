---
'@selvajs/visualization': minor
'@selvajs/ui': patch
'@selvajs/selva': patch
---

A definition that sets no background colour looks the same everywhere: #E6E6E6. The schema builder showed #E0E0E0 for it, and an app painted #F0F0F0, because the layout passed the missing colour on as `undefined` and that replaced the viewer's default.

`@selvajs/visualization/defaults` is a new import path with that colour as `DEFAULT_VIEWER_BACKGROUND`. It doesn't load `three`, so a server can use it.
