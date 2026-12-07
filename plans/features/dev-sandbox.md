# One local sandbox

Running Selva locally took five entry points: `dev:selva`, `dev:local`, `dev:supabase`,
`dev:header` and `stage`, each with its own flags, ports and sign-in. Entra couldn't be tried
locally at all, and every throwaway setup started nearly empty: one admin, one project and 13
definitions. Nobody could click through a setup that looked like a real customer's.

`pnpm sandbox` replaces `dev:local|supabase|header` and `stage`: one command that starts any
provider, in dev or as a real install, filled with the same fictional company. `dev:selva` stays:
it is your own `.env` and data, not a throwaway. How to use it: [LOCAL.md](../../scripts/develop/LOCAL.md).

## Shape

- **One provider argument** (`local`, `supabase`, `header`, `entra`) sets auth, data and storage
  together, as customers run them. `--data`/`--storage` stay for the rare mixed case.
- **One URL per mode, whatever the provider.** Header puts Caddy on `5273` and Vite behind it.
  Before, header was on `:8080` and everything else on `:5273`, and opening the wrong one failed
  quietly.
- **A complete environment.** The sandbox passes every variable itself and sets `SELVA_SANDBOX`,
  which makes `vite.config.ts` skip `packages/selva/.env`. The old harness layered mode files over
  the personal `.env`, so a personal SMTP or flag setting leaked into throwaway runs.
- `sandbox` is not a pnpm built-in, so it needs no `run`, unlike `stage`. `pnpm env` would
  collide with one.

## The company

One roster, `scripts/develop/sandbox/company.json`, read by all four providers, so a screenshot,
a bug report and a demo all describe the same people. 70 people across three firms, 12
projects, 10 groups, 40 definitions from the 13 example files, open invites, disabled accounts
and guests. Names are invented and on `.example` domains; a test enforces the domain.

**Multi-tenant is three separate orgs, sharing nothing.** A user acts in their first org only, and
there is no org switcher, so a partner who belongs to two orgs can't be modelled. The seed creates
each further org while it is the admin's only membership, invites its people (its owner as owner),
then leaves it.

**Supabase has no groups.** Its seed gives each group's members the group's project roles
directly. **Platform projects** take uploads from the instance admin only, so Ada owns the one
platform project and grants it to each org. The sandbox turns on sharing and platform projects.

**Entra is single-tenant only.** Its links, config and the password admin sit beside local's
files, and the directory's new-user defaults name one org.

### Seeding through the API

The seed drives the HTTP API as each person would, signed in as them: a password, the header
proxy's persona cookie, or a round trip through the fake tenant. It reaches a container and a dev
server the same way, works on every data provider, and can't build a state the app would refuse.

Under Entra it follows a customer's setup instead of invites: link a directory group to each Selva
group, refresh, and the refresh makes everyone a member. Every roster person is in at least one
group for that reason; a test enforces it.

Uploads extract the schema through Compute, so the first seed needs `compute:local` and takes a
few minutes. On local data the seeded directory is kept as a snapshot keyed by the mix and hashes
of the roster, the seed and the example files; a `reset` restores it in seconds. Supabase seeds
every time. The seed is not resumable: a failure means `reset`.

### Being someone

| Provider           | How                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------- |
| `local`/`supabase` | Email from the roster, one shared password                                            |
| `header`           | `/_sandbox/persona` sets a cookie that a Caddy `map` turns into the `SELVA-*` headers |
| `entra`            | The fake tenant's sign-in page lists the roster; sign out to switch                   |

Header used to need a restart and `stage persona <name>`. Persona header values are folded to
ASCII: header values travel as Latin-1, and "Tomás" would arrive as mojibake.

## The fake Entra

The provider's test double moved to `@selvajs/entra-provider/testing` (`FakeEntra`) and takes its
endpoints as an option. The unit tests call it as a `fetch`; `scripts/develop/sandbox/fake-entra.mjs`
serves it over HTTP and adds the one page a browser sees, the sign-in. One core, so the tests and
the sandbox can't drift. `login_hint` skips the page, which is how the seed signs people in.

The provider hard-coded `login.microsoftonline.com` and `graph.microsoft.com`. It now reads
`ENTRA_DEV_AUTHORITY`, an origin both are built from (Graph under `/graph/v1.0`). Only loopback and
`host.docker.internal` are accepted: anything else stops the boot, so a stray value in a
production `.env` can't move the trust anchor off the machine. The provider logs a warning on
every start while it is set.

In `--docker` the app reaches the fake at `localhost:5280` through a Caddy forward to the host, as
it already did for Supabase: the token's issuer must read the same from the browser and the
container.

**Rehearsing a migration:** `pnpm sandbox header --docker`, then `pnpm sandbox migrate entra`
stops the app, runs `selva entra import-header-auth`, switches the provider and starts it against
the fake tenant, with the same people and data.

## Rejected

- **A real Entra test tenant.** Needs internet, a tenant every developer can reach, and secrets on
  every machine. It can't produce guests, stale UPNs or a group change on demand. Kept as a manual
  check before a release, not the daily setup.
- **Docker Compose for everything.** Rhino.Compute needs a Windows host with Rhino, and hot reload
  through a bind mount on Windows is slow. `--docker` covers the real install; dev stays native.
- **Seeding by writing provider files directly.** Fast, but works for local only, skips the app's
  validation, and breaks silently whenever a store's shape changes. The snapshot gets the speed
  without that cost.
- **Keeping `dev:<auth>` and `stage` as aliases.** Two names for one thing is how the sprawl
  started. They're developer tooling, not a published interface, so they went.
- **Generating 40 distinct `.gh` files.** Each is work to build and keep solving. 40 names over 13
  real definitions look the same in the library and in solve history.
- **`down` stopping Compute.** Other work uses `compute:local` too, and its children exit when idle.
