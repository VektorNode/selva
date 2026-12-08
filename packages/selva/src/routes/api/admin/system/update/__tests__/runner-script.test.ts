/**
 * Contract tests for the generated update runner.
 *
 * The runner is bash emitted from a TS template string and executed detached on
 * a customer's server — nothing type-checks it, and the process that launches it
 * is killed mid-update, so a syntax error or a renamed log line surfaces as a
 * dark site rather than a failing build.
 *
 * Two contracts are pinned here:
 *   1. The emitted script parses (`bash -n`) and quotes its interpolations.
 *   2. Every log line and exit code the runner produces is one `deriveOutcome`
 *      classifies as intended. Fixtures are cut from the REAL generated script,
 *      not hand-written — hand-written logs are what let the runner's
 *      "Already on the '<channel>' channel version" rewrite drift away from the
 *      matcher without a test noticing.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
	buildNpmRunnerScript,
	buildLauncher,
	npmInstallArgs,
	runnerEnv,
	shellQuote
} from '#lib/server/updateRunner.server.js';
import { deriveOutcome, TIMED_OUT } from '#lib/update-outcome.js';

const ECOSYSTEM = '/srv/selva/ecosystem.config.cjs';

function runner(versionBefore: string | undefined = '4.2.0', tag = 'latest'): string {
	return buildNpmRunnerScript(
		npmInstallArgs(tag === 'beta' ? 'beta' : 'stable'),
		versionBefore,
		ECOSYSTEM,
		tag
	);
}

/**
 * On Windows, `bash` on PATH is System32's WSL launcher, which shadows Git Bash
 * and fails with ENOENT when the installed distro has no /bin/bash — a machine
 * detail that says nothing about the script. Prefer a real bash; fall back to
 * PATH so Linux CI is unaffected.
 */
function resolveBash(): string | null {
	if (process.platform !== 'win32') return 'bash';
	const candidates = [
		join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'),
		join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Git', 'bin', 'bash.exe'),
		join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe')
	];
	const git = candidates.find((p) => existsSync(p));
	if (git) return git;
	try {
		execFileSync('bash', ['-c', 'exit 0'], { stdio: 'pipe' });
		return 'bash';
	} catch {
		return null;
	}
}

const BASH = resolveBash();

/**
 * `bash -n` parses without executing — catches unterminated blocks, broken
 * heredocs, and quoting damage, which is what editing a template string breaks.
 *
 * It does NOT catch an unclosed `[`: test is a command, not syntax, so
 * `if [ "$X" = "1" ; then` parses clean and only fails at runtime. `assertTestBrackets`
 * covers that class; shellcheck would subsume both but isn't a repo dependency.
 */
