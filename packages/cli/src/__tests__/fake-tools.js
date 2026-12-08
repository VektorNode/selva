// Fake pm2 and npm executables for tests that drive the real commands. Their
// behaviour is the `state` object in state.json; every call is appended to
// calls.log. Not a test file: the runner only picks up `*.test.js`.

/* eslint-disable no-console -- the fakes run as separate processes and answer on stdout/stderr */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

function pm2Main(root) {
	const fs = process.getBuiltinModule('node:fs');
	const path = process.getBuiltinModule('node:path');
	const file = path.join(root, 'state.json');
	const state = JSON.parse(fs.readFileSync(file, 'utf8'));
	const args = process.argv.slice(2);
	fs.appendFileSync(path.join(root, 'calls.log'), JSON.stringify(['pm2', ...args]) + '\n');
	const fail = (message) => {
		console.error(message);
		process.exit(1);
	};
	const [cmd, name] = args;
	if (cmd === 'ping') {
		console.log('[PM2] pong');
	} else if (cmd === 'jlist') {
		const list = JSON.stringify(
			Object.entries(state.apps).map(([n, a]) => ({
				name: n,
				pm2_env: { status: a.status, pm_cwd: a.cwd }
			}))
		);
		if (state.jlist === 'garbage') console.log('not json at all');
		else if (state.jlist === 'fail') fail('daemon exploded');
		else if (state.jlist === 'banner') console.log('[PM2][WARN] advisory\n' + list);
		else console.log(list);
	} else if (cmd === 'stop' || cmd === 'start' || cmd === 'restart') {
		if (cmd !== 'stop' && state.startFails) fail('start refused');
		if (name === 'ecosystem.config.cjs') {
			state.apps['selva-compute'] = { status: 'online', cwd: process.cwd() };
		} else if (!state.apps[name]) {
			fail(`[PM2][ERROR] ${cmd === 'stop' ? 'Process or Namespace' : 'Script not found:'} ${name}`);
		} else {
			state.apps[name].status = cmd === 'stop' ? 'stopped' : 'online';
		}
		fs.writeFileSync(file, JSON.stringify(state));
	}
}

function npmMain(root) {
	const fs = process.getBuiltinModule('node:fs');
	const path = process.getBuiltinModule('node:path');
	const { npm } = JSON.parse(fs.readFileSync(path.join(root, 'state.json'), 'utf8'));
	const args = process.argv.slice(2);
	fs.appendFileSync(path.join(root, 'calls.log'), JSON.stringify(['npm', ...args]) + '\n');
	const fail = (message) => {
		console.error(message);
		process.exit(1);
	};
	const [cmd] = args;
	if (cmd === 'view') {
		if (npm.view === 'fail') fail('npm error code ENOTFOUND\nnpm error network request failed');
		console.log(JSON.stringify({ version: npm.view, 'selva.dataFormat': 1 }));
	} else if (cmd === 'cache') {
		if (npm.cache === 'e403') fail('npm error code E403\nnpm error 403 Forbidden');
		if (npm.cache === 'e404') fail('npm error code E404\nnpm error 404 Not Found');
	} else if (cmd === 'install') {
		if (npm.install === 'partial-fail') {
			// A killed install: package.json already rewritten, tree half written.
			const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
			pkg.dependencies['@selvajs/selva'] = '^9.9.9';
			fs.writeFileSync('package.json', JSON.stringify(pkg));
			fs.writeFileSync('package-lock.json', '{"lock":"HALF"}');
			fs.mkdirSync(path.join('node_modules', 'half-written'), { recursive: true });
			fail('npm error code ECONNRESET\nnpm error network aborted');
		}
		if (npm.install === 'fail') fail('npm error code ETARGET\nnpm error notarget');
		// A real install restores pm2 and the packages into a fresh tree.
		const stash = 'node_modules.selva-migrate-bak';
		if (fs.existsSync(path.join(stash, '.bin'))) {
			fs.cpSync(path.join(stash, '.bin'), path.join('node_modules', '.bin'), { recursive: true });
		}
		for (const pkg of ['selva', 'cli']) {
			const dir = path.join('node_modules', '@selvajs', pkg);
			fs.mkdirSync(dir, { recursive: true });
			fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: npm.view }));
		}
	}
}

