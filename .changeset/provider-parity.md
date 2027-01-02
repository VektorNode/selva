---
'@selvajs/platform': minor
'@selvajs/local-provider': patch
'@selvajs/supabase-provider': patch
'@selvajs/selva': patch
---

The local and Supabase providers now behave the same in three places where they didn't.

- **Definition lists (local):** newest first by default, as documented and as Supabase already does. They were sorted by name. Pass `orderBy=name&orderDir=asc` for the old order; `orderBy` on its own now sorts descending.
- **Reused slugs (local):** a project or org created with the slug of a deleted one is found by that slug again.
- **Audit log (Supabase):** removing someone who isn't a project member no longer records a removal.

On Postgres 18, deleting a definition version that is live or draft answers 409 as before, not 500.

`@selvajs/platform/testing` adds `runStoredFieldsConformance`, which checks that a provider stores and returns every field of every record. `runDefinitionStoreConformance`, `runOrgStoreConformance`, `runProjectStoreConformance` and `runEventSinkConformance` cover the cases above, so a custom provider may have something to fix.
