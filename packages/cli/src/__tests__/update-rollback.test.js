// `selva update` stops the app, replaces the dependency tree and starts it again. A failed
// install used to leave package.json rewritten, a half-written tree and a stopped app,
// despite the help text promising a rollback.
//
// These run the real `runUpdate` against a real directory, with only npm and pm2 faked.
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installOrRollback, restartOnSignal, runUpdate, viewRelease } from '../commands/pm2.js';
import { NODE_MODULES_STASH } from '../commands/migrate.js';
import { fakeDeployment, keepExitCode, useFakeNpm } from './fake-tools.js';

const approve = async () => true;
const names = (calls) => calls.map(([tool, ...args]) => `${tool} ${args.join(' ')}`.trim());

function tree() {
	const dir = mkdtempSync(join(tmpdir(), 'selva-rollback-'));
	mkdirSync(join(dir, 'node_modules'));
	writeFileSync(join(dir, 'node_modules', 'MARKER'), 'original tree');
	writeFileSync(join(dir, 'package.json'), '{"name":"original"}');
	writeFileSync(join(dir, 'package-lock.json'), '{"lock":"original"}');
	return dir;
}

test('a failed install puts package.json, the lockfile and the old tree back', (t) => {
	const dir = tree();
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const boom = new Error('ECONNRESET');

	assert.throws(
		() =>
			installOrRollback(dir, () => {
				writeFileSync(join(dir, 'package.json'), '{"name":"half"}');
				writeFileSync(join(dir, 'package-lock.json'), '{"lock":"half"}');
				mkdirSync(join(dir, 'node_modules'));
				writeFileSync(join(dir, 'node_modules', 'HALF'), 'half-written');
				throw boom;
			}),
		(err) => err === boom
	);

	assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), '{"name":"original"}');
	assert.equal(readFileSync(join(dir, 'package-lock.json'), 'utf8'), '{"lock":"original"}');
	assert.equal(readFileSync(join(dir, 'node_modules', 'MARKER'), 'utf8'), 'original tree');
	assert.equal(existsSync(join(dir, 'node_modules', 'HALF')), false);
	assert.equal(existsSync(join(dir, NODE_MODULES_STASH)), false);
});

test('a lockfile the failed install created is removed', (t) => {
	const dir = tree();
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	rmSync(join(dir, 'package-lock.json'));

	assert.throws(() =>
		installOrRollback(dir, () => {
			writeFileSync(join(dir, 'package-lock.json'), '{"lock":"new"}');
			throw new Error('fail');
		})
	);
	assert.equal(existsSync(join(dir, 'package-lock.json')), false);
});

test('a successful install keeps the new tree and drops the stash', (t) => {
	const dir = tree();
	t.after(() => rmSync(dir, { recursive: true, force: true }));

	installOrRollback(dir, () => {
		// The old tree is out of the way while npm runs.
		assert.equal(existsSync(join(dir, 'node_modules', 'MARKER')), false);
		mkdirSync(join(dir, 'node_modules'));
		writeFileSync(join(dir, 'node_modules', 'NEW'), 'new tree');
	});

	assert.equal(existsSync(join(dir, 'node_modules', 'NEW')), true);
	assert.equal(existsSync(join(dir, NODE_MODULES_STASH)), false);
});

test('a failed install through runUpdate rolls back and restarts the app', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment({ npm: { install: 'partial-fail' } });
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate([], { dir: d.dir, confirm: approve, healthTimeoutMs: 50 });

	assert.equal(process.exitCode, 1);
	const calls = names(d.calls());
	const stop = calls.indexOf('pm2 stop selva-compute');
	const install = calls.findIndex((c) => c.startsWith('npm install'));
	assert.ok(stop !== -1 && stop < install, 'the app is stopped before the install');
	assert.equal(calls.at(-1), 'pm2 start selva-compute --update-env');

	const pkg = JSON.parse(readFileSync(join(d.dir, 'package.json'), 'utf8'));
	assert.equal(pkg.dependencies['@selvajs/selva'], '^4.21.0');
	assert.equal(readFileSync(join(d.dir, 'package-lock.json'), 'utf8'), '{"lock":"ORIGINAL"}');
	assert.equal(existsSync(join(d.dir, 'node_modules', 'MARKER')), true);
	assert.equal(existsSync(join(d.dir, 'node_modules', 'half-written')), false);
	assert.equal(d.state().apps['selva-compute'].status, 'online');
});

