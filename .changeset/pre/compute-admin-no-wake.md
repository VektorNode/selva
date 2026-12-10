---
'@selvajs/compute': patch
'@selvajs/selva': minor
---

Checking on a compute server no longer starts its children, which bill until they idle out. The liveness probe (`probeServer`, `isServerOnline`, `GrasshopperClient.create`) asked rhino.compute for `GET /`, which starts the child pool and resets the idle clock that shuts children down; it now asks `/idlespan`, which the proxy answers itself, and falls back to `/` only on a server without it. `getServerStats` reads `/version` only while children run. Opening a definition page or `/admin/system` no longer wakes a sleeping server either.

`/admin/compute` watches each server while the page is visible, reading only what the proxy answers itself: whether children run (and bill), how long the server has been idle, and a warning when children are still up after an hour without a request. Check reads versions and plugins only while children run, once per deployment, and the page shows the last ones read while the server sleeps. A sleeping server gets a **Start children** button, and Shutdown children no longer starts them again straight away.
