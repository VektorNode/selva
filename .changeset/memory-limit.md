---
'@selvajs/solve': patch
'@selvajs/selva': patch
---

Selva uses less memory after large solves: a finished result is dropped about 30 seconds after the browser collects it, instead of after ten minutes.

The pm2 template now restarts the app at 2 GB instead of 1 GB, because the caches alone may hold 1.25 GB. Existing installations keep their own file: if your `ecosystem.config.cjs` has `max_memory_restart: '1G'`, set it to `'2G'` and start the app from that file again. See [Scaling](https://github.com/VektorNode/selva/blob/main/docs/self-hosting/deployment/scaling.md).