test("npm failing to name the release aborts before the app is stopped, with npm's reason", async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment({ npm: { view: 'fail' } });
	t.after(d.cleanup);
	useFakeNpm(t, d);

	assert.throws(() => viewRelease(d.dir, 'latest', process.env), /ENOTFOUND/);

	await runUpdate([], { dir: d.dir, confirm: approve });

	assert.equal(process.exitCode, 1);
	assert.deepEqual(
		d.calls().filter(([tool, cmd]) => tool === 'pm2' && cmd !== 'jlist' && cmd !== 'ping'),
		[]
	);
	assert.equal(d.state().apps['selva-compute'].status, 'online');
});

test('an app the daemon lost is started from the ecosystem file, not by name', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment({ apps: {} });
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate([], { dir: d.dir, confirm: approve, healthTimeoutMs: 50 });

	const calls = names(d.calls());
	assert.equal(calls.includes('pm2 stop selva-compute'), false);
	assert.equal(calls.at(-1), 'pm2 start ecosystem.config.cjs');
	assert.equal(d.state().apps['selva-compute'].status, 'online');
	assert.equal(
		JSON.parse(readFileSync(join(d.dir, 'node_modules', '@selvajs', 'selva', 'package.json')))
			.version,
		'4.22.0'
	);
});

test('arguments are refused instead of ignored', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate(['--dry-run'], { dir: d.dir, confirm: approve });

	assert.equal(process.exitCode, 1);
	assert.deepEqual(d.calls(), []);
});

test('--channel switches the channel the admin page reads, then installs its tag', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate(['--channel', 'beta'], { dir: d.dir, confirm: approve, healthTimeoutMs: 50 });

	assert.deepEqual(JSON.parse(readFileSync(join(d.dir, 'selva-channel.json'), 'utf8')), {
		channel: 'beta'
	});
	const calls = names(d.calls());
	assert.ok(calls.some((c) => c.startsWith('npm view @selvajs/selva@beta')));
	assert.ok(calls.some((c) => c.startsWith('npm install') && c.includes('@selvajs/selva@beta')));
});

test('a declined --channel switch leaves the channel as it was', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate(['--channel=beta'], { dir: d.dir, confirm: async () => false });

	assert.equal(existsSync(join(d.dir, 'selva-channel.json')), false);
});

test('an unknown channel is refused before anything runs', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);

	await runUpdate(['--channel', 'nightly'], { dir: d.dir, confirm: approve });

	assert.equal(process.exitCode, 1);
	assert.deepEqual(d.calls(), []);
});

test('a stash left by an interrupted run stops the update before anything changes', async (t) => {
	keepExitCode(t);
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);
	mkdirSync(join(d.dir, NODE_MODULES_STASH));

	await runUpdate([], { dir: d.dir, confirm: approve });

	assert.equal(process.exitCode, 1);
	assert.equal(existsSync(join(d.dir, NODE_MODULES_STASH)), true);
	assert.equal(
		d.calls().some(([tool, cmd]) => tool === 'pm2' && cmd === 'stop'),
		false
	);
});

test('a signal in the stopped window restarts the app and exits with the signal code', (t) => {
	const exits = [];
	t.mock.method(process, 'exit', (code) => exits.push(code));
	t.mock.method(console, 'error', () => {});
	let restarts = 0;
	const listeners = process.listenerCount('SIGHUP');

	const disarm = restartOnSignal(() => {
		restarts++;
		return null;
	});
	process.emit('SIGHUP', 'SIGHUP');
	assert.equal(restarts, 1);
	assert.deepEqual(exits, [129]);

	disarm();
	assert.equal(process.listenerCount('SIGHUP'), listeners);
});
