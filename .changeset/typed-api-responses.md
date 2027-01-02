---
'@selvajs/server': minor
---

`ApiResponse` and `ApiHandler` take the type of the JSON body they answer with. Without one it is `unknown`, as before. The definition, version and project handlers name theirs, and `@selvajs/server/api` exports the types (`DefinitionResponse`, `VersionChangesResponse`, `ProjectListItem` and so on), so a client can import the shape it reads.

`readForm` takes the list of fields a multipart endpoint accepts, and then only lets the handler read those. The lists (`CreateDefinitionFields`, `UploadVersionFields` and so on) also fill the OpenAPI document.
