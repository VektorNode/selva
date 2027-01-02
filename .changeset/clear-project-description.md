---
'@selvajs/platform': minor
'@selvajs/server': minor
'@selvajs/local-provider': patch
'@selvajs/supabase-provider': patch
'@selvajs/selva': patch
---

A project's description can be cleared on Supabase. `PATCH /api/v1/projects/{id}` with `description: null` answered 204 and kept the old text, and so did the admin route for platform projects.

`IProjectStore.updateProject` takes the new `ProjectPatch`: `null` clears the description, `undefined` leaves a field unchanged. A custom provider must handle both; `runProjectStoreConformance` in `@selvajs/platform/testing` checks it. `@selvajs/server/projects` exports `projectPatch`, which both routes use to build the patch and derive the slug of a renamed project.
