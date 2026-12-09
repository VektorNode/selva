---
'@selvajs/server': patch
'@selvajs/selva': patch
---

MCP clients can sign in again, and remote definitions load again. Both fetches passed undici 8's SSRF-guarded dispatcher to Node's built-in `fetch`, which is undici 7 on Node 24 and failed every request with "invalid onRequestStart method". They now use undici's own `fetch` through the new `fetchPinned` from `@selvajs/server/compute`.
