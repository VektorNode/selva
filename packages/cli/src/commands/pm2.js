// Thin wrappers around PM2 commands: resolve to the deployment-local pm2, resync
// the daemon before state changes, and pass --update-env on restart so edits to
// .env actually take effect.

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync, execSync } from 'node:child_process';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { pm2HomeOf, requireDeploymentDir, resolveDeploymentDir } from '../paths.js';
import { readEnvFile } from '../env.js';
import { needsSupabaseProvider } from '../deployment-package.js';
import { checkSupabaseMigrations, providerTagFor } from '../checks/migrations.js';

const require = createRequire(import.meta.url);
const DEFAULT_APP_NAME = 'selva-compute';

/**
 * The pm2 app name this install's ecosystem file declares. pm2 finds an app by name
 * alone, so two installs under one daemon need different ones.
 */
export function appName(dir) {
	try {
		const name = require(join(dir, 'ecosystem.config.cjs'))?.apps?.[0]?.name;
		if (typeof name === 'string' && name) return name;
	} catch {
		// No ecosystem file, or one that doesn't load: pm2 reports that itself.
	}
	return DEFAULT_APP_NAME;
}

/**
 * The directory pm2 runs `name` from when that is not `dir`, else null. `list` is
 * `pm2 jlist` parsed.
 */
export function foreignOwner(list, name, dir, realpath = realpathSync) {
	const owner = list.find((proc) => proc.name === name)?.pm2_env?.pm_cwd;
	if (!owner) return null;
	const real = (path) => {
		try {
			return realpath(path);
		} catch {
			return path;
		}
	};
	return real(owner) === real(dir) ? null : owner;
}

// Renaming only fixes two installs sharing one daemon. An install with its own
// PM2_HOME, reached without it, passes the check after a rename and starts a second
// copy in the wrong daemon: naming the daemon tells the two cases apart.
export function nameTakenMessage(name, owner, dir, pm2Home = defaultPm2Home()) {
	return (
		`pm2's '${name}' runs from ${owner}, not from this install (${dir}). This is the pm2 ` +
		`daemon at PM2_HOME=${pm2Home}. pm2 finds an app by name alone: a stop here would take ` +
		`the other install down, and a start would restart it instead of starting this one. ` +
		`If this install runs under its own PM2_HOME, run the command again with PM2_HOME set ` +
		`to it; do not rename the app. If both installs share ` +
		`this daemon, give this install its own \`name\` in ${join(dir, 'ecosystem.config.cjs')}, ` +
		`then run \`npx selva start\`.`
	);
}

function defaultPm2Home() {
	return pm2HomeOf(process.env, homedir());
}

// pm2's process list, or null when there is no local pm2 or its output is unreadable.
function pm2List(dir) {
	try {
		const out = spawnSync(pm2Bin(dir), ['jlist'], {
			cwd: dir,
			encoding: 'utf8',
			shell: process.platform === 'win32'
		});
		// A skewed daemon prints its out-of-date banner ahead of the JSON.
		const json = String(out.stdout ?? '')
			.split('\n')
			.find((line) => line.trimStart().startsWith('['));
		return JSON.parse(json ?? '');
	} catch {
		return null;
	}
}

/**
 * This install's pm2 app name. Throws when pm2's app of that name belongs to another
 * install.
 */
export function requireOwnApp(dir, list = pm2List(dir)) {
	const name = appName(dir);
	const owner = foreignOwner(list ?? [], name, dir);
	if (owner) throw new Error(nameTakenMessage(name, owner, dir));
	return name;
}

export function pm2Bin(dir) {
	const local = join(dir, 'node_modules', '.bin', process.platform === 'win32' ? 'pm2.cmd' : 'pm2');
	if (!existsSync(local)) {
		throw new Error(
			`pm2 not found at ${local}. The deployment owns its own pm2 — run ` +
				`\`npm install\` in ${dir} to install it. (We deliberately don't ` +
				`fall back to a global pm2; two pm2s managing the same daemon causes ` +
				`persistent skew warnings and hung restarts.)`
		);
	}
	return local;
}

