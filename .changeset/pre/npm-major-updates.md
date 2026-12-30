---
'@selvajs/ui': minor
'@selvajs/selva': minor
---

Accept `tailwind-variants` 4 next to 3.3 in `@selvajs/ui`, and update Selva to `tailwind-variants` 4 and `nodemailer` 11.

`nodemailer` 11 refuses malformed addresses it used to repair. If mail stops sending with `EENVELOPE`, check that `SMTP_FROM` is a plain address or `Name <address>`.
