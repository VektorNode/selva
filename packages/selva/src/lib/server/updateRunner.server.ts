/**
 * Generates the bash the self-update POST route spawns: a tiny daemonizing
 * launcher plus the runner script that actually stops/updates/starts/health-
 * checks the deployment. Split out of the route file because SvelteKit's
 * route-file validator only allows HTTP-verb exports (and `_`-prefixed ones) —
 * these are plain functions the runner-script contract tests import directly.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '#lib/server/env.js';
import { findDeploymentDir } from './selfUpdate.server.js';
import { channelTag, type ReleaseChannel } from './releaseChannel.server.js';

export function readRuntimeVersion(dir: string): string | undefined {
	try {
		const pkg = JSON.parse(
			readFileSync(join(dir, 'node_modules', '@selvajs', 'selva', 'package.json'), 'utf8')
		);
		return typeof pkg.version === 'string' ? pkg.version : undefined;
	} catch {
		return undefined;
	}
}

// No caller currently passes untrusted input (plan.cwd is from
// process.cwd(), npm package names are hardcoded), but defensive quoting is
// cheap.
export function shellQuote(s: string): string {
	return `'${s.replace(/'/g, `'\\''`)}'`;
}

// Wraps the actual update commands in a tiny "launcher" that daemonizes them.
//
// THE PROBLEM: `pm2 stop selva-compute` (which the runner has to call) uses
// tree-kill, which walks /proc parent-child relationships from
// selva-compute's PID and SIGKILLs every descendant. Node's
// `{ detached: true }` + `child.unref()` puts the spawned bash in a new
// session/process group but does NOT change the parent-child relationship —
// so tree-kill still finds and kills it, and the app never restarts.
//
// THE FIX: write the update commands to a tempfile and launch them via
// `setsid bash ... &`, then have the launcher exit. The runner's PPID becomes
// 1 (init) the moment the launcher exits, so it's no longer a descendant of
// selva-compute and tree-kill can't reach it.
//
// Output: the launcher's prelude lines are echoed via tee into
// UPDATE_LOG_PATH and through stdout (visible to SSE while the connection is
// still up); the runner appends its output to the same log file; the
// frontend tolerates the SSE blackout by polling the log file.
export function buildLauncher(
	runnerScript: string,
	logPath: string,
	prelude: string[] = []
): string {
	const echoes = prelude.map((line) => `echo ${shellQuote(line)}`).join('\n');
	// Note: runner script is embedded via a QUOTED heredoc so no variable
	// expansion happens — the runner text is written verbatim.
	return `
LOGFILE=${shellQuote(logPath)}
mkdir -p "$(dirname "$LOGFILE")"
: > "$LOGFILE"

# mktemp, never a fixed name: /tmp is shared, and a file another account left at
# a known path survives the write below and would run as the app user.
RUNNER=$(mktemp "\${TMPDIR:-/tmp}/selva-update-runner.XXXXXXXX") || {
	echo "[ERROR] Could not create the update runner in \${TMPDIR:-/tmp}"
	exit 1
}
cat > "$RUNNER" <<'__SELVA_RUNNER_EOF__' || { echo "[ERROR] Could not write the update runner"; exit 1; }
rm -f "$0"
for _ in $(seq 1 50); do
  kill -0 "$SELVA_RUNNER_SPAWNER" 2>/dev/null || break
  sleep 0.1
done
${runnerScript}
__SELVA_RUNNER_EOF__

trap '' PIPE
exec > >(tee --output-error=warn-nopipe -a "$LOGFILE" 2>/dev/null) 2>&1
${echoes}

# Daemonize the runner so PM2's tree-kill of selva-compute can't reach it.
# When the runner calls pm2 stop, pm2 lists the app's descendants and SIGKILLs
# whatever on that list outlives its kill timeout. A runner still parented to this
# launcher is on the list: it died mid-update and left the app stopped whenever the
# registry answered inside the pause below. So it is orphaned before it runs a
# line: the subshell forks it and exits, and the runner waits for that exit.
# setsid gives it its own session; its stdio is detached from selva-compute's pipes.
RUNNER_PID=$( (SELVA_RUNNER_SPAWNER=$BASHPID setsid bash "$RUNNER" </dev/null >>"$LOGFILE" 2>&1 & echo $!) )
echo "[INFO] Update runner started (PID $RUNNER_PID, log: $LOGFILE)"

# Small pause so the runner has time to print its first line before SSE
# closes — otherwise the frontend's first poll might see no progress.
sleep 1
exit 0
`;
}

// Bash script the daemonized runner executes. Flow:
//
//   1. pre-flight    — query the registry; if already on latest, exit clean
//                      WITHOUT touching the running app. Refuse a target
//                      that cannot read this deployment's data.
//   2. pm2 sync      — `pm2 update` if the daemon and CLI versions drifted.
//   2b. ownership    — refuse when pm2's app of this name belongs to another
//                      install: the stop would take THAT one down.
//   3. pm2 stop      — stop the app before npm overwrites build/, so
//                      in-flight requests can't hit ERR_MODULE_NOT_FOUND
//                      from chunk-hash churn under their feet.
//   3b. gone?        — refuse when the old process still answers the port:
//                      this pm2 does not run it, so it cannot replace it.
//   4. npm update    — refresh @selvajs/* (--prefer-online bypasses the
//                      packument cache, already baked into npmArgs).
//   5. pm2 start     — from ecosystem.config.cjs (not `pm2 start name`,
//                      which requires the process to already be in pm2's
//                      in-memory list — fragile after `pm2 update`).
//   6. health probe  — poll /api/health for up to 30s.
//   7. rollback      — on failure: npm install the prior version, restart.
//   8. EXIT trap     — last-resort: if anything above leaves the app
//                      offline (crash, kill, network blip), unconditionally
//                      try `pm2 start ecosystem.config.cjs` before exiting
//                      so the customer's site doesn't stay dark.
//
// Embedded into the launcher via a quoted heredoc, so this whole string is
// written verbatim — interpolated values must be shell-quoted at JS time.
export function buildNpmRunnerScript(
	npmArgs: string[],
	versionBefore: string | undefined,
	ecosystemPath: string,
	tag: string
): string {
	const npmCommand = ['npm', ...npmArgs].map(shellQuote).join(' ');
	// Empty string when versionBefore is undefined — bash sees `BEFORE=""`
	// and skips the rollback path (you can't roll back to nothing).
	const before = shellQuote(versionBefore ?? '');
	const ecosystem = shellQuote(ecosystemPath);
	// The npm dist-tag the chosen channel resolves to (`latest` / `beta`). The
	// pre-flight and no-change warning query this tag, so they don't misfire on
	// a beta channel (where the channel's published version is a pre-release the
	// default `latest` query would never see) or on a revert (where the target
	// stable version is OLDER than the installed beta).
	const distTag = shellQuote(tag);

	return `#!/bin/bash
set -o pipefail
BEFORE=${before}
ECOSYSTEM=${ecosystem}
TAG=${distTag}

# Resolve the deployment-local pm2 explicitly instead of trusting PATH.
# The runner is re-launched via \`setsid bash\` from a tempfile, so it inherits
# whatever environment the spawning process had. When the update is triggered
# from the admin UI that happens to include node_modules/.bin; from cron or a
# bare shell it does not, and every pm2 call below — including the EXIT trap's
# last-resort restart — fails with "command not found" and the app stays dark.
PM2="$(dirname "$ECOSYSTEM")/node_modules/.bin/pm2"
[ -x "$PM2" ] || PM2=pm2

# Printed commands carry this daemon: pasted into a fresh shell, they would act on ~/.pm2.
WITH_PM2_HOME=\${PM2_HOME:+PM2_HOME=$(printf %q "$PM2_HOME") }

# npm's registry, proxy and CA settings arrive prefixed (runnerEnv) and leave the
# environment here, so \`pm2 start --update-env\` can't store them on the app.
NPM_ENV=()
for name in $(compgen -e); do
  case "$name" in
    SELVA_NPM_ENV_*) NPM_ENV+=("\${name#SELVA_NPM_ENV_}=\${!name}"); unset "$name" ;;
  esac
done
npm() { env "\${NPM_ENV[@]}" npm "$@"; }

# pm2 finds an app by name alone, and the name is whatever this install's
# ecosystem file declares. Two installs under one pm2 daemon need different ones.
APP=$(node -p "require(process.argv[1]).apps[0].name" "$ECOSYSTEM" 2>/dev/null)
case "$APP" in ''|undefined|null) APP=selva-compute ;; esac
HERE=$(cd "$(dirname "$ECOSYSTEM")" 2>/dev/null && pwd -P)

# Read PORT from .env the same way scripts/update.sh does, so non-default
# ports are respected.
PORT=$(grep "^PORT=" .env 2>/dev/null \\
  | head -1 \\
  | cut -d'=' -f2 \\
  | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^["'"'"']//' -e 's/["'"'"']$//' -e 's/[[:space:]]*#.*//')