function assertParses(script: string) {
	const dir = mkdtempSync(join(tmpdir(), 'selva-runner-'));
	const file = join(dir, 'script.sh');
	try {
		writeFileSync(file, script);
		execFileSync(BASH!, ['-n', file], { stdio: 'pipe' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

// Reported as skipped rather than passing vacuously — a green tick with no bash
// behind it is how this check would rot unnoticed.
const itParses = it.skipIf(!BASH);

/**
 * Every `[` opening a test must be closed by a matching `]` on the same line.
 * `bash -n` is blind to this — an unclosed bracket is a runtime failure, and in
 * the rollback path a runtime failure means the app stays down.
 */
function assertTestBrackets(script: string) {
	script.split('\n').forEach((line, i) => {
		const code = line.replace(/#.*$/, '');
		const opens = (code.match(/(?:^|\s)\[{1,2}(?=\s)/g) ?? []).length;
		const closes = (code.match(/(?:^|\s)\]{1,2}(?=\s|;|$)/g) ?? []).length;
		if (opens !== closes) {
			throw new Error(`Unbalanced test brackets at line ${i + 1}: ${line.trim()}`);
		}
	});
}

/**
 * Pull a literal log line out of the generated script by its marker, resolving
 * the shell quoting back to what the runner actually prints. Fails loudly if
 * the marker is gone — that IS the drift signal.
 */
function emittedLine(script: string, needle: string): string {
	const line = script
		.split('\n')
		.map((l) => l.trim())
		.find((l) => l.startsWith('echo ') && l.includes(needle));
	if (!line) throw new Error(`Runner no longer emits a line containing ${JSON.stringify(needle)}`);
	return line
		.replace(/^echo\s+/, '')
		.replace(/^"|"$/g, '')
		.replace(/\\`/g, '`')
		.replace(/\\\$/g, '$');
}

describe('generated runner script', () => {
	itParses('parses as valid bash', () => {
		assertParses(runner());
	});

	it('closes every test bracket — bash -n cannot see this', () => {
		assertTestBrackets(runner());
		assertTestBrackets(runner(undefined));
	});

	itParses('parses with no prior version (the rollback-impossible path)', () => {
		assertParses(runner(undefined));
	});

	itParses('parses once wrapped in the launcher heredoc', () => {
		assertParses(buildLauncher(runner(), '/srv/selva/selva-update.log', ['[INFO] starting']));
	});

	it('writes the runner to a file it created, never to a fixed /tmp name', () => {
		// A fixed name lets another local account plant the file first: the write
		// fails, and the launcher would run the planted script as the app user.
		const launcher = buildLauncher(runner(), '/srv/selva/selva-update.log');
		expect(launcher).toMatch(/RUNNER=\$\(mktemp [^)]*XXXXXXXX"\) \|\|/);
		expect(launcher).not.toMatch(/RUNNER=\/tmp\//);
		expect(launcher).toMatch(/__SELVA_RUNNER_EOF__' \|\| \{[^}]*exit 1/);
	});

	it('orphans the runner before it runs, so pm2 cannot kill it with the app', () => {
		// pm2 7 lists the app's descendants at `pm2 stop` and SIGKILLs the survivors
		// after its kill timeout. A runner forked straight from the launcher is still
		// on that list while the launcher lives: seen on a staging host, where the
		// update died after the stop and left the app down.
		const launcher = buildLauncher('echo runner-body', '/srv/selva/selva-update.log');
		// Forked from a subshell that exits at once...
		expect(launcher).toContain(
			'RUNNER_PID=$( (SELVA_RUNNER_SPAWNER=$BASHPID setsid bash "$RUNNER" </dev/null'
		);
		expect(launcher).toContain('& echo $!) )');
		// ...and the runner's own lines start only after that subshell is gone.
		const waitsAt = launcher.indexOf('kill -0 "$SELVA_RUNNER_SPAWNER"');
		expect(waitsAt).toBeGreaterThan(-1);
		expect(waitsAt).toBeLessThan(launcher.indexOf('echo runner-body'));
	});

	itParses('survives a deployment path containing a single quote', () => {
		const script = buildNpmRunnerScript(
			npmInstallArgs('stable'),
			'4.2.0',
			"/srv/o'brien/ecosystem.config.cjs",
			'latest'
		);
		assertParses(script);
		expect(script).toContain(shellQuote("/srv/o'brien/ecosystem.config.cjs"));
	});

	it('installs cli and runtime together at the channel tag', () => {
		expect(npmInstallArgs('stable')).toEqual([
			'install',
			'--save',
			'--prefer-online',
			'@selvajs/cli@latest',
			'@selvajs/selva@latest'
		]);
		expect(npmInstallArgs('beta')).toContain('@selvajs/selva@beta');
	});

	it('rolls back cli and runtime together — a split pair was never released', () => {
		const script = runner();
		const rollback = script.slice(script.indexOf('Rolling back'));
		expect(rollback).toContain('"@selvajs/selva@$BEFORE"');
		expect(rollback).toContain('"@selvajs/cli@$BEFORE"');
	});

	it('always prints the [EXIT] marker the reconciler greps for', () => {
		expect(runner()).toContain('echo "[EXIT] code=$CODE"');
	});

	it('runs the Node engine pre-flight BEFORE stopping the app (issue #176)', () => {
		const script = runner();
		const warn = script.indexOf('ENGINE_MISMATCH');
		const stop = script.indexOf('Stopping $APP');
		expect(warn).toBeGreaterThan(-1);
		// A warning after the stop would arrive once downtime had already started.
		expect(warn).toBeLessThan(stop);
	});

	it('waits for the release files to download before stopping the app', () => {
		const script = runner();
		const fetch = script.indexOf('npm cache add "@selvajs/cli@$TAG" "@selvajs/selva@$TAG"');
		expect(fetch).toBeGreaterThan(-1);
		expect(fetch).toBeLessThan(script.indexOf('[STEP] Stopping'));
	});

	it('refuses a target that cannot read the stored data before stopping the app', () => {
		const script = runner();
		const refuse = script.indexOf('DATA_FORMAT:');
		const stop = script.indexOf('Stopping $APP');
		expect(refuse).toBeGreaterThan(-1);
		expect(refuse).toBeLessThan(stop);
		expect(script.slice(refuse, stop)).toContain('exit 10');
	});

	it('aborts on pm2 skew before stopping the app (issue #118)', () => {
		const script = runner();
		const skew = script.indexOf('PM2_SKEW');
		const stop = script.indexOf('Stopping $APP');
		expect(skew).toBeGreaterThan(-1);
		expect(skew).toBeLessThan(stop);
		// The abort must leave the app running — it exits before `pm2 stop`.
		expect(script.slice(skew, stop)).toContain('exit 8');
	});

	// A production update went dark on exactly this: `pm2 stop` returns before the
	// process dies, so npm and the restart both ran inside the kill_timeout drain
	// window, where the table entry has a name and an id but no live pid. `pm2
	// start` resolved the name, converted to a restart, found no process, and
	// pm2's table printer crashed on `undefined.pm2_env`. The EXIT trap ran the
	// same command and failed identically.
	it('waits for the drain to finish before npm rewrites build/', () => {
		const script = runner();
		const stop = script.indexOf('Stopping $APP');
		const npm = script.indexOf('Updating @selvajs/* packages');
		const wait = script.indexOf('wait_until_stopped', stop);
		expect(wait).toBeGreaterThan(stop);
		expect(wait).toBeLessThan(npm);
	});

	it('treats only a settled entry as safe to act on', () => {
		expect(runner()).toContain('if [ "$STATUS" != "stopping" ]; then');
	});

	it('drops a stale process entry when start fails, instead of retrying it', () => {
		const script = runner();
		const start = script.slice(script.indexOf('start_app() {'));
		expect(start).toContain('"$PM2" delete "$APP"');
	});

	// The EXIT trap is the last thing standing between a failed update and a dark
	// site. Restarting a still-draining entry is what failed in production, so the
	// trap has to settle it first and be able to drop a stale entry.
	it('recovers through the delete-and-retry path, not a bare start', () => {
		const script = runner();
		const trap = script.slice(script.indexOf('on_exit() {'), script.indexOf('trap on_exit EXIT'));
		expect(trap).toContain('wait_until_stopped');
		expect(trap).toContain('start_app');
		expect(trap).not.toContain('"$PM2" start "$ECOSYSTEM" --update-env');
	});

	// The runner is re-launched via `setsid bash` from a tempfile and inherits
	// whatever PATH the spawning process had. A cron- or shell-triggered update
	// has no node_modules/.bin on PATH, and a bare `pm2` there fails with
	// "command not found" — including inside the EXIT trap.
	it('resolves pm2 explicitly rather than trusting inherited PATH', () => {
		const script = runner();
		expect(script).toContain('PM2="$(dirname "$ECOSYSTEM")/node_modules/.bin/pm2"');
		// Only command positions count. The script also prints `pm2 ...` inside
		// recovery advice aimed at a human, and those strings are not invocations.
		const invocations = script
			.split('\n')
			.map((l) => l.replace(/#.*$/, '').trim())
			.filter((l) => /^(?:if\s+!?\s*)?pm2\s/.test(l));
		expect(invocations).toEqual([]);
	});
});

describe('data format pre-flight, run for real', () => {
	// The pre-flight cut from the generated script, with `node` (the installed
	// format) and `npm view` (the target's) stubbed. `target: null` is a registry
	// that did not answer.
	function preflight(installed: string, target: string | null) {
		const script = runner('4.21.0');
		const fragment = script.slice(
			script.indexOf('INSTALLED_FORMAT=$(node'),
			script.indexOf('# 2. Resync PM2 daemon')
		);
		const dir = mkdtempSync(join(tmpdir(), 'selva-runner-'));
		const file = join(dir, 'preflight.sh');
		try {
			writeFileSync(
				file,
				[
					`node() { echo ${shellQuote(installed)}; }`,
					target === null ? 'npm() { return 1; }' : `npm() { echo ${shellQuote(target)}; }`,
					'LATEST=4.20.0',
					'TAG=latest',
					fragment,
					'echo CONTINUED'
				].join('\n')
			);
			const run = spawnSync(BASH!, [file], { encoding: 'utf8' });
			return { status: run.status, out: run.stdout };
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}

	itParses('refuses a target that declares no format when the deployment is on 2', () => {
		const { status, out } = preflight('2', '');
		expect(status).toBe(10);
		expect(out).toContain('reads data format 1, but this deployment is on format 2');
		expect(out).not.toContain('CONTINUED');
	});

	itParses('lets a target on the same or a later format through', () => {
		expect(preflight('2', '2').out).toContain('CONTINUED');
		expect(preflight('2', '3').out).toContain('CONTINUED');
		expect(preflight('1', '').out).toContain('CONTINUED');
	});

	itParses('does not refuse when the registry gave no answer', () => {
		const { status, out } = preflight('2', null);
		expect(status).toBe(0);
		expect(out).toContain('CONTINUED');
	});
});

describe('runner log lines → deriveOutcome (the drift-prone seam)', () => {
	it('classifies the pre-flight no-op from the line the runner really emits', () => {
		// Cut from the generated script, so a rewrite of this line fails here.
		const line = emittedLine(runner(), 'Already on the');
		const logs = `${line.replace('$TAG', 'latest').replace('$BEFORE', '4.2.0')}\n[DONE] Nothing to do\n`;
		const outcome = deriveOutcome(0, logs);
		expect(outcome.severity).toBe('info');
		expect(outcome.title).toContain('Already up to date');
	});

	it('classifies the beta-channel no-op too — the channel name is interpolated', () => {
		const line = emittedLine(runner('4.2.0-beta.1', 'beta'), 'Already on the');
		const logs = `${line.replace('$TAG', 'beta').replace('$BEFORE', '4.2.0-beta.1')}\n[DONE] Nothing to do\n`;
		expect(deriveOutcome(0, logs).severity).toBe('info');
	});

	it('parses the version transition from the runner’s own Target line', () => {
		const line = emittedLine(runner(), 'Target');
		const logs = `${line.replace('($TAG)', '(latest)').replace('$BEFORE', '4.2.0').replace('$LATEST', '4.2.1')}\n`;
		// Pending: the pre-flight ran but npm has not reported a result yet.
		const outcome = deriveOutcome(1, logs);
		expect(outcome.from).toBe('4.2.0');
		expect(outcome.to).toBe('4.2.1');
	});

	it('prefers what npm actually installed over the pre-flight target', () => {
		const logs =
			'[INFO] Target (latest): 4.2.0 → 4.2.2\n' +
			'[INFO] Current @selvajs/selva: 4.2.0\n' +
			'[INFO] New @selvajs/selva: 4.2.1\n' +
			'[DONE] Update complete\n';
		const outcome = deriveOutcome(0, logs);
		expect(outcome.to).toBe('4.2.1');
	});
});

describe('exit-code contract', () => {
	// Every code the runner can exit with, paired with the log it exits alongside.
	const CASES: Array<{ code: number; logs: string; severity: string; why: string }> = [
		{
			code: 0,
			logs: '[INFO] New @selvajs/selva: 4.2.1\n[DONE] Update complete\n',
			severity: 'success',
			why: 'clean update'
		},
		{
			code: 1,
			logs: '[FATAL] npm update failed — EXIT trap will restart the previous build\n',
			severity: 'critical',
			why: 'npm failed'
		},
		{
			code: 2,
			logs: '[FATAL] pm2 start failed — investigate with `pm2 logs selva-compute`\n',
			severity: 'critical',
			why: 'pm2 start failed'
		},
		{
			code: 3,
			logs: '[FATAL] No prior version recorded — cannot roll back automatically.\n',
			severity: 'critical',
			why: 'no rollback target'
		},
		{
			code: 4,
			logs: '[FATAL] Rollback npm install failed — EXIT trap will retry restart.\n',
			severity: 'critical',
			why: 'rollback install failed'
		},
		{
			code: 5,
			logs: '[DONE] Rolled back to 4.2.0 — previous version is online\n',
			severity: 'warning',
			why: 'safe rollback, app up'
		},
		{
			code: 6,
			logs: '[FATAL] Manual recovery required. Check: pm2 logs selva-compute\n',
			severity: 'critical',
			why: 'rollback also failed'
		},
		{
			code: 8,
			logs: "[FATAL] PM2_SKEW: the running daemon (v6.0.14) is NEWER than this deployment's pm2 (v5.4.3).\n",
			severity: 'warning',
			why: 'pm2 skew abort, app untouched'
		},
		{
			code: 9,
			logs: "[FATAL] SYSTEMD_PM2: this deployment's PM2 is supervised by systemd, and the daemon\n",
			severity: 'warning',
			why: 'systemd guard, app untouched'
		},
		{
			code: 10,
			logs: '[FATAL] DATA_FORMAT: @selvajs/selva@4.20.0 reads data format 1, but this deployment is on format 2.\n',
			severity: 'warning',
			why: 'data format guard, app untouched'
		},
		{
			code: 11,
			logs: "[FATAL] PM2_NAME_TAKEN: pm2's 'selva-compute' runs from /home/selva/selva, not from this install (/home/selva/selva-test).\n",
			severity: 'warning',
			why: 'another install owns the pm2 name, app untouched'
		},
		{
			code: 12,
			logs: "[FATAL] NOT_STOPPED: something still answers on port 3001 after 'pm2 stop selva-compute'.\n",
			severity: 'warning',
			why: 'the app outlived the stop, nothing installed'
		},
		{
			code: 13,
			logs: '[FATAL] NOT_DOWNLOADABLE: npm lists @selvajs/selva@4.21.0 but has not served its files after 5 minutes.\n',
			severity: 'warning',
			why: 'release not downloadable yet, app untouched'
		}
	];

	it.each(CASES)('exit $code ($why) → $severity', ({ code, logs, severity }) => {
		expect(deriveOutcome(code, logs).severity).toBe(severity);
	});

	it('every exit code in the script has a case above', () => {
		const script = runner();
		const codes = new Set([...script.matchAll(/^\s*exit (\d+)/gm)].map((m) => Number(m[1])));
		const covered = new Set(CASES.map((c) => c.code));
		expect([...codes].filter((c) => !covered.has(c))).toEqual([]);
	});

	it('gives every critical case an actionable next step', () => {
		for (const { code, logs } of CASES) {
			const outcome = deriveOutcome(code, logs);
			if (outcome.severity === 'critical') expect(outcome.detail).toBeTruthy();
		}
	});

	it('treats the harness timeout as critical, not a silent success', () => {
		const outcome = deriveOutcome(TIMED_OUT, '[STEP] Updating @selvajs/* packages\n');
		expect(outcome.severity).toBe('critical');
		expect(outcome.title).toContain('15 minutes');
	});

	it('never reports an unrecognised non-zero exit as success', () => {
		expect(deriveOutcome(99, 'something unexpected\n').severity).toBe('critical');
	});
});

describe('a killed runner is never a green success (issue #118)', () => {
	// The verbatim trace from the incident. `$?` inside an EXIT trap reports the
	// last completed command, not the signal — so before the TERM trap existed
	// this ended with `[EXIT] code=0` and classified as a clean update, claiming
	// "Updated 4.6.3 → 4.6.4. The app is back online." while npm never ran.
	const INCIDENT = [
		'[INFO] Current @selvajs/selva: 4.6.3',
		'[INFO] Target (latest): 4.6.3 → 4.6.4',
		"[STEP] PM2 daemon is out-of-date — running 'pm2 update' to resync",
		'[INFO] PM2 daemon resynced',
		'[STEP] Stopping selva-compute',
		"[RECOVER] selva-compute is 'error' — starting from ecosystem.config.cjs"
	].join('\n');

	it('installs TERM/INT/HUP traps so the recorded code reflects the signal', () => {
		const script = runner();
		expect(script).toContain("trap 'on_signal TERM 143' TERM");
		expect(script).toContain("trap 'on_signal INT 130' INT");
		expect(script).toContain("trap 'on_signal HUP 129' HUP");
	});

	it('classifies a SIGTERMed run as critical, not a completed update', () => {
		const logs = `${INCIDENT}\n[FATAL] KILLED: runner received SIGTERM before finishing.\n[EXIT] code=143\n`;
		const outcome = deriveOutcome(143, logs);
		expect(outcome.severity).toBe('critical');
		expect(outcome.title).toMatch(/killed|nothing was installed/i);
		// The old bug: claiming the version moved when it did not.
		expect(outcome.title).not.toMatch(/back online/i);
	});

	it('does not claim a version transition the run never performed', () => {
		const logs = `${INCIDENT}\n[FATAL] KILLED: runner received SIGTERM before finishing.\n[EXIT] code=143\n`;
		expect(deriveOutcome(143, logs).title).not.toContain('4.6.4');
	});

	it('catches a killed run even if the exit code is lost', () => {
		// Belt and braces: the KILLED marker alone is enough to classify.
		const logs = `${INCIDENT}\n[FATAL] KILLED: runner received SIGTERM before finishing.\n`;
		expect(deriveOutcome(0, logs).severity).toBe('critical');
	});

	it('refuses to resync PM2 under systemd instead of being killed by it', () => {
		const script = runner();
		const guard = script.indexOf('SYSTEMD_PM2');
		const update = script.indexOf("running 'pm2 update' to resync");
		expect(guard).toBeGreaterThan(-1);
		// The guard must come before the resync it is protecting against.
		expect(guard).toBeLessThan(update);
		expect(script.slice(guard, update)).toContain('exit 9');
	});
});

describe('a release that bumps pm2 needs no manual migrate', () => {
	const script = runner();
	const install = script.indexOf('# 4. Run npm update.');
	const realign = script.indexOf('# 4b. Move pm2 onto the version the new CLI pins.');
	const start = script.indexOf('# 5. Start selva-compute with the new build.');
	const block = script.slice(realign, start);

	it('moves the pin after the new CLI is installed and before the app starts', () => {
		expect(install).toBeGreaterThan(-1);
		expect(realign).toBeGreaterThan(install);
		expect(start).toBeGreaterThan(realign);
		expect(block).toContain('node_modules/@selvajs/cli/package.json');
		expect(block).toContain('--save-exact');
	});

	it('never swaps the daemon under systemd', () => {
		expect(block.indexOf('pm2_under_systemd')).toBeLessThan(block.indexOf('"$PM2" update'));
		expect(block).toContain('PM2_RESYNC_NEEDED');
	});

	it('does not abort the update when pm2 cannot move', () => {
		expect(block).not.toMatch(/\bexit\b/);
	});

	// Same reason, forward path: a downgrade's CLI pins an older pm2.
	itParses('keeps the installed pm2 when the release pins an older one', () => {
		const snippet = script.slice(
			script.indexOf('PM2_PIN_OLDER=$(node'),
			script.indexOf('if [ -n "$PM2_PIN_OLDER" ]')
		);
		const older = (pin: string, declared: string) =>
			execFileSync(
				BASH!,
				['-c', `PM2_PIN=${pin}; PM2_DECLARED=${declared}\n${snippet}\nprintf %s "$PM2_PIN_OLDER"`],
				{ encoding: 'utf8' }
			);
		expect(older('7.1.2', '7.2.0')).toBe('yes');
		expect(older('7.1.2', '^7.2.0')).toBe('yes');
		expect(older('7.2.0', '7.1.2')).toBe('');
		expect(older('7.2.0', "''")).toBe('');
	});

	it('keeps the new pm2 on rollback — the old one would leave the daemon newer', () => {
		const rollback = script.slice(script.indexOf('# 7. Rollback path.'));
		expect(rollback).not.toContain('pm2@');
	});

	it('reports a pending daemon swap as a warning, not a success', () => {
		const logs =
			`${emittedLine(script, 'PM2_RESYNC_NEEDED: pm2 is now')}\n` +
			'[INFO] New @selvajs/selva: 4.20.0\n[DONE] Update complete\n';
		const outcome = deriveOutcome(0, logs);
		expect(outcome.severity).toBe('warning');
		expect(outcome.detail).toContain('npx pm2 update');
	});

	it('reports a failed pin move as a warning naming the fix', () => {
		const logs =
			`${emittedLine(script, 'PM2_PIN_FAILED')}\n` +
			'[INFO] New @selvajs/selva: 4.20.0\n[DONE] Update complete\n';
		const outcome = deriveOutcome(0, logs);
		expect(outcome.severity).toBe('warning');
		expect(outcome.detail).toContain('npx selva migrate');
	});
});

describe('Node engine mismatch is never a green success (issue #176)', () => {
	// The exact npm warning from the incident: install succeeds, pm2 starts,
	// /api/health returns 200, so nothing else in the pipeline objects.
	const EBADENGINE =
		'npm warn EBADENGINE Unsupported engine {\n' +
		"npm warn EBADENGINE   package: '@selvajs/selva@4.8.0-beta.4',\n" +
		"npm warn EBADENGINE   required: { node: '>=22.0.0' },\n" +
		"npm warn EBADENGINE   current: { node: 'v20.20.2', npm: '11.15.0' }\n" +
		'npm warn EBADENGINE }\n' +
		'[INFO] New @selvajs/selva: 4.8.0-beta.4\n' +
		'[DONE] Update complete\n';

	it('downgrades a clean exit 0 to warning when npm reported EBADENGINE', () => {
		const outcome = deriveOutcome(0, EBADENGINE);
		expect(outcome.severity).toBe('warning');
		expect(outcome.severity).not.toBe('success');
	});

	it('names both Node versions from the runner’s own marker', () => {
		const marker =
			'[WARN] ENGINE_MISMATCH: @selvajs/selva@4.8.0-beta.4 requires Node >=22.0.0 but this host runs v20.20.2\n' +
			'[INFO] New @selvajs/selva: 4.8.0-beta.4\n[DONE] Update complete\n';
		const outcome = deriveOutcome(0, marker);
		expect(outcome.severity).toBe('warning');
		expect(outcome.title).toContain('>=22.0.0');
		expect(outcome.title).toContain('20.20.2');
		expect(outcome.detail).toMatch(/Upgrade Node/i);
	});

	it('still reports a matching-engine update as success', () => {
		const clean = '[INFO] New @selvajs/selva: 4.8.0-beta.4\n[DONE] Update complete\n';
		expect(deriveOutcome(0, clean).severity).toBe('success');
	});
});

describe('the update only replaces a process it controls, run for real', () => {
	// An update reported success on a server whose app it never restarted: pm2
	// stopped and started an entry, the process serving the port lived on, npm
	// replaced the files under it, and the health probe took its 200 for the new
	// version. Every page then named scripts and styles that no longer existed.
	const HEALTH = (instanceId: string) =>
		`{"status":"ok","instanceId":"${instanceId}","version":"4.21.0-beta.13"}`;

	/**
	 * Runs the ownership guard, the stop and the port check cut from the generated
	 * script. `owner` is the directory pm2 reports for the app; `answers` are the
	 * bodies `curl` returns in order, the last one repeating, '' for a silent port.
	 */
	function stopStep(owner: string, answers: string[]) {
		const script = runner('4.21.0-beta.13', 'beta');
		const helpers = script.slice(
			script.indexOf('json_field() {'),
			script.indexOf('# Under systemd,')
		);
		const fragment = script.slice(
			script.indexOf('OWNER=$(app_dir)'),
			script.indexOf('# 4. Run npm update.')
		);
		const dir = mkdtempSync(join(tmpdir(), 'selva-runner-'));
		const file = join(dir, 'stop.sh');
		const bodies = join(dir, 'bodies');
		try {
			writeFileSync(bodies, answers.join('\n') + '\n');
			writeFileSync(
				file,
				[
					'APP=selva-compute',
					'PORT=3001',
					'ECOSYSTEM=/srv/selva-test/ecosystem.config.cjs',
					'HERE=/srv/selva-test',
					'PM2_HOME=/home/selva/.pm2',
					'WITH_PM2_HOME="PM2_HOME=/home/selva/.pm2 "',
					`BODIES=${shellQuote(bodies.replace(/\\/g, '/'))}`,
					'pm2_stub() { echo "PM2 $*"; }',
					'PM2=pm2_stub',
					`app_dir() { printf %s ${shellQuote(owner)}; }`,
					'wait_until_stopped() { :; }',
					'sleep() { :; }',
					'curl() { head -1 "$BODIES"; if [ "$(wc -l < "$BODIES")" -gt 1 ]; then tail -n +2 "$BODIES" > "$BODIES.next" && mv "$BODIES.next" "$BODIES"; fi; }',
					helpers,
					fragment,
					'echo CONTINUED'
				].join('\n')
			);
			const run = spawnSync(BASH!, [file], { encoding: 'utf8' });
			return { status: run.status, out: run.stdout };
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}

	itParses('goes on once the stopped app has left the port', () => {
		const { status, out } = stopStep('/srv/selva-test', [HEALTH('old'), '']);
		expect(status).toBe(0);
		expect(out).toContain('PM2 stop selva-compute');
		expect(out).toContain('CONTINUED');
	});

	itParses('goes on when pm2 has no app of that name yet', () => {
		expect(stopStep('', ['']).out).toContain('CONTINUED');
	});

	itParses("refuses to stop a pm2 app that another install's directory owns", () => {
		const { status, out } = stopStep('/srv/selva', [HEALTH('old')]);
		expect(status).toBe(11);
		expect(out).toContain("PM2_NAME_TAKEN: pm2's 'selva-compute' runs from /srv/selva,");
		expect(out).not.toContain('PM2 stop');
		expect(out).not.toContain('CONTINUED');
	});

	// An install with its own PM2_HOME, reached without it, finds another install's
	// app in ~/.pm2. Renaming would then start a second copy in the wrong daemon.
	itParses('names the daemon it asked, and the admin UI passes that on', () => {
		const { out } = stopStep('/srv/selva', [HEALTH('old')]);
		expect(out).toContain('Asked the pm2 daemon at PM2_HOME=/home/selva/.pm2.');
		const outcome = deriveOutcome(11, out);
		expect(outcome.title).toContain('/srv/selva');
		expect(outcome.detail).toContain('`/home/selva/.pm2`');
		expect(outcome.detail).toContain('do not rename it');
		// A command pasted into a fresh shell must reach the same daemon.
		expect(out).toContain('PM2_HOME=/home/selva/.pm2 npx selva start');
	});

	it('reads a daemon path with a space in it whole', () => {
		const outcome = deriveOutcome(
			11,
			"[FATAL] PM2_NAME_TAKEN: pm2's 'selva-compute' runs from /srv/a, not from this install (/srv/b).\n" +
				'[FATAL] Asked the pm2 daemon at PM2_HOME=/srv/my apps/.pm2.\n'
		);
		expect(outcome.detail).toContain('`/srv/my apps/.pm2`');
	});

	itParses('refuses to install under a process that outlived the stop', () => {
		const { status, out } = stopStep('/srv/selva-test', [HEALTH('old')]);
		expect(status).toBe(12);
		expect(out).toContain('NOT_STOPPED: something still answers on port 3001');
		expect(out).not.toContain('CONTINUED');
	});

	itParses('refuses when a different process took the port over', () => {
		// Restarted by whatever really runs it: a new process, but started before
		// npm replaced the files, so still the old build.
		const { status } = stopStep('/srv/selva-test', [HEALTH('old'), HEALTH('respawned')]);
		expect(status).toBe(12);
	});

	it('checks both before npm touches the files', () => {
		const script = runner();
		const npm = script.indexOf('Updating @selvajs/* packages');
		expect(script.indexOf('PM2_NAME_TAKEN')).toBeLessThan(script.indexOf('Stopping $APP'));
		expect(script.indexOf('NOT_STOPPED')).toBeGreaterThan(script.indexOf('Stopping $APP'));
		expect(script.indexOf('NOT_STOPPED')).toBeLessThan(npm);
	});

	it("hands the runner the app's PM2_HOME and npm network settings, nothing else", () => {
		const source = {
			PATH: '/usr/bin',
			HOME: '/home/selva',
			PM2_HOME: '/home/selva/.pm2-test',
			NPM_CONFIG_REGISTRY: 'https://npm.internal',
			HTTPS_PROXY: 'http://proxy:3128',
			// From `npm start`: forwarded, it would redirect the install.
			npm_config_prefix: '/somewhere/else',
			SELVA_AT_REST_KEY: 'secret'
		};
		expect(runnerEnv('/home/selva/selva-test', source)).toEqual({
			PATH: `${join('/home/selva/selva-test', 'node_modules', '.bin')}:/usr/bin`,
			HOME: '/home/selva',
			INSTALL_DIR: '/home/selva/selva-test',
			PM2_HOME: '/home/selva/.pm2-test',
			SELVA_NPM_ENV_NPM_CONFIG_REGISTRY: 'https://npm.internal',
			SELVA_NPM_ENV_HTTPS_PROXY: 'http://proxy:3128'
		});
		expect(runnerEnv('/srv/selva', { HOME: '/home/selva' })).not.toHaveProperty('PM2_HOME');
	});

	// `pm2 start --update-env` stores the caller's env on the app. A `.env` value stored
	// there outranks the file under `node --env-file`, so later edits would do nothing.
	itParses('gives npm its network settings and keeps them from pm2', () => {
		const script = runner();
		const fragment = script.slice(
			script.indexOf('NPM_ENV=()'),
			script.indexOf('# pm2 finds an app by name alone')
		);
		const dir = mkdtempSync(join(tmpdir(), 'selva-runner-'));
		try {
			mkdirSync(join(dir, 'bin'));
			writeFileSync(
				join(dir, 'bin', 'npm'),
				'#!/bin/bash\necho "npm sees ${NPM_CONFIG_REGISTRY:-nothing}"\n',
				{ mode: 0o755 }
			);
			const file = join(dir, 'npm.sh');
			writeFileSync(
				file,
				[
					'cd "$(dirname "$0")" && PATH="./bin:$PATH"',
					fragment,
					'npm view @selvajs/selva version',
					'echo "pm2 sees ${NPM_CONFIG_REGISTRY:-nothing} ${SELVA_NPM_ENV_NPM_CONFIG_REGISTRY:-nothing}"'
				].join('\n')
			);
			const run = spawnSync(BASH!, [file], {
				encoding: 'utf8',
				env: {
					// pnpm exports its own npm_config_registry to the test process.
					...Object.fromEntries(
						Object.entries(process.env).filter(([key]) => !/^npm_config_registry$/i.test(key))
					),
					SELVA_NPM_ENV_NPM_CONFIG_REGISTRY: 'https://npm.internal'
				}
			});
			expect(run.stdout).toContain('npm sees https://npm.internal');
			expect(run.stdout).toContain('pm2 sees nothing nothing');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('names the pm2 app from the ecosystem file, not a fixed string', () => {
		const script = runner();
		expect(script).toContain('require(process.argv[1]).apps[0].name');
		expect(script).not.toMatch(/"\$PM2" (stop|delete|restart) selva-compute/);
	});

	it('classifies both aborts as the app still serving', () => {
		const taken = deriveOutcome(
			11,
			"[FATAL] PM2_NAME_TAKEN: pm2's 'selva-compute' runs from /home/selva/selva, not from this install (/home/selva/selva-test).\n"
		);
		expect(taken.severity).toBe('warning');
		expect(taken.title).toContain('/home/selva/selva');
		expect(deriveOutcome(12, '[FATAL] NOT_STOPPED: something still answers\n').title).toContain(
			'Nothing was installed'
		);
	});
});

describe('a rollback names the cause the health endpoint reported', () => {
	// Verbatim body from a real deployment: 4.14.0 installed and started fine,
	// but its migrations were never applied, so /api/health held at 503 for the
	// full probe window and the runner rolled back. The runner printed the JSON
	// and nothing else, so the operator's takeaway was "the update is broken"
	// rather than "the database needs migrating" — and a retry repeats it.
	const DEGRADED_SCHEMA_BODY =
		'{"status":"degraded","timestamp":"2026-08-20T16:26:05.449Z",' +
		'"instanceId":"fc070940-aa51-4e06-af4c-066256e0a471","version":"4.14.0",' +
		'"boot":{"checkedAt":"2026-08-20T16:25:35.923Z",' +
		'"atRestSecrets":{"ok":true,"failures":[],"plaintextFound":false},' +
		'"schemaVersion":{"ok":false,"expected":"20260817200000","actual":"20260717120000",' +
		'"message":"Database migration head 20260717120000 is behind the app\'s expected 20260817200000."}}}';

	/**
	 * Runs the runner's own classifier block against a health body, so the test
	 * exercises the emitted bash rather than a hand-copied approximation of it.
	 * The block is delimited by the two markers it sits between.
	 */
	function classify(body: string, tag = 'latest'): string {
		const script = runner();
		const start = script.indexOf('  if echo "$BODY" | grep -q \'"expected":\'');
		const end = script.indexOf('  rm -f "$HEALTH_BODY"', start);
		expect(start).toBeGreaterThan(-1);
		expect(end).toBeGreaterThan(start);

		const dir = mkdtempSync(join(tmpdir(), 'selva-classify-'));
		const file = join(dir, 'classify.sh');
		try {
			writeFileSync(
				file,
				[
					'#!/bin/bash',
					'BODY=$(cat)',
					'AFTER=4.14.0',
					'LATEST=4.14.0',
					'ECOSYSTEM=/srv/selva/ecosystem.config.cjs',
					`TAG=${tag}`,
					script.slice(start, end)
				].join('\n')
			);
			return execFileSync(BASH!, [file], { input: body, encoding: 'utf8' });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}

	itParses('the classifier block parses and balances its brackets', () => {
		assertParses(runner());
		assertTestBrackets(runner());
	});

	itParses('turns the real degraded body into a SCHEMA_SKEW marker naming both heads', () => {
		const out = classify(DEGRADED_SCHEMA_BODY);
		expect(out).toContain('SCHEMA_SKEW');
		expect(out).toContain('20260817200000');
		expect(out).toContain('20260717120000');
		expect(out).toContain('npx selva-supabase');
		expect(out).toContain('supabase db push');
		// The bin takes no subcommand: `... supabase-provider sync-migrations` exits 1.
		// This block is copy-paste bait, so a form that cannot run must never appear.
		expect(out).not.toContain('supabase-provider sync-migrations');
		// The update never moves the provider, whose packaged migrations stop at the
		// head already applied — so syncing without reinstalling copies nothing and the
		// push reports success having done nothing.
		expect(out).toContain('npm install --prefer-online @selvajs/supabase-provider@latest');
		// The question the operator actually asked: why not automatically?
		expect(out).toMatch(/not reversible|cannot be rolled back/i);
	});

	itParses('names the provider on the channel being updated, not always latest', () => {
		// provider@latest is the stable line: on a beta deployment it ships none of
		// the beta's migrations, so the sync copies nothing and the retry fails again.
		const out = classify(DEGRADED_SCHEMA_BODY, 'beta');
		expect(out).toContain('npm install --prefer-online @selvajs/supabase-provider@beta');
		expect(out).not.toContain('supabase-provider@latest');
	});

	itParses('does not blame at-rest secrets when only the schema is behind', () => {
		expect(classify(DEGRADED_SCHEMA_BODY)).not.toContain('AT_REST_SECRETS');
	});

	itParses('reports at-rest secret failures without claiming schema skew', () => {
		const body =
			'{"status":"degraded","boot":{"atRestSecrets":{"ok":false,' +
			'"failures":[{"serverId":"a","serverLabel":"Prod","reason":"key_mismatch"}],' +
			'"plaintextFound":false},"schemaVersion":null}}';
		const out = classify(body);
		expect(out).toContain('AT_REST_SECRETS');
		expect(out).not.toContain('SCHEMA_SKEW');
	});

	itParses('says so plainly when the body reports no cause it recognises', () => {
		const out = classify(
			'{"status":"degraded","boot":{"atRestSecrets":null,"schemaVersion":null}}'
		);
		expect(out).not.toContain('SCHEMA_SKEW');
		expect(out).not.toContain('AT_REST_SECRETS');
		expect(out).toMatch(/did not report a known cause/i);
	});

	itParses('the marker it emits is the one deriveOutcome classifies', () => {
		const logs =
			classify(DEGRADED_SCHEMA_BODY) + '\n[DONE] Rolled back to 4.9.0 — previous version is online';
		const outcome = deriveOutcome(5, logs);
		expect(outcome.severity).toBe('warning');
		expect(outcome.detail).toContain('supabase db push');
	});
});
