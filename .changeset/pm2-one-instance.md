---
'@selvajs/selva': patch
---

The pm2 template no longer suggests cluster mode on Supabase. Running solves live in one process, so a second worker answers 404 for them. If your `ecosystem.config.cjs` has `instances: 'max'`, set it back to `1` with `exec_mode: 'fork'`.
