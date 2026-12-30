# Running Selva locally

`pnpm sandbox` is the one way to run Selva on throwaway data. It starts any provider, in dev or
as a real install in Docker, filled with the same fictional company. Your own
`packages/selva/.env` and `.selva-data/` are never read or written; for those, use
`pnpm dev:selva`.

```bash
pnpm sandbox local            # or supabase, header, entra
pnpm sandbox header --docker  # the same, installed with the CLI in a container
```

| Mode       | What runs                                          | URL              |
| ---------- | -------------------------------------------------- | ---------------- |
| default    | Vite dev server, hot reload                        | `localhost:5273` |
| `--docker` | Registry, CLI scaffold, pm2 and Caddy, self-update | `localhost:8180` |

The URL is the same for every provider. Under `header`, Caddy takes `5273` and Vite sits behind
it on `5274`.

What starts with it: the Supabase stack for `supabase`, Caddy for `header` (`winget install
CaddyServer.Caddy`), the fake Entra tenant on `5280` for `entra`, and `pnpm compute:local` when
the seed needs it.

## Flags

| Flag                                     | Default                                      |
| ---------------------------------------- | -------------------------------------------- |
| `--tenancy single\|multi`                | single. Entra runs single-tenant only        |
| `--data` / `--storage` `local\|supabase` | follow the provider; local for header, entra |
| `--empty`                                | off: seeds the company                       |
| `--no-build`                             | `--docker` only: skip the package build      |

## The company

[sandbox/company.json](./sandbox/company.json) is the one roster every provider reads. Kestrel
Architects (50 people) with Brightline Engineering (12) and Northfold Fabrication (8):
multi-tenant, three orgs; single-tenant, everyone in Kestrel. It holds org owners and admins,
platform admins, members with project rights, four guests, two disabled accounts, ten groups,
twelve projects of every visibility, and 40 definitions built from the 13 files in
`examples/definitions`. Some have several versions or an open draft, share links, stars and
solves by different people. Four invites stay open (not under Entra, which has none).
Supabase has no groups: their members join the projects directly. The sandbox turns on sharing
and platform projects; Ada, the instance admin, owns the one platform project.

Every name is invented, on `.example` domains. Never add a real person or customer.

The seed drives the HTTP API as each person would, so it needs Compute: the first start takes a
few minutes. On local data the seeded directory is kept as a snapshot, so the next `reset`
takes seconds. Supabase seeds every time.

## Being someone

| Provider           | How                                                                       |
| ------------------ | ------------------------------------------------------------------------- |
| `local`/`supabase` | Any address from the roster, password `sandbox-kestrel-2026`              |
| `header`           | `/_sandbox/persona` lists everyone; a click switches, no restart          |
| `entra`            | "Sign in with Microsoft" opens the fake tenant's list. Sign out to switch |

The admin is Ada Lindqvist, `ada.lindqvist@kestrel.example`.

## Commands

```bash
pnpm sandbox reset <provider> [flags]   # delete that sandbox's data, then start it
pnpm sandbox status                     # what exists and what runs
pnpm sandbox down                       # docker sandbox, fake Entra and Supabase stack

# --docker only
pnpm sandbox publish [--broken]         # this tree as the next version; update at /admin/system
pnpm sandbox migrate entra              # a header sandbox moves to Entra, as a customer would
pnpm sandbox logs | sh                  # logs; a shell (npx selva doctor, npx pm2 ls)
```

`Ctrl+C` stops a dev sandbox; its data stays in `.selva-data/sandbox-<mix>/` for the next run.
One docker sandbox at a time. It serves plain HTTP: use Chrome, Edge or Firefox, and open
`localhost`, not `127.0.0.1` (the app checks the origin). Compute from the container is
`http://host.docker.internal:6510`.

**Supabase:** API `:54421`, Studio `:54423`, mail `:54424`. Dev, docker and the provider tests
share one database: `reset supabase` empties it.

**Entra:** `ENTRA_DEV_AUTHORITY` points the provider at the fake tenant; it accepts only
loopback and `host.docker.internal`. The fake signs real ID tokens and answers the Graph calls
the directory makes, from the same code as the provider's unit tests.

**Migrating:** `pnpm sandbox header --docker`, click around, then `pnpm sandbox migrate entra`.
It stops the app, runs `selva entra import-header-auth`, switches to Entra and starts again. Each
person's first Microsoft sign-in lands on their old account.

## Compute

Same image as the server (pushed `9.x.selva`), your Release Selva build, limits from the
server's `.env` in `COMPUTE_SERVER_DIR` (required). Local: 2 cores, children exit after 60 s idle. Key in
`.selva-data/compute-local/compute-key`.

```bash
pnpm compute:local [--no-build]   # (re)start
pnpm compute:local --local        # Compute from the compute.rhino3d checkout, uncommitted edits too
pnpm compute:local status | logs | down
```

### On Windows, without Docker

With Rhino 9 installed, Compute runs straight on Windows: no Docker, no `RHINO_TOKEN`, no
`COMPUTE_SERVER_DIR`. It uses the Rhino licence and the Grasshopper plugins, Selva included, already
on the machine. Needs the .NET 10 SDK.

```powershell
git clone -b 9.x.selva https://github.com/VektorNode/compute.rhino3d ../compute.rhino3d
cd ../compute.rhino3d/src
dotnet build rhino.compute/rhino.compute.csproj -c Release
dotnet build compute.geometry/compute.geometry.csproj -c Release
./bin/Release/rhino.compute/rhino.compute.exe --port 6510 --childcount 1 --spawn-on-startup
```

Start it before `pnpm sandbox`, which uses whatever answers on `6510`. It has no key and listens on
this machine only; the Docker sandbox still reaches it.

This solves with your installed Selva, not the build in this tree, and on Windows rather than the
server's Linux. Check anything that depends on either with `pnpm compute:local`.