PORT=\${PORT:-3000}

# Prints one string field of the /api/health body on stdin.
json_field() {
  grep -o '"'"$1"'":"[^"]*"' | head -1 | cut -d'"' -f4
}

# Prints the instanceId of whatever answers this install's port, or nothing while
# the port is silent.
serving_instance() {
  curl -sS --max-time 5 "http://localhost:$PORT/api/health" 2>/dev/null | json_field instanceId
}

# Under systemd, \`pm2 update\` kills and respawns the daemon. systemd sees its
# unit's main process die and, with the default KillMode=control-group,
# SIGTERMs everything in the cgroup — including this runner. setsid escapes
# PM2's tree-kill but NOT the cgroup, so the runner never runs \`pm2 update\`
# when this is true.
pm2_under_systemd() {
  grep -qs 'pm2.*\\.service' /proc/self/cgroup 2>/dev/null
}

# Waits for selva-compute to leave the transitional 'stopping' state.
#
# \`pm2 stop\` sends SIGINT and returns without waiting for the process to die.
# The SvelteKit node adapter then drains in-flight requests before exiting, and
# PM2 only escalates to SIGKILL after kill_timeout (10s in the scaffolded
# ecosystem). For that whole window the process table entry has a name and an
# id but no live pid — \`pm2 start\` resolves the name, converts to a restart,
# finds nothing to restart, and pm2's own table printer crashes on
# \`undefined.pm2_env\`. Polling here keeps the rest of the script out of that
# window entirely.
#
# The drain reliably takes the full timeout when the update was triggered from
# the admin UI: that page is fed by an SSE stream this very process serves, and
# an open SSE stream never completes on its own.
# Prints exactly one word. Callers compare it against 'online' / 'stopping', so
# a probe that emits two tokens on failure (the inline catch AND a shell
# fallback both firing) would silently never match either. Node's catch is the
# single failure path; fd 0 rather than /dev/stdin because the latter isn't a
# readable pipe everywhere.
app_status() {
  "$PM2" jlist 2>/dev/null | SELVA_APP="$APP" node -e "
    try {
      const list = JSON.parse(require('fs').readFileSync(0,'utf8'));
      const app = list.find(p => p.name === process.env.SELVA_APP);
      process.stdout.write(app ? app.pm2_env.status : 'missing');
    } catch { process.stdout.write('error'); }
  " 2>/dev/null
}

