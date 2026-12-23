// What a sandbox needs beside the app: processes, the Supabase stack, Compute, the fake Entra
// tenant's build, and the local-data snapshot that makes a reseed take seconds.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { LOCAL_COMPUTE_PORT, mixLabel, rootDir } from './mix.mjs';

const IS_WINDOWS = process.platform === 'win32';
// pnpm, npm and npx are .cmd shims on Windows: Node 24 refuses to spawn a .cmd without a shell
// (EINVAL), and a shell joins args unescaped. Every arg passed here is a literal or a path
// without spaces; keep it that way, or it becomes shell injection.
const SHIMS = new Set(['pnpm', 'npm', 'npx']);

export function fail(message) {
	console.error(`\n${message}\n`);
	process.exit(1);
}

/** Runs to completion. `quiet` captures output and returns stdout; a failure exits. */
export function run(command, args, { quiet = false, allowFail = false, ...options } = {}) {
	const viaShell = IS_WINDOWS && SHIMS.has(command);
	const spawnOptions = { stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8', ...options };
	// One string for the shell: Node warns (DEP0190) when it has to join args itself.
	const result = viaShell
		? spawnSync([command, ...args].join(' '), { ...spawnOptions, shell: true })
		: spawnSync(command, args, spawnOptions);
	if (result.status !== 0 && !allowFail) {
		if (quiet) console.error(`${result.stdout ?? ''}${result.stderr ?? ''}`);
		fail(`Failed: ${command} ${args.join(' ')}`);
	}
	return quiet ? (result.stdout ?? '') : result.status === 0;
}

/** A long-lived child. */
export function start(command, args, options = {}) {
	const viaShell = IS_WINDOWS && SHIMS.has(command);
	return viaShell
		? spawn([command, ...args].join(' '), { stdio: 'inherit', shell: true, ...options })
		: spawn(command, args, { stdio: 'inherit', ...options });
}

export function has(command) {
	return (
		spawnSync(command, ['version'], { stdio: 'ignore', shell: IS_WINDOWS && SHIMS.has(command) })
			.status === 0
	);
}

export async function waitFor(label, probe, seconds = 120) {
	for (let i = 0; i < seconds; i++) {
		if (await probe()) return true;
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
	fail(`${label} did not come up within ${seconds} s.`);
}

export const answers = (url, headers = {}) =>
	fetch(url, { headers, signal: AbortSignal.timeout(3000) }).then(
		(res) => res.ok,
		() => false
	);

/**
 * Ports are pinned, so a conflict is reported here. Vite's "port in use" names no owner, and
 * Caddy binds happily and forwards to whatever already sits on the app port.
 */
export async function assertPortFree(port, label) {
	await new Promise((resolve) => {
		const probe = net
			.createServer()
			.once('error', (err) => {
				if (err.code !== 'EADDRINUSE') return resolve();
				fail(
					`Port ${port} (${label}) is in use, likely another sandbox or dev server. ` +
						'Stop it, or set SELVA_SANDBOX_PORT / SELVA_SANDBOX_ENTRA_PORT.'
				);
			})
			.once('listening', () => probe.close(resolve))
			// No host: bind every family. 127.0.0.1 alone misses a process on ::1, which is what
			// Vite takes on Windows.
			.listen(port);
	});
}

// ============================================================================
// Supabase
// ============================================================================

const supabaseDir = path.join(rootDir, 'packages', 'providers', 'supabase');

export function startSupabase() {
	console.info('→ Starting the Supabase stack and applying migrations…');
	// Quiet: `start` prints the stack's keys on every run.
	run('npx', ['supabase', 'start'], { cwd: supabaseDir, quiet: true });
	run('npx', ['supabase', 'migration', 'up'], { cwd: supabaseDir, quiet: true });
	console.info('  Studio http://127.0.0.1:54423   mail http://127.0.0.1:54424');
}

/** Dev, stage and the provider tests share one database. */
export function resetSupabase() {
	console.info('→ Emptying the Supabase database…');
	run('npx', ['supabase', 'db', 'reset'], { cwd: supabaseDir, quiet: true });
}

export function stopSupabase() {
	run('npx', ['supabase', 'stop'], { cwd: supabaseDir, quiet: true, allowFail: true });
}

// ============================================================================
// Compute
// ============================================================================

export const computeUrl = `http://localhost:${LOCAL_COMPUTE_PORT}`;

/** Where `pnpm compute:local` keeps the key it generated, or null before its first run. */
export function localComputeKey() {
	const file = path.join(rootDir, '.selva-data', 'compute-local', 'compute-key');
	return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null;
}

// The healthcheck is behind the key: without it a running Compute answers 401.
export const computeAnswers = () =>
	answers(`${computeUrl}/healthcheck`, { RhinoComputeKey: localComputeKey() ?? '' });

/** Starts `pnpm compute:local` unless it answers already. The seed can't upload without it. */
export async function ensureCompute() {
	if (await computeAnswers()) return;
	console.info('→ Starting Rhino.Compute (pnpm compute:local)…');
	run('node', [path.join(rootDir, 'scripts', 'plugin', 'compute-local.mjs')], { cwd: rootDir });
	await waitFor('Rhino.Compute', computeAnswers, 300);
}

// ============================================================================
// Entra
// ============================================================================

/** The fake tenant runs the provider's own test double, from its build. Cached by turbo. */
export function buildEntraTesting() {
	run(
		'pnpm',
		['turbo', 'run', 'build', '--filter=@selvajs/entra-provider', '--output-logs=errors-only'],
		{
			cwd: rootDir,
			quiet: true
		}
	);
}

// ============================================================================
// Seed marker and snapshot
// ============================================================================

const markerName = '.sandbox-seeded.json';

export function readMarker(dir) {
	const file = path.join(dir, markerName);
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

export function writeMarker(dir, summary) {
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(
		path.join(dir, markerName),
		JSON.stringify({ seededAt: new Date().toISOString(), ...summary }, null, '\t') + '\n'
	);
}

/** Changes whenever the roster or an example file does, so a stale snapshot is never restored. */
export function seedHash(mix) {
	const hash = createHash('sha256').update(mixLabel(mix));
	hash.update(fs.readFileSync(path.join(rootDir, 'scripts', 'develop', 'sandbox', 'company.json')));
	hash.update(fs.readFileSync(path.join(rootDir, 'scripts', 'develop', 'sandbox', 'seed.mjs')));
	const examples = path.join(rootDir, 'examples', 'definitions');
	for (const file of fs.readdirSync(examples).sort()) {
		hash.update(file).update(fs.readFileSync(path.join(examples, file)));
	}
	return hash.digest('hex').slice(0, 16);
}

export function snapshotDir(mix) {
	return path.join(
		rootDir,
		'.selva-data',
		'sandbox-snapshots',
		`${mixLabel(mix)}-${seedHash(mix)}`
	);
}

/** Copies the seeded data in, or returns false when there is no snapshot for this roster. */
export function restoreSnapshot(mix, dir) {
	const snapshot = snapshotDir(mix);
	if (!fs.existsSync(snapshot)) return false;
	fs.cpSync(snapshot, dir, { recursive: true });
	return true;
}

export function saveSnapshot(mix, dir) {
	const snapshot = snapshotDir(mix);
	// Older snapshots of this mix belong to a roster that no longer exists.
	const parent = path.dirname(snapshot);
	if (fs.existsSync(parent)) {
		for (const name of fs.readdirSync(parent)) {
			if (name.startsWith(`${mixLabel(mix)}-`))
				fs.rmSync(path.join(parent, name), { recursive: true });
		}
	}
	fs.cpSync(dir, snapshot, { recursive: true });
}
