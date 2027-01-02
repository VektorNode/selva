---
'@selvajs/platform': patch
'@selvajs/supabase-provider': patch
'@selvajs/selva': patch
---

Deleting an organisation on Supabase records a `definition.deleted` audit event for each definition it removes, as local storage already did. Before, only `org.deleted` was recorded.
