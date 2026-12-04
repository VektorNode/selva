---
'@selvajs/selva': minor
'@selvajs/cli': minor
'@selvajs/server': minor
'@selvajs/platform': minor
'@selvajs/schemas': minor
'@selvajs/local-provider': minor
'@selvajs/mcp': minor
---

Sign in with Microsoft Entra ID (`SELVA_AUTH_PROVIDER=entra`): OIDC with PKCE against the tenant, accounts linked by object id, Entra groups that Selva groups follow, app roles mapped to permissions, and a directory page to link groups and refresh members. MCP clients and the Grasshopper plugin sign in through Selva as an OAuth broker. Under Entra there are no invites, and password sign-in for the break-glass admin is off unless `ENTRA_PASSWORD_LOGIN` is set. `selva entra import-header-auth` and `selva entra add-password-admin` move an instance over from header-auth.
