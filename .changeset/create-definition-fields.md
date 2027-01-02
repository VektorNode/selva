---
'@selvajs/selva': patch
---

The API reference for `POST /api/v1/definitions` now matches what the endpoint does. `projectId` is optional: without it, the definition goes into a project of the active organization that you can see. `coverImage`, the URL of a cover image hosted elsewhere, was missing. The endpoint itself has not changed.
