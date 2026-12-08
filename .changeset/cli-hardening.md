---
'@selvajs/cli': patch
---

`.env` edits no longer lose or change values. A value holding both `'` and a literal `\n` was written in double quotes, where Node turns `\n` into a newline. `config set`, `keys rotate`, `init` and `migrate` now read the result back the way the app does and refuse an edit that would change any other key: a line like `SMTP_PASSWORD= ` (spaces only) made Node read the next line as its value. Two backups written in the same second no longer share a name, so `migrate --undo` right after a migrate restores the original. `keys rotate` no longer writes over edits made while its prompt was open. `config set KEY=a b` without quotes is refused instead of storing `a`.

`npx @selvajs/cli <dir> --force` over an existing deployment keeps its `SELVA_HMAC_KEY`, `SELVA_AT_REST_KEY` and other settings and backs up `.env` first. It used to generate new keys, which made encrypted data unreadable. `.env` is written before `npm install`, so a failed install loses no answers. The scaffolded `.gitignore` ignores `.env` backups, which hold the keys. Inputs are trimmed and checked up front: `ORIGIN` and `SUPABASE_URL` must be http(s), and a newline is refused naming the key. Ctrl-C exits 130, and without a terminal the scaffolder asks for `--yes` instead of dying mid-prompt. `config`, `setup-url`, `setup-proxy`, `entra`, `-h` and `-v` are no longer taken as a directory name.

`selva update` rolls the dependency tree back when `npm install` fails, as its help said. It stops nothing when npm cannot say which version the channel is, shows npm's error, and stops waiting at once on an error that waiting won't fix. A Ctrl-C or dropped ssh session while the app is stopped restarts it. An app missing from the pm2 daemon is started from `ecosystem.config.cjs`. `start`, `stop`, `restart` and `update` refuse when pm2's process list cannot be read, rather than act on another install's app by name. A pm2 killed by a signal no longer counts as success. On Windows a deployment path with spaces works.

`selva setup-proxy` backs up an existing Caddyfile under a timestamped name and asks before replacing one it did not write. It uses `PORT` from `.env`, refuses IP addresses and an invalid ACME email, removes a rejected config, and exits non-zero on failure.

`selva doctor` reports `ORIGIN=host:3000`, an unset `DATA_PATH` and a rejected Supabase service-role key as failures, accepts `BODY_SIZE_LIMIT=Infinity`, and no longer hangs on a stalled Supabase response or a wedged pm2. `doctor --fix` restores an interrupted migration's `node_modules` instead of deleting the only copy, and prunes only Selva's own backups, keeping the newest of each file. `migrate --dry-run --undo` writes nothing, and `migrate` keeps a newer pm2 pin and a `beta` pin on its channel.

An unknown flag is refused instead of ignored: `migrate --dry` used to migrate for real, and `keys rotate hmac --leak` did a routine rotation that left a leaked key valid.