# Prints the directory pm2 runs this app from, or nothing when pm2 has no app of
# that name.
app_dir() {
  "$PM2" jlist 2>/dev/null | SELVA_APP="$APP" node -e "
    try {
      const list = JSON.parse(require('fs').readFileSync(0,'utf8'));
      const app = list.find(p => p.name === process.env.SELVA_APP);
      process.stdout.write((app && app.pm2_env.pm_cwd) || '');
    } catch {}
  " 2>/dev/null
}

wait_until_stopped() {
  for i in $(seq 1 20); do
    STATUS=$(app_status)
    if [ "$STATUS" != "stopping" ]; then
      return 0
    fi
    echo "[INFO] $APP still draining (attempt $i/20) — waiting for SIGKILL escalation"
    sleep 1
  done
  echo "[WARN] $APP stuck in 'stopping' after 20s — continuing anyway"
  return 1
}

# \`pm2 start <ecosystem>\` converts to a restart-by-id when an entry of the same
# name is already in the table. If that entry is stale the restart fails and no
# amount of retrying the same command helps — the name has to be dropped first
# so the start registers a fresh process. Deleting a stopped entry is safe: the
# ecosystem file is the source of truth for how to bring it back.
start_app() {
  if "$PM2" start "$ECOSYSTEM" --update-env; then
    return 0
  fi
  echo "[WARN] pm2 start failed — dropping the stale process entry and retrying"
  "$PM2" delete "$APP" >/dev/null 2>&1 || true
  "$PM2" start "$ECOSYSTEM" --update-env
}

# Last-resort safety net. If the script exits with the app NOT online for
# any reason (crash, kill -9, network blip, npm hang past timeout), try to
# bring it back from ecosystem.config.cjs before exiting. Leaving the app
# down is the worst possible outcome of an update.
on_exit() {
  CODE=$?
  STATUS=$(app_status)
  # A 'stopping' entry is mid-drain, not down. Restarting it now hits the same
  # dead-id window that brought us here; wait for the entry to settle first.
  if [ "$STATUS" = "stopping" ]; then
    wait_until_stopped
    STATUS=$(app_status)
  fi
  if [ "$STATUS" != "online" ]; then
    echo "[RECOVER] $APP is '$STATUS' — starting from ecosystem.config.cjs"
    start_app >/dev/null 2>&1 || \\
      echo "[RECOVER] pm2 start failed — manual intervention required: cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}./node_modules/.bin/pm2 delete $APP; \${WITH_PM2_HOME}./node_modules/.bin/pm2 start ecosystem.config.cjs"
  fi
  # Terminal marker: the restarted app's outcome reconciler greps this to turn
  # the run into an audit event (selfUpdate.server.ts). Keep the format stable.
  echo "[EXIT] code=$CODE"
}
trap on_exit EXIT

# A killed runner must not look like a finished one.
#
# \`$?\` inside an EXIT trap reports the last completed command, NOT the signal.
# When systemd SIGTERMs the whole cgroup, the EXIT trap still runs and records
# \`code=0\` — so deriveOutcome takes the exit-0 success branch and tells the
# operator "Updated X → Y. The app is back online." while npm never ran and
# the deployment is unchanged. Catching the signal makes the recorded code
# truthful; 143/130 are the conventional 128+signal values.
on_signal() {
  SIG=$1
  echo "[FATAL] KILLED: runner received SIG$SIG before finishing."
  echo "[FATAL] Nothing was installed by this run. If the app is down, recover with:"
  echo "[FATAL]   cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}./node_modules/.bin/pm2 start ecosystem.config.cjs --update-env"
  echo "[FATAL] A systemd-supervised pm2 can do this when 'pm2 update' recycles the daemon."
  exit $2
}
trap 'on_signal TERM 143' TERM
trap 'on_signal INT 130' INT
trap 'on_signal HUP 129' HUP

# ---------------------------------------------------------------------------
# 1. Pre-flight: skip the whole cycle if there's nothing to install.
# ---------------------------------------------------------------------------
# Without this, clicking "Update" on an already-current instance triggers a
# full stop/install/start cycle and a downtime window for no reason.
echo "[STEP] Checking npm registry for the '$TAG' channel version"
LATEST=$(npm view "@selvajs/selva@$TAG" version --silent 2>/dev/null || echo "")
if [ -z "$LATEST" ]; then
  echo "[WARN] Could not query npm registry — proceeding with update attempt anyway"
elif [ -n "$BEFORE" ] && [ "$LATEST" = "$BEFORE" ]; then
  echo "[INFO] Already on the '$TAG' channel version ($BEFORE)"
  echo "[DONE] Nothing to do"
  exit 0
