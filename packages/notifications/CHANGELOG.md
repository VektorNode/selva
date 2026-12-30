# @selvajs/notifications

## 0.3.3

### Patch Changes

- Updated dependencies [b83e0eb]
  - @selvajs/platform@1.3.0

## 0.3.3-beta.1

### Patch Changes

- Updated dependencies [b83e0eb]
  - @selvajs/platform@1.3.0-beta.1

## 0.3.3-beta.0

### Patch Changes

- @selvajs/platform@1.2.1-beta.0

## 0.3.2

### Patch Changes

- Updated dependencies [fc1edf9]
  - @selvajs/platform@1.2.0

## 0.3.2-beta.0

### Patch Changes

- Updated dependencies [fc1edf9]
  - @selvajs/platform@1.2.0-beta.0

## 0.3.1

### Patch Changes

- c6dc6d1: Invite and API-token mails name the host's product (`deps.instanceName`) instead of "Selva", and a host can replace their wording per kind with `depsFromConfig(..., { mailTemplates: { invite, apiTokenCreated } })`. `renderUrlFallback` takes an optional label. Defaults are unchanged.
- Updated dependencies [37f3062]
- Updated dependencies [692d4dc]
- Updated dependencies [02f41e4]
- Updated dependencies [81a6dd2]
- Updated dependencies [8602332]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [b38182e]
- Updated dependencies [62435f1]
- Updated dependencies [d424587]
- Updated dependencies [dc2ea57]
- Updated dependencies [692d4dc]
- Updated dependencies [62435f1]
- Updated dependencies [28e2b9a]
- Updated dependencies [d424587]
- Updated dependencies [1bc53ef]
  - @selvajs/platform@1.1.0

## 0.3.1-beta.10

### Patch Changes

- Updated dependencies [dc2ea57]
  - @selvajs/platform@1.1.0-beta.9

## 0.3.1-beta.9

### Patch Changes

- c6dc6d1: Invite and API-token mails name the host's product (`deps.instanceName`) instead of "Selva", and a host can replace their wording per kind with `depsFromConfig(..., { mailTemplates: { invite, apiTokenCreated } })`. `renderUrlFallback` takes an optional label. Defaults are unchanged.

## 0.3.1-beta.8

### Patch Changes

- Updated dependencies [81a6dd2]
  - @selvajs/platform@1.1.0-beta.8

## 0.3.1-beta.7

### Patch Changes

- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
- Updated dependencies [692d4dc]
  - @selvajs/platform@1.1.0-beta.7

## 0.3.1-beta.6

### Patch Changes

- Updated dependencies [37f3062]
- Updated dependencies [1bc53ef]
  - @selvajs/platform@1.1.0-beta.6

## 0.3.1-beta.5

### Patch Changes

- Updated dependencies [62435f1]
- Updated dependencies [62435f1]
  - @selvajs/platform@1.1.0-beta.5

## 0.3.1-beta.4

### Patch Changes

- Updated dependencies [28e2b9a]
  - @selvajs/platform@1.1.0-beta.4

## 0.3.1-beta.3

### Patch Changes

- @selvajs/platform@1.1.0-beta.3

## 0.3.1-beta.2

### Patch Changes

- Updated dependencies [d424587]
- Updated dependencies [d424587]
  - @selvajs/platform@1.1.0-beta.2

## 0.3.1-beta.1

### Patch Changes

- Updated dependencies [02f41e4]
- Updated dependencies [8602332]
  - @selvajs/platform@1.1.0-beta.1

## 0.3.1-beta.0

### Patch Changes

- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
- Updated dependencies [b38182e]
  - @selvajs/platform@1.1.0-beta.0

## 0.3.0

### Minor Changes

- edb568d: `renderApiTokenCreatedEmail`, sent to a key's owner when a key is minted.

### Patch Changes

- Updated dependencies [90d0073]
- Updated dependencies [edb568d]
  - @selvajs/platform@1.0.0

## 0.3.0-beta.12

### Patch Changes

- Updated dependencies [24e9b77]
  - @selvajs/platform@1.0.0-beta.12

## 0.3.0-beta.11

### Patch Changes

- Updated dependencies [a723f1a]
  - @selvajs/platform@1.0.0-beta.11

## 0.3.0-beta.10

### Patch Changes

- Updated dependencies [95dbab4]
  - @selvajs/platform@1.0.0-beta.10

## 0.3.0-beta.9

### Patch Changes

- Updated dependencies [94692f5]
  - @selvajs/platform@1.0.0-beta.9

## 0.3.0-beta.8

### Patch Changes

- Updated dependencies [3ba8225]
  - @selvajs/platform@1.0.0-beta.8

## 0.3.0-beta.7

### Patch Changes

- Updated dependencies [a409b68]
  - @selvajs/platform@1.0.0-beta.7

## 0.3.0-beta.6

### Patch Changes

- Updated dependencies [5a42d64]
  - @selvajs/platform@1.0.0-beta.6

## 0.3.0-beta.5

### Patch Changes

- Updated dependencies [a7c12ee]
  - @selvajs/platform@1.0.0-beta.5

## 0.3.0-beta.4

### Patch Changes

- Updated dependencies [b6935ce]
- Updated dependencies [817af19]
- Updated dependencies [cc081b1]
- Updated dependencies [eebd2f6]
- Updated dependencies [35e5c67]
- Updated dependencies [77780c7]
- Updated dependencies [5ab63df]
- Updated dependencies [ff7e2a0]
- Updated dependencies [1fb3914]
  - @selvajs/platform@1.0.0-beta.4

## 0.3.0-beta.3

### Patch Changes

- Updated dependencies [65786d5]
  - @selvajs/platform@0.21.0-beta.3

## 0.3.0-beta.2

### Patch Changes

- Updated dependencies [ef94b55]
  - @selvajs/platform@0.21.0-beta.2

## 0.3.0-beta.1

### Patch Changes

- Updated dependencies [b36ac7d]
  - @selvajs/platform@0.21.0-beta.1

## 0.3.0-beta.0

### Minor Changes

- 5a96097: Create, list and revoke API tokens.

  - `@selvajs/server`: `createApiToken`, `listApiTokens` and `revokeApiToken` handlers (session-only; minting needs `manage_api_tokens`); `SelvaDeps.tokens.apiTokens`; `scopeRefusalsToday`. Every operation in the spec now documents 403 and 503.
  - `@selvajs/platform`: `describeApiScope`, and the `api_token.created` notification kind.
  - `@selvajs/notifications`: `renderApiTokenCreatedEmail`, sent to the owner when a token is minted.
  - `@selvajs/selva`: `POST`/`GET /api/v1/orgs/{orgId}/tokens`, `DELETE /api/v1/orgs/{orgId}/tokens/{tokenId}`, and an `/admin/tokens` page in the admin side nav. `settings` is now a reserved org slug.

### Patch Changes

- Updated dependencies [d50c8fa]
- Updated dependencies [5a96097]
- Updated dependencies [5a96097]
  - @selvajs/platform@0.21.0-beta.0

## 0.2.2

### Patch Changes

- Updated dependencies [3daeb50]
  - @selvajs/platform@0.20.2

## 0.2.1

### Patch Changes

- Updated dependencies [f763878]
  - @selvajs/platform@0.20.1

## 0.2.0

### Minor Changes

- 90e448d: Publish `@selvajs/notifications` to npm. `@selvajs/server` imports `renderInviteEmail` from it at runtime, so it could not stay private without making the published `@selvajs/server` tarball unresolvable.
