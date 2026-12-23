// Two installs under one pm2 daemon, both named `selva-compute`.
//
// pm2 finds an app by name alone. An update of the second install stopped and
// started the first one's process; the second kept serving on replaced files, and
// the health check took its answer for the new version.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	appName,
	channelTag,
	foreignOwner,
	nameTakenMessage,
	requireOwnApp,
	stillAnswering
} from '../commands/pm2.js';

function install(ecosystem) {
	const dir = mkdtempSync(join(tmpdir(), 'selva-install-'));
	if (ecosystem !== undefined) writeFileSync(join(dir, 'ecosystem.config.cjs'), ecosystem);
	return dir;
}

const entry = (name, cwd) => ({ name, pm2_env: { status: 'online', pm_cwd: cwd } });
const same = (path) => path;

test('reads the app name the ecosystem file declares', () => {
	const dir = install(`module.exports = { apps: [{ name: 'selva-test' }] };`);
	try {
		assert.equal(appName(dir), 'selva-test');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('falls back to the scaffold name without a readable ecosystem file', () => {
	const missing = install();
	const broken = install('module.exports = {');
	try {
		assert.equal(appName(missing), 'selva-compute');
		assert.equal(appName(broken), 'selva-compute');
	} finally {
		rmSync(missing, { recursive: true, force: true });
		rmSync(broken, { recursive: true, force: true });
	}
});

test('names the other install when it owns the pm2 app', () => {
	const list = [entry('selva-compute', '/home/selva/selva')];
	assert.equal(
		foreignOwner(list, 'selva-compute', '/home/selva/selva-test', same),
		'/home/selva/selva'
	);
});

test('finds no foreign owner for its own app, an unknown app or a symlinked path', () => {
	const list = [entry('selva-compute', '/home/selva/selva')];
	assert.equal(foreignOwner(list, 'selva-compute', '/home/selva/selva', same), null);
	assert.equal(foreignOwner(list, 'selva-test', '/home/selva/selva-test', same), null);
	const resolve = (path) => (path === '/srv/current' ? '/home/selva/selva' : path);
	assert.equal(foreignOwner(list, 'selva-compute', '/srv/current', resolve), null);
});

test('refuses to act on an app another install owns, and says how to rename', () => {
	const dir = install(`module.exports = { apps: [{ name: 'selva-compute' }] };`);
	try {
		assert.throws(
			() => requireOwnApp(dir, [entry('selva-compute', '/home/selva/selva')]),
			/runs from \/home\/selva\/selva, not from this install.*its own `name`/s
		);
		assert.equal(requireOwnApp(dir, [entry('selva-compute', dir)]), 'selva-compute');
		// No pm2, or a list it could not read: nothing to refuse.
		assert.equal(requireOwnApp(dir, null), 'selva-compute');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

// A host can give each install its own daemon instead of its own name. Reached
// without its PM2_HOME, an install finds another's app in ~/.pm2, and renaming it
// would start a second copy there.
test('the refusal names the daemon it asked', () => {
	const message = nameTakenMessage(
		'selva-compute',
		'/home/selva/selva',
		'/home/selva/selva-test',
		'/home/selva/.pm2'
	);
	assert.match(message, /daemon at PM2_HOME=\/home\/selva\/\.pm2\./);
	assert.match(message, /own PM2_HOME.*do not rename/s);
});

// `npm update` follows semver: `^4.21.0-beta.15` matches the stable 4.21.3 but no
// 4.22.0 prerelease, so a beta install landed on stable while the admin UI moved it
// to the next beta.
test('updates to the tag of the channel the admin UI stored', () => {
	const dir = install();
	try {
		writeFileSync(join(dir, 'selva-channel.json'), '{ "channel": "beta" }');
		assert.equal(channelTag(dir, '4.21.3'), 'beta');
		writeFileSync(join(dir, 'selva-channel.json'), '{ "channel": "stable" }');
		assert.equal(channelTag(dir, '4.21.0-beta.15'), 'latest');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('without a stored channel, a beta install stays on beta', () => {
	const dir = install();
	try {
		assert.equal(channelTag(dir, '4.21.0-beta.15'), 'beta');
		assert.equal(channelTag(dir, '4.21.3'), 'latest');
		assert.equal(channelTag(dir, undefined), 'latest');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('a port that goes silent after the stop is stopped', async () => {
	let calls = 0;
	const probe = async () => {
		if (++calls > 2) throw new Error('ECONNREFUSED');
		return { ok: true };
	};
	assert.equal(await stillAnswering({ PORT: '3001' }, 15, probe, 0), false);
	assert.equal(calls, 3);
});

test('a port that keeps answering is not stopped, whatever the status', async () => {
	const probe = async () => ({ ok: false, status: 503 });
	assert.equal(await stillAnswering({ PORT: '3001' }, 3, probe, 0), true);
});