else
  # May be a forward update OR a revert (target older than installed) — either
  # way the installed version differs from what this channel publishes.
  echo "[INFO] Target ($TAG): $BEFORE → $LATEST"
fi

# ---------------------------------------------------------------------------
# 1b. Node engine pre-flight — BEFORE any downtime.
# ---------------------------------------------------------------------------
# npm only treats an engine mismatch as fatal under engine-strict=true, which
# no deployment sets. So a release requiring a newer Node installs
# "successfully", pm2 starts, and /api/health returns 200 (it touches nothing
# Node-version specific) — a false green that skips rollback entirely. Warn
# here so a CLI-driven run sees it too; the admin UI blocks earlier.
REQUIRED_NODE=$(npm view "@selvajs/selva@$TAG" engines.node --silent 2>/dev/null | tr -d '"' | tr -d "'")
RUNNING_NODE=$(node -p 'process.versions.node' 2>/dev/null)
if [ -n "$REQUIRED_NODE" ] && [ -n "$RUNNING_NODE" ]; then
  # Compare majors only — the ranges we publish are all \`>=X\` forms.
  REQ_MAJOR=$(echo "$REQUIRED_NODE" | grep -o '[0-9]\\+' | head -1)
  RUN_MAJOR=$(echo "$RUNNING_NODE" | cut -d. -f1)
  if [ -n "$REQ_MAJOR" ] && [ "$RUN_MAJOR" -lt "$REQ_MAJOR" ] 2>/dev/null; then
    echo "[WARN] ENGINE_MISMATCH: @selvajs/selva@$LATEST requires Node $REQUIRED_NODE but this host runs v$RUNNING_NODE"
    echo "[WARN] npm will install it anyway (engine-strict is off) and the health probe will pass,"
    echo "[WARN] but routes using newer Node APIs will fail at request time. Upgrade Node on this host."
  fi
fi

# ---------------------------------------------------------------------------
# 1c. Data format pre-flight — BEFORE any downtime.
# ---------------------------------------------------------------------------
# A release with a lower data format than the installed one cannot read what
# this deployment has already stored (dataFormat.server.ts). It would boot, fail
# its health check and roll back: two outages for nothing. Installed by hand it
# leaves stored Compute API keys unreadable. A release that declares no format
# is format 1. Skipped when the registry gave no answer: the target is unknown.
INSTALLED_FORMAT=$(node -p "require('./node_modules/@selvajs/selva/package.json').selva?.dataFormat ?? 1" 2>/dev/null)
case "$INSTALLED_FORMAT" in ''|*[!0-9]*) INSTALLED_FORMAT=1 ;; esac
if [ -n "$LATEST" ] && TARGET_FORMAT=$(npm view "@selvajs/selva@$TAG" selva.dataFormat --silent 2>/dev/null); then
  TARGET_FORMAT=$(echo "$TARGET_FORMAT" | tr -d '"' | tr -d "'" | tr -d '[:space:]')
  case "$TARGET_FORMAT" in ''|*[!0-9]*) TARGET_FORMAT=1 ;; esac
  if [ "$TARGET_FORMAT" -lt "$INSTALLED_FORMAT" ]; then
    echo "[FATAL] DATA_FORMAT: @selvajs/selva@$LATEST reads data format $TARGET_FORMAT, but this deployment is on format $INSTALLED_FORMAT."
    echo "[FATAL] It could not read what the installed version has stored, such as Compute API keys."
    echo "[FATAL] Aborting WITHOUT stopping the app — it is still running."
    echo "[FATAL] To go back anyway: docs/self-hosting/deployment/admin.md, 'Going back to an older release'."
    exit 10
  fi
fi

# ---------------------------------------------------------------------------
# 2. Resync PM2 daemon if its in-memory version drifted from the CLI on disk.
# ---------------------------------------------------------------------------
# After a global pm2 upgrade the daemon keeps running its original version
# while the CLI moves forward. Process commands then talk to a stale daemon
# and the symptom is "stop works, start never lands". \`pm2 update\` dumps
# processes, kills the daemon, respawns on the current CLI, restores the
# dump. Doing it before we touch anything keeps the rest of the script
# talking to a coherent daemon.
echo "[STEP] Checking PM2 daemon/CLI version sync"
PING_OUT=$("$PM2" ping 2>&1)
if echo "$PING_OUT" | grep -q "out-of-date"; then
  # pm2 prints both versions alongside the warning. Which is newer decides
  # whether \`pm2 update\` can help — see the direction check below.
  DAEMON_V=$(echo "$PING_OUT" | sed -e 's/\\x1b\\[[0-9;]*m//g' \\
    | grep -i "In memory PM2 version" | grep -o '[0-9]\\+\\.[0-9]\\+\\.[0-9]\\+' | head -1)
  LOCAL_V=$(echo "$PING_OUT" | sed -e 's/\\x1b\\[[0-9;]*m//g' \\
    | grep -i "Local PM2 version" | grep -o '[0-9]\\+\\.[0-9]\\+\\.[0-9]\\+' | head -1)
  DAEMON_MAJOR=\${DAEMON_V%%.*}
  LOCAL_MAJOR=\${LOCAL_V%%.*}

  # A daemon NEWER than the deployment-local CLI means a foreign global pm2 owns
  # it. \`pm2 update\` would DOWNGRADE the daemon and feed it a dump it can't read,
  # losing the process table — selva-compute never gets re-registered. That is an
  # operator problem, not something this script can repair, so stop before we
  # take the app down.
  if [ -n "$DAEMON_MAJOR" ] && [ -n "$LOCAL_MAJOR" ] && [ "$DAEMON_MAJOR" -gt "$LOCAL_MAJOR" ] 2>/dev/null; then
    echo "[FATAL] PM2_SKEW: the running daemon (v$DAEMON_V) is NEWER than this deployment's pm2 (v$LOCAL_V)."
    echo "[FATAL] A global pm2 owns the daemon. Running 'pm2 update' would downgrade it and drop"
    echo "[FATAL] the process table. Resolve manually before updating:"
    echo "[FATAL]   which -a pm2 && pm2 -v && pm2 ping"
    echo "[FATAL] Aborting WITHOUT stopping the app — it is still running."
    exit 8
  fi

  if pm2_under_systemd; then
    echo "[FATAL] SYSTEMD_PM2: this deployment's PM2 is supervised by systemd, and the daemon"
    echo "[FATAL] needs a resync. Running 'pm2 update' here would restart the systemd unit and"
    echo "[FATAL] kill this runner mid-update. Resync manually from a shell, then retry:"
    echo "[FATAL]   cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}./node_modules/.bin/pm2 update"
    echo "[FATAL] Aborting WITHOUT stopping the app — it is still running."
    exit 9
  fi

  echo "[STEP] PM2 daemon is out-of-date — running 'pm2 update' to resync"
  if ! "$PM2" update; then
    echo "[FATAL] pm2 update failed — aborting before stopping the running app"
    exit 1
  fi
  echo "[INFO] PM2 daemon resynced"
