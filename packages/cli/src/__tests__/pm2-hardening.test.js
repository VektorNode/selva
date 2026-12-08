// The pm2 wrappers decide which process to stop or start by reading `pm2 jlist`. A list
// they could not read used to pass as "no foreign owner", a child killed by a signal
// used to pass as exit 0, and a deployment path with spaces never reached pm2 on Windows.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchRelease, parseJlist, pm2List, runPm2, runStop } from '../commands/pm2.js';
import { fakeDeployment, launcher, useFakeNpm } from './fake-tools.js';

const spinner = { start() {}, stop() {} };

test('reads the list whole, or behind a banner line', () => {
	const list = '[{"name":"a"}]';
	assert.deepEqual(parseJlist(list), [{ name: 'a' }]);
	assert.deepEqual(parseJlist(`  ${list}\r\n`), [{ name: 'a' }]);
	assert.deepEqual(parseJlist(`[PM2][WARN] out-of-date\n${list}\n`), [{ name: 'a' }]);
});

test('anything that is not a list is no list', () => {
	assert.equal(parseJlist(''), null);
	assert.equal(parseJlist(undefined), null);
	assert.equal(parseJlist('not json'), null);
	assert.equal(parseJlist('{"name":"a"}'), null);
	assert.equal(parseJlist('[PM2][WARN] only a banner'), null);
});

test('pm2 answering with garbage or an error is not an empty process table', async (t) => {
	for (const jlist of ['garbage', 'fail']) {
		const d = await fakeDeployment({ jlist });
		t.after(d.cleanup);
		assert.throws(() => pm2List(d.dir), /Could not read pm2's process list/, jlist);
	}
});

test('a list behind a banner line is read from a path with spaces', async (t) => {
	const d = await fakeDeployment({ jlist: 'banner' });
	t.after(d.cleanup);
	assert.deepEqual(
		pm2List(d.dir).map((proc) => proc.name),
		['selva-compute']
	);
});

test('stop refuses on a list it cannot read, and stops nothing', async (t) => {
	const cwd = process.cwd();
	t.after(() => process.chdir(cwd));
	const d = await fakeDeployment({ jlist: 'garbage' });
	t.after(d.cleanup);
	t.mock.method(process, 'exit', (code) => {
		throw new Error(`exit ${code}`);
	});
	process.chdir(d.dir);

	await assert.rejects(runStop(), /Could not read pm2's process list/);
	assert.equal(
		d.calls().some(([, cmd]) => cmd === 'stop'),
		false
	);
});

test('stop refuses on an app another install owns', async (t) => {
	const cwd = process.cwd();
	t.after(() => process.chdir(cwd));
	const d = await fakeDeployment({
		apps: { 'selva-compute': { status: 'online', cwd: join(tmpdir(), 'elsewhere') } }
	});
	t.after(d.cleanup);
	t.mock.method(process, 'exit', (code) => {
		throw new Error(`exit ${code}`);
	});
	process.chdir(d.dir);

	await assert.rejects(runStop(), /not from this install/);
});

test('a child killed by a signal is not a success', (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'selva-signal-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const script = join(dir, 'die.cjs');
	writeFileSync(script, "process.kill(process.pid, 'SIGKILL');\n");
	const bin = launcher(join(dir, 'die'), script);

	assert.notEqual(runPm2(dir, ['stop'], { inherit: false, bin }), 0);
});

test('pm2 runs from a path with spaces, arguments intact', async (t) => {
	const d = await fakeDeployment();
	t.after(d.cleanup);

	assert.equal(runPm2(d.dir, ['stop', 'selva-compute'], { inherit: false }), 0);
	assert.deepEqual(d.calls().at(-1), ['pm2', 'stop', 'selva-compute']);
	assert.equal(d.state().apps['selva-compute'].status, 'stopped');
});

test('a hung pm2 is cut off with a message, not waited on forever', (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'selva-hang-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const script = join(dir, 'hang.cjs');
	// Short enough that a grandchild outliving the kill cannot hold the test run.
	writeFileSync(script, 'setTimeout(() => {}, 1500);\n');
	const bin = launcher(join(dir, 'hang'), script);

	// Not run from `dir`: Windows cannot delete the working directory of a straggler.
	assert.throws(
		() => runPm2(tmpdir(), ['jlist'], { inherit: true, bin, timeout: 300 }),
		/did not answer within 0\.3s/
	);
});

test('a release npm lists but has yet to serve is waited for', async (t) => {
	const d = await fakeDeployment({ npm: { cache: 'e404' } });
	t.after(d.cleanup);
	useFakeNpm(t, d);

	const result = await fetchRelease(d.dir, ['x@latest'], process.env, spinner, 3, 0);

	assert.equal(d.calls().length, 3);
	assert.equal(result.pending, true);
	assert.match(result.stderr, /E404/);
});

test('any other npm error stops the wait at once and is shown', async (t) => {
	const d = await fakeDeployment({ npm: { cache: 'e403' } });
	t.after(d.cleanup);
	useFakeNpm(t, d);

	const result = await fetchRelease(d.dir, ['x@latest'], process.env, spinner, 3, 0);

	assert.equal(d.calls().length, 1);
	assert.equal(result.pending, false);
	assert.match(result.stderr, /E403/);
});

test('a served release needs no waiting', async (t) => {
	const d = await fakeDeployment();
	t.after(d.cleanup);
	useFakeNpm(t, d);

	assert.equal(await fetchRelease(d.dir, ['x@latest'], process.env, spinner, 3, 0), null);
	assert.equal(d.calls().length, 1);
});
