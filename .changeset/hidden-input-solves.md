---
'@selvajs/solve': minor
'@selvajs/ui': patch
'@selvajs/selva': patch
---

Hiding or disabling an input solves with its default right away. The reset ran after the solve was sent, so the result still used the value set while the input was visible.

`@selvajs/solve`: `createSolveSession` takes `adjustValues`, which runs before every solve is sent. `useSolveSession` in `@selvajs/ui` sets it.
