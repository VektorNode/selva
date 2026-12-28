---
'@selvajs/selva': patch
'@selvajs/cli': patch
'@selvajs/supabase-provider': patch
---

Tell operators to run `npx supabase db push --linked`. From Supabase CLI 3 a bare `db push` migrates the local stack and leaves the hosted project untouched. `--linked` targets the hosted project on versions 2 and 3.