fi

# ---------------------------------------------------------------------------
# 2b. This install must own the pm2 app it is about to stop.
# ---------------------------------------------------------------------------
# With two installs under one daemon and one name, the stop below takes the
# OTHER install down while this one keeps serving, and npm then rewrites build/
# under it.
OWNER=$(app_dir)
OWNER_REAL=
if [ -n "$OWNER" ]; then
  OWNER_REAL=$(cd "$OWNER" 2>/dev/null && pwd -P)
fi
if [ -n "$OWNER" ] && [ -n "$HERE" ] && [ "\${OWNER_REAL:-$OWNER}" != "$HERE" ]; then
  # Renaming is only the fix when both installs share this daemon. When this one runs
  # under its own PM2_HOME, a new name passes this check and starts a second copy here,
  # next to the real one: naming the daemon lets the operator tell the two cases apart.
  echo "[FATAL] PM2_NAME_TAKEN: pm2's '$APP' runs from $OWNER, not from this install ($HERE)."
  echo "[FATAL] Asked the pm2 daemon at PM2_HOME=\${PM2_HOME:-$HOME/.pm2}."
  echo "[FATAL] If this install runs under its own PM2_HOME, that is the wrong daemon: start the"
  echo "[FATAL] app with PM2_HOME set, so the update inherits it. Do NOT rename the app."
  echo "[FATAL] If both installs share this daemon, give this install its own 'name' in"
  echo "[FATAL] $ECOSYSTEM, then from a shell: cd $HERE && \${WITH_PM2_HOME}npx selva start"
  echo "[FATAL] Aborting WITHOUT stopping the app — it is still running."
  exit 11
fi

# ---------------------------------------------------------------------------
# 2c. The release must be downloadable — BEFORE any downtime.
# ---------------------------------------------------------------------------
# npm lists a fresh version, dist-tag included, minutes before it serves the
# tarball, which 404s until then. Fetching both tarballs into the npm cache here
# waits that out with the app still running, and the install below reuses them.
if [ -n "$LATEST" ]; then
  echo "[STEP] Waiting for npm to serve the '$TAG' release files"
  FETCHED=
  for i in $(seq 1 10); do
    if npm cache add "@selvajs/cli@$TAG" "@selvajs/selva@$TAG" >/dev/null 2>&1; then
      FETCHED=1
      break
    fi
    sleep 30
  done
  if [ -z "$FETCHED" ]; then
    echo "[FATAL] NOT_DOWNLOADABLE: npm lists @selvajs/selva@$LATEST but has not served its files after 5 minutes."
    echo "[FATAL] A release just published can take a few minutes to become downloadable. Retry the update shortly."
    echo "[FATAL] Aborting WITHOUT stopping the app — it is still running."
    exit 13
  fi
fi

# ---------------------------------------------------------------------------
# 3. Stop the app BEFORE npm rewrites build/.
# ---------------------------------------------------------------------------
# SvelteKit's node adapter lazy-imports chunks from build/server/chunks/ on
# every request. Letting npm rewrite build/ while the old process still
# serves traffic means in-flight requests hit ERR_MODULE_NOT_FOUND for chunks
# whose hash just changed under their feet. Stopping first is a brief
# downtime window (~1-2s longer than restart-in-place) for a much smaller
# blast radius.
#
# This is also where the SSE connection to the frontend dies — selva-compute
# IS the SSE server. From here on, the user sees output via the log-file
# polling fallback in the admin UI, not over SSE.
echo "[STEP] Stopping $APP"
if ! "$PM2" stop "$APP"; then
  echo "[WARN] pm2 stop failed — $APP may not be running yet. Continuing."
fi

# pm2 stop returns before the process is actually gone. Everything below —
# npm rewriting build/, then the restart — must happen outside the drain window.
wait_until_stopped

