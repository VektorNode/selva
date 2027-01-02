---
'@selvajs/solve': minor
'@selvajs/selva': minor
---

Every refused solve now answers with `{ message, code }`, including requests and results that are too large (413), a busy Compute server (503) and a timeout (504). Statuses and messages are unchanged, and the API description lists 413 and 504.

`POST /api/v1/definitions/{guid}/solve` takes request bodies up to what your Compute server reports it accepts, like the app itself does, instead of a fixed 256 MB.

For hosts of `@selvajs/solve`: `engine.toWebResponse(outcome, codes)` adds your own error codes to the failure bodies.