/** An executable `path` that runs the Node `script`; returns its real path (`.cmd` on Windows). */
export function launcher(path, script) {
	const win = process.platform === 'win32';
	const file = win ? `${path}.cmd` : path;
	writeFileSync(
		file,
		win
			? `@"${process.execPath}" "${script}" %*\r\n`
			: `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
		{ mode: 0o755 }
	);
	return file;
}

function script(root, name, main) {
	const file = join(root, `${name}.cjs`);
	writeFileSync(file, `(${main.toString()})(${JSON.stringify(root)});\n`);
	return file;
}

/** A port nothing listens on. */
export async function freePort() {
	const server = createServer();
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address();
	await new Promise((resolve) => server.close(resolve));
	return port;
}

/**
 * A deployment directory (with a space in its path) whose node_modules holds a fake pm2,
 * plus a `bin` directory holding a fake npm. `apps` is the daemon's process table.
 */
export async function fakeDeployment({ apps, npm = {}, jlist, env = '' } = {}) {
	const root = mkdtempSync(join(tmpdir(), 'selva-fake-'));
	const dir = join(root, 'my deploy');
	const bin = join(root, 'bin');
	mkdirSync(join(dir, 'node_modules', '.bin'), { recursive: true });
	mkdirSync(join(dir, 'node_modules', '@selvajs', 'selva'), { recursive: true });
	mkdirSync(join(dir, 'node_modules', '@selvajs', 'cli'), { recursive: true });
	mkdirSync(bin);

	writeFileSync(join(dir, 'node_modules', 'MARKER'), 'original tree\n');
	writeFileSync(
		join(dir, 'node_modules', '@selvajs', 'selva', 'package.json'),
		JSON.stringify({ version: '4.21.0' })
	);
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({
			name: 'deploy',
			dependencies: { '@selvajs/selva': '^4.21.0', pm2: '7.1.2' }
		})
	);
	writeFileSync(join(dir, 'package-lock.json'), '{"lock":"ORIGINAL"}');
	writeFileSync(join(dir, '.env'), `PORT=${await freePort()}\nHOST=127.0.0.1\n${env}`);
	writeFileSync(
		join(dir, 'ecosystem.config.cjs'),
		"module.exports = { apps: [{ name: 'selva-compute' }] };\n"
	);

	launcher(join(dir, 'node_modules', '.bin', 'pm2'), script(root, 'pm2', pm2Main));
	launcher(join(bin, 'npm'), script(root, 'npm', npmMain));

	const stateFile = join(root, 'state.json');
	const write = (state) => writeFileSync(stateFile, JSON.stringify(state));
	const read = () => JSON.parse(readFileSync(stateFile, 'utf8'));
	write({
		apps: apps ?? { 'selva-compute': { status: 'online', cwd: dir } },
		npm: { view: '4.22.0', cache: 'ok', install: 'ok', ...npm },
		jlist
	});

	return {
		root,
		dir,
		bin,
		state: read,
		/** `[tool, ...args]` for every call, oldest first. */
		calls: () =>
			existsSync(join(root, 'calls.log'))
				? readFileSync(join(root, 'calls.log'), 'utf8')
						.trim()
						.split('\n')
						.map((line) => JSON.parse(line))
				: [],
		cleanup: () => rmSync(root, { recursive: true, force: true })
	};
}

/** Puts the fake npm first on PATH until the test ends. */
export function useFakeNpm(t, deployment) {
	const previous = process.env.PATH;
	process.env.PATH = `${deployment.bin}${delimiter}${previous}`;
	t.after(() => {
		process.env.PATH = previous;
	});
}

/** Restores `process.exitCode` when the test ends, so a failure the test provokes is not the file's. */
export function keepExitCode(t) {
	const previous = process.exitCode;
	t.after(() => {
		process.exitCode = previous;
	});
}