# ---------------------------------------------------------------------------
# 3b. Nothing may answer the port once the app is stopped.
# ---------------------------------------------------------------------------
# A process this pm2 does not run (another pm2 daemon, a systemd unit, a shell)
# survives the stop above, and so does one that outlived its kill timeout. Either
# would keep rendering pages that name the old build's files after npm has
# replaced them, and would answer the health probe below, so the update would
# report success with nothing restarted.
SURVIVOR=
for i in $(seq 1 5); do
  SURVIVOR=$(serving_instance)
  if [ -z "$SURVIVOR" ]; then
    break
  fi
  sleep 1
done
if [ -n "$SURVIVOR" ]; then
  echo "[FATAL] NOT_STOPPED: something still answers on port $PORT after 'pm2 stop $APP'."
  echo "[FATAL] Either this install's pm2 does not run that process, or it did not exit."
  echo "[FATAL] Nothing was installed. Find what holds the port, stop it there, then start the app from this install:"
  echo "[FATAL]   ss -ltnp | grep ':$PORT '"
  echo "[FATAL]   cd $HERE && \${WITH_PM2_HOME}npx selva start"
  exit 12
fi

# ---------------------------------------------------------------------------
# 4. Run npm update.
# ---------------------------------------------------------------------------
echo "[STEP] Updating @selvajs/* packages"
if ! ${npmCommand}; then
  echo "[FATAL] npm update failed — EXIT trap will restart the previous build"
  exit 1
fi

AFTER=$(node -e "try{console.log(require('./node_modules/@selvajs/selva/package.json').version)}catch(e){}" 2>/dev/null)
echo "[INFO] New @selvajs/selva: \${AFTER:-unknown}"

if [ -n "$BEFORE" ] && [ "$BEFORE" = "$AFTER" ]; then
  echo "[WARN] No version change ($BEFORE). Your npm cache may be stale."
  echo "[WARN] Recover with:"
  echo "[WARN]   npm cache clean --force"
  echo "[WARN]   rm -rf node_modules package-lock.json"
  echo "[WARN]   npm install --prefer-online"
fi