// Parses the two versions pm2 prints alongside its out-of-date warning:
//   In memory PM2 version: 6.0.14
//   Local PM2 version: 5.4.3
// Returns nulls when the shape doesn't match, so callers fall back to resyncing.
export function parsePm2Skew(output) {
	// eslint-disable-next-line no-control-regex -- pm2 colourises via chalk on a TTY
	const clean = output.replace(/\[[0-9;]*m/g, '');
	const daemon = /In memory PM2 version:\s*v?(\d+\.\d+\.\d+)/i.exec(clean);
	const local = /Local PM2 version:\s*v?(\d+\.\d+\.\d+)/i.exec(clean);
	return { daemon: daemon?.[1] ?? null, local: local?.[1] ?? null };
}

// True when the running daemon is newer than the deployment-local pm2 — i.e. a
// foreign global pm2 owns it. `pm2 update` can't fix that direction: it would
// downgrade the daemon and hand it a dump from a newer version, dropping the
// process table so selva-compute never gets re-registered.
export function daemonOutranksCli(daemon, local) {
	if (!daemon || !local) return false;
	const [a, b] = [daemon.split('.').map(Number), local.split('.').map(Number)];
	for (let i = 0; i < 3; i++) {
		if (a[i] > b[i]) return true;
		if (a[i] < b[i]) return false;
	}
	return false;
}

function ensurePm2InSync(dir) {
	const bin = pm2Bin(dir);
	const probe = spawnSync(bin, ['ping'], {
		cwd: dir,
		encoding: 'utf8',
		shell: process.platform === 'win32'
	});
	const output = (probe.stdout ?? '') + (probe.stderr ?? '');
	if (!/out-of-date/i.test(output)) return;

	const { daemon, local } = parsePm2Skew(output);
	if (daemonOutranksCli(daemon, local)) {
		throw new Error(
			`The running PM2 daemon (v${daemon}) is NEWER than this deployment's pm2 (v${local}), ` +
				`so a global pm2 owns it. Running \`pm2 update\` would downgrade the daemon and drop ` +
				`its process table, leaving ${appName(dir)} unregistered. Resolve the conflict first: ` +
				`\`which -a pm2\`, \`pm2 -v\`, \`pm2 ping\`.`
		);
	}

	p.log.warn(
		'PM2 in-memory daemon is a different version than the deployment-local pm2 — ' +
			'running `pm2 update` to resync (this briefly restarts managed processes).'
	);
	const result = spawnSync(bin, ['update'], {
		cwd: dir,
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	if ((result.status ?? 1) !== 0) {
		throw new Error(
			'`pm2 update` failed — daemon and CLI remain out of sync. ' +
				'Investigate manually: `pm2 ping`, `pm2 -v`, `which -a pm2`.'
		);
	}
}

// `bin` lets a caller pass an already-resolved pm2 path instead of resolving
// fresh from `dir` — needed when node_modules won't exist at call time (e.g.
// `selva migrate` wipes it mid-flight and passes the binary it stashed first).
export function runPm2(dir, args, { inherit = true, bin = pm2Bin(dir) } = {}) {
	const result = spawnSync(bin, args, {
		cwd: dir,
		stdio: inherit ? 'inherit' : 'pipe',
		shell: process.platform === 'win32'
	});
	if (result.error) {
		throw new Error(
			`Failed to invoke pm2 (${bin}): ${result.error.message}. ` +
				`Install pm2 with \`npm install\` in this directory.`
		);
	}
	return result.status ?? 0;
}

export async function runStart() {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	ensurePm2InSync(dir);
	requireOwnApp(dir);
	const exit = runPm2(dir, ['start', 'ecosystem.config.cjs']);
	process.exit(exit);
}

export async function runStop() {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	ensurePm2InSync(dir);
	const exit = runPm2(dir, ['stop', requireOwnApp(dir)]);
	process.exit(exit);
}

export async function runRestart() {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	ensurePm2InSync(dir);
	// --update-env is the whole point of this wrapper — without it, edits to
	// .env have no effect on the running process.
	const exit = runPm2(dir, ['restart', requireOwnApp(dir), '--update-env']);
	process.exit(exit);
}

export async function runLogs(argv) {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	const exit = runPm2(dir, ['logs', appName(dir), ...argv]);
	process.exit(exit);
}

export async function runUpdate() {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);

	p.intro(pc.bgCyan(pc.black(' selva update ')));

	const before = readRuntimeVersion(dir);
	p.log.info(`Current @selvajs/selva: ${before ?? 'unknown'}`);

	// The admin page's "Run update" installs the same list at the same tag, from the
	// same channel file: keep them in sync.
	const tag = channelTag(dir, before);
	const packages = ['@selvajs/cli', '@selvajs/selva'].map((name) => `${name}@${tag}`);
	const env = readEnvFile(join(dir, '.env'));
	const npmEnv = npmEnvFor(env);
	const supabase = needsSupabaseProvider(env);

	// Everything that can refuse runs before the app stops, as in the admin page's runner.
	const target = viewRelease(dir, tag, npmEnv);
	if (!target) {
		p.log.warn(`Could not ask npm which version '${tag}' is: updating without the version checks.`);
	} else if (target.version === before) {
		p.outro(`Already on the '${tag}' version (${before}). Nothing to do.`);
		return;
	} else {
		const refusal = dataFormatRefusal(readInstalledDataFormat(dir), target);
		if (refusal) {
			p.outro(pc.red(refusal));
			process.exitCode = 1;
			return;
		}
	}
	const downgrade = Boolean(target && before && compareReleases(target.version, before) < 0);

	const confirmed = await p.confirm({
		message: downgrade
			? `'${tag}' is ${target.version}, OLDER than the installed ${before}. Downgrade and restart the app?`
			: `Install ${packages.join(' and ')}${target ? ` (${target.version})` : ''} and restart the app?`,
		initialValue: !downgrade
	});
	if (p.isCancel(confirmed) || !confirmed) {
		p.cancel('Cancelled.');
		return;
	}

	ensurePm2InSync(dir);
	const APP_NAME = requireOwnApp(dir);

	const s = p.spinner();
	if (target && !(await fetchRelease(dir, packages, npmEnv, s))) {
		p.outro(
			pc.red(
				`npm lists @selvajs/selva@${target.version} but has not served its files after 5 minutes.\n` +
					'A release just published takes a few minutes to become downloadable. Nothing was\n' +
					'stopped. Update again shortly.'
			)
		);
		process.exitCode = 1;
		return;
	}

	const stopStatus = runPm2(dir, ['stop', APP_NAME], { inherit: false });
	if (stopStatus !== 0) {
		p.log.warn(`pm2 stop did not succeed — ${APP_NAME} may not be running. Continuing.`);
	}

	// Nothing may answer the port once the app is stopped. A process this pm2 does not
	// run would keep serving the old build from replaced files, and would answer the
	// health check below as if it were the new version.
	if (await stillAnswering(env)) {
		// Only restart what the stop stopped. When this daemon has no such app, a start
		// registers a second copy here, next to the one that holds the port.
		if (stopStatus === 0) runPm2(dir, ['start', APP_NAME, '--update-env'], { inherit: false });
		p.outro(pc.red(notStoppedMessage(APP_NAME, env.PORT || 3000)));
		process.exitCode = 1;
		return;
	}

	s.start(`npm install ${packages.join(' ')}`);
	try {
		execSync(`npm install --save --prefer-online ${packages.join(' ')}`, {
			cwd: dir,
			env: npmEnv,
			stdio: 'pipe'
		});
		s.stop('npm install finished');
	} catch (err) {
		s.stop('npm install failed');
		runPm2(dir, ['start', APP_NAME, '--update-env'], { inherit: false });
		throw err;
	}

	const after = readRuntimeVersion(dir);
	p.log.info(`New @selvajs/selva:     ${after ?? 'unknown'}`);

	realignPm2Pin(dir, s, npmEnv);

	if (supabase) {
		// Provider code is bundled into @selvajs/selva, but the migration SQL ships
		// here. Left behind, `selva-supabase` copies nothing new. Installed by tag,
		// not `npm update`d: its pin can sit on another channel than the runtime's.
		const spec = `@selvajs/supabase-provider@${providerTagFor(after)}`;
		s.start(`npm install ${spec}`);
		try {
			execSync(`npm install --save --prefer-online ${spec}`, {
				cwd: dir,
				env: npmEnv,
				stdio: 'pipe'
			});
			s.stop(`${spec} installed`);
		} catch (err) {
			s.stop(`npm install ${spec} failed`);
			p.log.warn(String(err.stderr ?? err.message ?? err).trim());
		}
	}

	if (before && after && before === after) {
		p.log.warn(
			[
				`No packages were updated — already on the '${tag}' version your npm cache knows about.`,
				'If you expected a newer version (e.g. one was just published), your cache may be stale:',
				'',
				'  npm cache clean --force',
				'  rm -rf node_modules package-lock.json',
				'  npm install --prefer-online',
				'  npm run restart'
			].join('\n')
		);
	}

	// Migrations are not applied here: they aren't reversible, and the old build
	// is already gone. The app serves on an old schema (degraded), so start it and
	// say what is left to do.
	const schema = supabase ? await checkSupabaseMigrations(dir, env, after) : null;

	const status = runPm2(dir, ['start', APP_NAME, '--update-env'], { inherit: false });
	if (status !== 0) {
		p.outro(pc.yellow(`Start failed — investigate with \`pm2 logs ${APP_NAME}\`.`));
		process.exitCode = 1;
		return;
	}

	const health = await waitForHealth(env);
	if (schema && schema.severity !== 'green') p.log.message(schema.line);
	if (health.ok) {
		p.outro(pc.green(`Started ${APP_NAME}`));
		return;
	}
	p.outro(
		pc.red(
			health.status
				? `Started ${APP_NAME}, but /api/health returned ${health.status}: ${health.reason}`
				: `Started ${APP_NAME}, but /api/health did not answer within 30s. Check \`pm2 logs ${APP_NAME}\`.`
		)
	);
	process.exitCode = 1;
}

/**
 * The npm dist-tag to update to: the channel the admin page's switch stores in
 * `selva-channel.json`. Installing by tag, not `npm update`: by semver a range like
 * `^4.21.0-beta.15` matches the stable 4.21.3 but no 4.22.0 prerelease, so a beta
 * install would leave its channel.
 *
 * Without the file a prerelease runtime is on beta, as `readChannel` in the app
 * decides: `latest` would move it back to an older stable release.
 */
export function channelTag(dir, runtimeVersion) {
	try {
		const { channel } = JSON.parse(readFileSync(join(dir, 'selva-channel.json'), 'utf8'));
		if (channel === 'beta') return 'beta';
		if (channel === 'stable') return 'latest';
	} catch {
		// No channel file, or an unreadable one: fall through.
	}
	return providerTagFor(runtimeVersion);
}

// Moves the deployment onto the pm2 the just-installed CLI pins, then swaps the
// daemon. Without it a release that bumps pm2 needs `selva migrate` and
// `pm2 update` by hand on every host. Runs from the OLD CLI, so the pin is read
// from the new one on disk. The app is stopped here, so the swap costs no
// extra downtime. A failure leaves the old pm2 working: warn, don't abort.
function readPm2Pins(dir) {
	const read = (path) => {
		try {
			return JSON.parse(readFileSync(path, 'utf8'));
		} catch {
			return null;
		}
	};
	return {
		declared: read(join(dir, 'package.json'))?.dependencies?.pm2 ?? null,
		pinned:
			read(join(dir, 'node_modules', '@selvajs', 'cli', 'package.json'))?.devDependencies?.pm2 ??
			null
	};
}

function realignPm2Pin(dir, s, npmEnv) {
	const { declared, pinned } = readPm2Pins(dir);
	if (!pinned || pinned === declared) return;
	// A downgrade can pin an older pm2. Installing it leaves the daemon newer than the
	// CLI, the one skew `pm2 update` cannot repair: keep the newer pm2.
	if (pinMovesBack(declared, pinned)) {
		p.log.info(`Keeping pm2 ${declared}: this release pins the older ${pinned}.`);
		return;
	}

	s.start(`npm install pm2@${pinned}`);
	try {
		execSync(`npm install --save --save-exact --prefer-online pm2@${pinned}`, {
			cwd: dir,
			env: npmEnv,
			stdio: 'pipe'
		});
		s.stop(`pm2 ${declared ?? '(none)'} → ${pinned}`);
	} catch (err) {
		s.stop(`npm install pm2@${pinned} failed`);
		p.log.warn(
			`${String(err.stderr ?? err.message ?? err).trim()}\n` +
				'The previous pm2 still runs the app. Retry with `npx selva migrate`.'
		);
		return;
	}
	try {
		ensurePm2InSync(dir);
	} catch (err) {
		p.log.warn(`${err instanceof Error ? err.message : err}`);
	}
}

/** True when `pinned` names an older pm2 than `declared` (`7.2.0` or `^7.2.0`). */
export function pinMovesBack(declared, pinned) {
	const bare = (pin) => /\d+\.\d+\.\d+/.exec(pin ?? '')?.[0] ?? null;
	return daemonOutranksCli(bare(declared), bare(pinned));
}

// `.env` keys npm reads for its registry, proxy and CA. The app gets `.env` from
// `node --env-file`; this shell may not, and npm would then reach the public registry.
// The admin page's runner forwards the same list (runnerEnv).
const NPM_NETWORK_KEY =
	/^(npm_config_(registry|proxy|https_proxy|noproxy|cafile|strict_ssl)|https?_proxy|no_proxy|node_extra_ca_certs)$/i;

/** The environment for npm: the shell's, plus `.env`'s npm network settings it lacks. */
export function npmEnvFor(fileEnv, shell = process.env) {
	const fromFile = Object.entries(fileEnv).filter(
		([key, value]) => NPM_NETWORK_KEY.test(key) && value
	);
	// The shell wins, as it does under `node --env-file`.
	return { ...Object.fromEntries(fromFile), ...shell };
}

/** `{ version, dataFormat }` that `tag` resolves to, or null when npm can't say. */
function viewRelease(dir, tag, npmEnv) {
	try {
		const out = execSync(`npm view @selvajs/selva@${tag} version selva.dataFormat --json`, {
			cwd: dir,
			env: npmEnv,
			stdio: 'pipe',
			encoding: 'utf8'
		});
		const parsed = JSON.parse(out);
		// A release without a data format answers the version alone, as a bare string.
		const view = typeof parsed === 'string' ? { version: parsed } : parsed;
		if (typeof view?.version !== 'string') return null;
		return { version: view.version, dataFormat: asDataFormat(view['selva.dataFormat']) };
	} catch {
		return null;
	}
}

// A release that declares no data format is format 1.
function asDataFormat(value) {
	const format = Number(value);
	return Number.isInteger(format) && format > 0 ? format : 1;
}

function readInstalledDataFormat(dir) {
	try {
		const pkg = JSON.parse(
			readFileSync(join(dir, 'node_modules', '@selvajs', 'selva', 'package.json'), 'utf8')
		);
		return asDataFormat(pkg.selva?.dataFormat);
	} catch {
		return 1;
	}
}

/**
 * Why `target` must not be installed, or null. A release on a lower data format
 * cannot read what this deployment stored, such as Compute API keys: it would boot
 * degraded, and this command has no rollback.
 */
export function dataFormatRefusal(installedFormat, target) {
	if (target.dataFormat >= installedFormat) return null;
	return (
		`@selvajs/selva@${target.version} reads data format ${target.dataFormat}, but this ` +
		`deployment is on format ${installedFormat}.\nIt could not read what the installed ` +
		'version has stored, such as Compute API keys. Nothing was stopped or installed.\n' +
		'Switch the release channel back to stay on the installed version. To go back anyway, ' +
		'see "Going back to an older release" in the admin guide.'
	);
}

/** Orders two release versions by semver precedence, prereleases included. */
export function compareReleases(a, b) {
	const split = (v) => {
		const [, core, pre] = /^([^-+]*)(?:-([^+]*))?/.exec(String(v));
		return { core: core.split('.').map(Number), pre: pre ? pre.split('.') : [] };
	};
	const [x, y] = [split(a), split(b)];
	for (let i = 0; i < 3; i++) {
		if (x.core[i] !== y.core[i]) return x.core[i] > y.core[i] ? 1 : -1;
	}
	// A release outranks its own prereleases.
	if (!x.pre.length && !y.pre.length) return 0;
	if (!x.pre.length) return 1;
	if (!y.pre.length) return -1;
	for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
		const [m, n] = [x.pre[i], y.pre[i]];
		if (m === undefined) return -1;
		if (n === undefined) return 1;
		if (m === n) continue;
		const [mn, nn] = [/^\d+$/.test(m), /^\d+$/.test(n)];
		if (mn && nn) return Number(m) > Number(n) ? 1 : -1;
		if (mn !== nn) return mn ? -1 : 1;
		return m > n ? 1 : -1;
	}
	return 0;
}

// npm lists a fresh release minutes before it serves the tarball. Waiting here, with
// the app still up, keeps a 404 from failing the install after the stop.
async function fetchRelease(dir, packages, npmEnv, s, tries = 10, pause = 30_000) {
	s.start(`Waiting for npm to serve ${packages.join(' ')}`);
	for (let i = 0; i < tries; i++) {
		try {
			execSync(`npm cache add ${packages.join(' ')}`, { cwd: dir, env: npmEnv, stdio: 'pipe' });
			s.stop('npm serves the release files');
			return true;
		} catch {
			if (i < tries - 1) await new Promise((r) => setTimeout(r, pause));
		}
	}
	s.stop('npm does not serve the release files yet');
	return false;
}

// When this daemon has no app of this name, the port's owner most likely runs under
// another PM2_HOME: name the daemon asked so the operator can tell.
function notStoppedMessage(name, port) {
	return (
		`Something still answers on port ${port} after \`pm2 stop ${name}\` in the pm2 daemon at\n` +
		`PM2_HOME=${defaultPm2Home()}, so nothing was installed.\n` +
		'If this install runs under its own PM2_HOME, that was the wrong daemon: update again with\n' +
		'PM2_HOME set, and do not run `npx selva start` without it. Otherwise this pm2 does not run\n' +
		'that process, or it did not exit. Find what holds the port (`ss -ltnp`), stop it there,\n' +
		'run `npx selva start`, then update again.'
	);
}

function healthUrl(env) {
	const host = !env.HOST || env.HOST === '0.0.0.0' || env.HOST === '::' ? '127.0.0.1' : env.HOST;
	return `http://${host.includes(':') ? `[${host}]` : host}:${env.PORT || 3000}/api/health`;
}

/**
 * True when the port still answers `seconds` after the stop. pm2 gives the app its kill
 * timeout (10 s in the scaffold) to drain, so only a refused connection counts as stopped.
 */
export async function stillAnswering(env, seconds = 15, probe = fetch, pause = 1000) {
	for (let i = 0; i < seconds; i++) {
		try {
			await probe(healthUrl(env), { signal: AbortSignal.timeout(3000) });
		} catch {
			return false;
		}
		await new Promise((r) => setTimeout(r, pause));
	}
	return true;
}

// `stillAnswering` saw the port go silent, so the first answer is the new process.
async function waitForHealth(env, timeoutMs = 30_000) {
	const url = healthUrl(env);
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
			if (res.ok) return { ok: true };
			return {
				ok: false,
				status: res.status,
				reason: degradedReason(await res.json().catch(() => null))
			};
		} catch {
			await new Promise((r) => setTimeout(r, 1000));
		}
	}
	return { ok: false };
}

/** Names the cause a 503 from /api/health reports in `boot`. */
export function degradedReason(body) {
	const boot = body?.boot;
	if (boot?.schemaVersion?.ok === false) {
		return (
			boot.schemaVersion.message ??
			`database migration head ${boot.schemaVersion.actual} is behind ${boot.schemaVersion.expected}`
		);
	}
	if (boot?.atRestSecrets?.ok === false) {
		if (boot.atRestSecrets.failures?.some((f) => f.reason === 'unknown_envelope')) {
			return 'stored compute API keys were sealed by a newer Selva version than the one installed';
		}
		return 'stored compute API keys cannot be decrypted under the current SELVA_AT_REST_KEY';
	}
	return 'see `npx selva logs`';
}

function readRuntimeVersion(dir) {
	try {
		const pkg = JSON.parse(
			readFileSync(join(dir, 'node_modules', '@selvajs', 'selva', 'package.json'), 'utf8')
		);
		return pkg.version;
	} catch {
		return undefined;
	}
}
