---
'@selvajs/supabase-provider': patch
'@selvajs/selva': patch
---

On Supabase, the health check fails when the database is missing columns this version reads. Before, a database behind `20261120150000` passed the check and then failed to load definition versions. Apply the migrations before updating, as the upgrade guide says: `npx selva-supabase`, then `npx supabase db push --linked`.