# ---------------------------------------------------------------------------
# 4b. Move pm2 onto the version the new CLI pins.
# ---------------------------------------------------------------------------
# Only \`selva migrate\` rewrites package.json, so without this a release that
# bumps pm2 needs a manual migrate on every host. The pin is read from the CLI
# just installed: its devDependencies.pm2 is what a fresh scaffold gets. The
# app is stopped, so swapping the daemon here adds no downtime. A failure
# leaves the old pm2 running the app: warn, never abort. A rollback below
# keeps the new pm2: reinstalling the old one would leave the daemon newer
# than the CLI, the one skew \`pm2 update\` cannot repair.
PM2_DECLARED=$(node -p "require('./package.json').dependencies?.pm2 ?? ''" 2>/dev/null)
PM2_PIN=$(node -p "require('./node_modules/@selvajs/cli/package.json').devDependencies?.pm2 ?? ''" 2>/dev/null)
# A downgrade can pin an older pm2. Installing it leaves the daemon newer than the
# CLI, the one skew \`pm2 update\` cannot repair (step 2): keep the newer pm2.
PM2_PIN_OLDER=$(node -e "
  const v = (s) => (/[0-9]+[.][0-9]+[.][0-9]+/.exec(s) ?? ['0.0.0'])[0].split('.').map(Number);
  const [pin, declared] = [v(process.argv[1]), v(process.argv[2])];
  const d = pin.map((n, i) => n - declared[i]).find((n) => n !== 0) ?? 0;
  process.stdout.write(d < 0 ? 'yes' : '');
" "$PM2_PIN" "$PM2_DECLARED" 2>/dev/null)
if [ -n "$PM2_PIN_OLDER" ]; then
  echo "[INFO] Keeping pm2 $PM2_DECLARED: this release pins the older $PM2_PIN"
elif [ -n "$PM2_PIN" ] && [ "$PM2_PIN" != "$PM2_DECLARED" ]; then
  echo "[STEP] Moving pm2 \${PM2_DECLARED:-(none)} → $PM2_PIN, the version this release pins"
  if npm install --save --save-exact --prefer-online "pm2@$PM2_PIN"; then
    if pm2_under_systemd; then
      echo "[WARN] PM2_RESYNC_NEEDED: pm2 is now $PM2_PIN, but its daemon still runs the old version."
      echo "[WARN] Swapping it here would restart the systemd unit and kill this runner. From a shell:"
      echo "[WARN]   cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}npx pm2 update && \${WITH_PM2_HOME}npx pm2 list"
      echo "[WARN] Let it finish: interrupting it leaves $APP unregistered."
    elif ! "$PM2" update; then
      echo "[WARN] PM2_RESYNC_NEEDED: 'pm2 update' failed — the daemon still runs the old pm2."
      echo "[WARN]   cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}npx pm2 update && \${WITH_PM2_HOME}npx pm2 list"
    fi
  else
    echo "[WARN] PM2_PIN_FAILED: could not install pm2@$PM2_PIN — the previous pm2 still runs the app."
    echo "[WARN] Retry from a shell: cd $(dirname "$ECOSYSTEM") && \${WITH_PM2_HOME}npx selva migrate"
  fi
fi

# ---------------------------------------------------------------------------
# 5. Start selva-compute with the new build.
# ---------------------------------------------------------------------------
# Start from ecosystem.config.cjs, NOT \`pm2 start selva-compute\` — the latter
# requires selva-compute to already be in pm2's in-memory process list, which
# a \`pm2 update\` (step 2) isn't guaranteed to preserve.
echo "[STEP] Starting $APP with new build"
if ! start_app; then
  echo "[FATAL] pm2 start failed — investigate with \\\`\${WITH_PM2_HOME}npx pm2 logs $APP\\\`"
  exit 2
fi

# ---------------------------------------------------------------------------
# 6. Health probe the new process.
# ---------------------------------------------------------------------------
echo "[STEP] Health-probing the new process on port $PORT"
# mktemp for the same reason as the runner itself: /tmp is shared. Without one
# the probe still runs; only the rollback loses the body it names the cause from.
HEALTH_BODY=$(mktemp "\${TMPDIR:-/tmp}/selva-health.XXXXXXXX") || HEALTH_BODY=
HEALTHY=0
for i in $(seq 1 15); do
  sleep 2
  CODE=$(curl -sS -o "\${HEALTH_BODY:-/dev/null}" -w "%{http_code}" --max-time 5 "http://localhost:$PORT/api/health" 2>/dev/null || echo "000")
  if [ "$CODE" = "200" ]; then
    HEALTHY=1
    echo "[INFO] Health probe passed after \${i} attempt(s)"
    [ -n "$HEALTH_BODY" ] && rm -f "$HEALTH_BODY"
    break
  fi
  echo "[INFO] Probe attempt $i/15: HTTP $CODE — retrying"
done

if [ "$HEALTHY" = "1" ]; then
  echo "[DONE] Update complete"
  exit 0
fi

# ---------------------------------------------------------------------------
# 7. Rollback path.
# ---------------------------------------------------------------------------
echo "[FATAL] New process failed health check after 30s"
if [ -s "$HEALTH_BODY" ]; then
  BODY=$(cat "$HEALTH_BODY")
  echo "[FATAL] Last response body:"
  echo "$BODY"

  # Name the cause before rolling back. /api/health reports WHY it is degraded
  # in a structured body, but a rollback that only prints raw JSON reads to an
  # operator as "the update just failed" — they retry, hit the identical
  # failure, and never learn the database is the thing that needs attention.
  # Each branch below emits a stable marker deriveOutcome keys on.
  # Match on the keys unique to each report rather than a bare \`"ok":false\`,
  # which appears in whichever sub-report failed and would misattribute one
  # cause to the other. \`expected\` only ever appears in schemaVersion;
  # \`plaintextFound\`/\`failures\` only in atRestSecrets.
  if echo "$BODY" | grep -q '"expected":'; then
    EXPECTED=$(echo "$BODY" | grep -o '"expected":"[^"]*"' | head -1 | cut -d'"' -f4)
    ACTUAL=$(echo "$BODY" | grep -o '"actual":"[^"]*"' | head -1 | cut -d'"' -f4)
    echo "[FATAL] SCHEMA_SKEW: @selvajs/selva@\${AFTER:-$LATEST} expects database migration head \${EXPECTED:-(unknown)},"
    echo "[FATAL] but this database is at \${ACTUAL:-(unavailable)}. The new version is fine — its migrations"
    echo "[FATAL] were never applied. Retrying the update WILL fail again in exactly the same way."
    echo "[FATAL] The update does not apply migrations itself: they are not reversible, so an"
    echo "[FATAL] auto-migrate followed by a rollback would leave code and database on different heads."
    echo "[FATAL] Apply them yourself, then re-run the update:"
    echo "[FATAL]   cd $(dirname "$ECOSYSTEM")"
    echo "[FATAL]   npm install --prefer-online @selvajs/supabase-provider@$TAG"
    echo "[FATAL]   npx selva-supabase"
    echo "[FATAL]   npx supabase db push --linked"
    echo "[FATAL] The provider install is not optional: the migration SQL ships inside that"
    echo "[FATAL] package, and the update only moves @selvajs/cli and @selvajs/selva — so a sync"
    echo "[FATAL] without it copies 0 files and the push reports 'up to date' having done nothing."
    echo "[FATAL] If db push asks for credentials, see docs/self-hosting/providers/supabase.md"
    echo "[FATAL] — it needs a Supabase ACCOUNT credential (supabase login, or SUPABASE_ACCESS_TOKEN),"
    echo "[FATAL] which is not any of the three keys in .env."
  elif echo "$BODY" | grep -qE '"plaintextFound":true|"failures":\\[[^]]'; then
    echo "[FATAL] AT_REST_SECRETS: stored compute server API keys could not be decrypted under the"
    echo "[FATAL] current SELVA_AT_REST_KEY. This is a configuration problem on this host, not a"
    echo "[FATAL] fault in the new version — retrying the update will fail the same way."
    echo "[FATAL] Re-enter the affected keys at /admin/compute, or restore the original"
    echo "[FATAL] SELVA_AT_REST_KEY, then re-run the update."
  else
    echo "[FATAL] The health endpoint did not report a known cause. Inspect the body above and"
    echo "[FATAL] \\\`\${WITH_PM2_HOME}npx pm2 logs $APP\\\` for what the new version failed on."
  fi

  rm -f "$HEALTH_BODY"
fi

if [ -z "$BEFORE" ]; then
  echo "[FATAL] No prior version recorded — cannot roll back automatically."
  echo "[FATAL] EXIT trap will attempt to restart the current build anyway."
  exit 3
fi

# The failed version has already booted, so it may have rewritten stored data in
# a format $BEFORE cannot read. Rolling back is still the better outcome; say so.
AFTER_FORMAT=$(node -p "require('./node_modules/@selvajs/selva/package.json').selva?.dataFormat ?? 1" 2>/dev/null)
case "$AFTER_FORMAT" in ''|*[!0-9]*) AFTER_FORMAT=1 ;; esac
if [ "$AFTER_FORMAT" -gt "$INSTALLED_FORMAT" ]; then
  echo "[WARN] DATA_FORMAT_ROLLBACK: the failed version stores data format $AFTER_FORMAT; $BEFORE reads format $INSTALLED_FORMAT."
  echo "[WARN] If Compute API keys fail to load after this rollback, re-enter them at /admin/compute."
