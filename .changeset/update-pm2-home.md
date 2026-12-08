---
'@selvajs/selva': patch
'@selvajs/cli': patch
---

The admin page's update works on an install that runs under its own `PM2_HOME`. It used to drop the variable, reach the default pm2 daemon, find another install's app there and cancel with `PM2_NAME_TAKEN`. That refusal now names the daemon it asked, and no longer tells an install with its own daemon to rename its app. Recovery commands the update prints carry `PM2_HOME`.

The admin page's update installs from the registry and through the proxy set in `.env` (`NPM_CONFIG_REGISTRY`, `HTTPS_PROXY`, `NODE_EXTRA_CA_CERTS`). It used to check a mirror and install from the public registry.

`selva update` installs `@selvajs/cli` and `@selvajs/selva` at the release channel's tag, as the admin page does. It used to run `npm update`, which moved a beta install to the latest stable release instead of the next beta. Before it stops the app it now refuses a release that cannot read the stored data, asks before a downgrade, waits for npm to serve a fresh release, and does nothing when already up to date. It uses the registry and proxy from `.env`.

An update to a release that pins an older pm2 keeps the newer one, instead of leaving the daemon newer than the CLI.

Without a stored release channel, a beta install stays on beta, in the admin page and in `selva update`. The admin page used to offer it the older stable release.

`selva doctor --fix` installs a separate boot unit for a pm2 daemon under its own `PM2_HOME`, instead of overwriting the default daemon's.