fi

echo "[STEP] Rolling back @selvajs/selva to $BEFORE"
"$PM2" stop "$APP" >/dev/null 2>&1 || true
wait_until_stopped >/dev/null 2>&1
# Restore @selvajs/cli alongside the runtime: the forward step installs both at
# the channel tag, so reverting only the runtime leaves a version pair that was
# never released together.
if ! npm install --save "@selvajs/cli@$BEFORE" "@selvajs/selva@$BEFORE"; then
  echo "[FATAL] Rollback npm install failed — EXIT trap will retry restart."
  exit 4
fi

start_app || true
sleep 3
ROLLBACK_CODE=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 5 "http://localhost:$PORT/api/health" 2>/dev/null || echo "000")
if [ "$ROLLBACK_CODE" = "200" ]; then
  echo "[DONE] Rolled back to $BEFORE — previous version is online"
  exit 5
fi

echo "[FATAL] Rollback restart also failed health check (HTTP $ROLLBACK_CODE)"
echo "[FATAL] Manual recovery required. Check: \${WITH_PM2_HOME}npx pm2 logs $APP"
exit 6
`;
}

// Selva self-updates as a CLI-scaffolded npm deployment: the deployment dir
// holds a package.json that depends on @selvajs/selva, and update means
// `npm install @selvajs/*@<tag>` + pm2 restart. Deployment-dir detection
// (cwd-upward probe, `INSTALL_DIR` override) lives in `selfUpdate.server.ts`,
// shared with the outcome reconciler and the log path.
export type UpdatePlan = { cwd: string; args: string[] };

// Only the CLI and the runtime move. Provider code is bundled into
// @selvajs/selva; @selvajs/supabase-provider carries just the migration SQL,
// which the operator installs and pushes before updating.
//
// `npm install` pins to the channel's dist-tag rather than using `npm
// update`, because `update` only ever moves FORWARD within the installed
// semver range — it can't switch dist-tags or DOWNGRADE. Pinning to @latest /
// @beta makes one command serve every transition: forward stable bumps,
// beta→newer-beta, and the revert case (beta→stable lands on an older version).
//
// --save persists the resolved version into package.json so the next plain
// install is reproducible; --prefer-online forces npm to revalidate cached
// packuments against the registry — without it, npm's packument cache (5+
// min TTL) can silently no-op right after publish.
export function npmInstallArgs(channel: ReleaseChannel): string[] {
	const tag = channelTag(channel);
	return ['install', '--save', '--prefer-online', `@selvajs/cli@${tag}`, `@selvajs/selva@${tag}`];
}

/**
 * The runner's whole environment. An allowlist, not `process.env`: the runner ends in
 * `pm2 start --update-env`, which would store this process's env, `.env` values
 * included, on the app. Node's `--env-file` never overrides a set variable, so later
 * `.env` edits would stop taking effect.
 *
 * PM2_HOME picks the pm2 daemon. Dropping it sends every pm2 call to `~/.pm2`, which
 * on a host with one daemon per install belongs to another install.
 *
 * npm's registry, proxy and CA settings go under a prefix the runner strips before
 * any pm2 call and hands to npm alone. Without them the update installs from the
 * public registry what the admin page checked against a mirror.
 */
export function runnerEnv(
	installDir: string,
	source: Record<string, string | undefined> = env
): Record<string, string | undefined> {
	const npmNetwork = Object.entries(source)
		.filter(([key, value]) => value && NPM_NETWORK_KEY.test(key))
		.map(([key, value]) => [`SELVA_NPM_ENV_${key}`, value]);
	return {
		// The deployment-local pm2 first, so daemon and CLI stay on one version.
		PATH: `${join(installDir, 'node_modules', '.bin')}:${source.PATH ?? ''}`,
		HOME: source.HOME,
		INSTALL_DIR: installDir,
		...(source.PM2_HOME ? { PM2_HOME: source.PM2_HOME } : {}),
		...Object.fromEntries(npmNetwork)
	};
}

// Only these: the app's env can hold npm_config_* from `npm start` (prefix, cache,
// user agent), which would redirect the install.
const NPM_NETWORK_KEY =
	/^(npm_config_(registry|proxy|https_proxy|noproxy|cafile|strict_ssl)|https?_proxy|no_proxy|node_extra_ca_certs)$/i;

export function detectUpdatePlan(
	env: Record<string, string | undefined>,
	channel: ReleaseChannel
): UpdatePlan | null {
	const dir = findDeploymentDir(env);
	return dir ? { cwd: dir, args: npmInstallArgs(channel) } : null;
}
