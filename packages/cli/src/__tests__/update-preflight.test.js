// `selva update` installs a channel's dist-tag, which can name an OLDER release than
// the installed one: stable after a beta, or a beta tag not yet moved past a stable
// promotion. Everything here decides before the app stops.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareReleases, dataFormatRefusal, npmEnvFor, pinMovesBack } from '../commands/pm2.js';
import { pm2HomeOf } from '../paths.js';

test('orders releases by semver precedence, prereleases included', () => {
	assert.equal(compareReleases('4.21.3', '4.22.0-beta.2'), -1);
	assert.equal(compareReleases('4.22.0', '4.22.0-beta.5'), 1);
	assert.equal(compareReleases('4.22.0-beta.10', '4.22.0-beta.9'), 1);
	assert.equal(compareReleases('4.22.0-beta.2', '4.22.0-beta.2'), 0);
	assert.equal(compareReleases('4.22.0-alpha.1', '4.22.0-beta.1'), -1);
});

test('refuses a release that cannot read the stored data format', () => {
	assert.match(
		dataFormatRefusal(3, { version: '4.21.3', dataFormat: 2 }),
		/reads data format 2, but this deployment is on format 3/
	);
	assert.equal(dataFormatRefusal(3, { version: '4.22.0', dataFormat: 3 }), null);
	assert.equal(dataFormatRefusal(2, { version: '4.22.0', dataFormat: 3 }), null);
});

test('keeps a newer pm2 when the release pins an older one', () => {
	assert.equal(pinMovesBack('7.2.0', '7.1.2'), true);
	assert.equal(pinMovesBack('^7.2.0', '7.1.2'), true);
	assert.equal(pinMovesBack('7.1.2', '7.2.0'), false);
	assert.equal(pinMovesBack(null, '7.1.2'), false);
});

test("npm gets .env's registry and proxy, and the shell's own values win", () => {
	const env = npmEnvFor(
		{
			NPM_CONFIG_REGISTRY: 'https://npm.internal',
			HTTPS_PROXY: 'http://proxy:3128',
			SELVA_AT_REST_KEY: 'secret'
		},
		{ PATH: '/usr/bin', HTTPS_PROXY: 'http://shell-proxy:3128' }
	);
	assert.equal(env.NPM_CONFIG_REGISTRY, 'https://npm.internal');
	assert.equal(env.HTTPS_PROXY, 'http://shell-proxy:3128');
	assert.equal(env.PATH, '/usr/bin');
	assert.equal(env.SELVA_AT_REST_KEY, undefined);
});

test('an empty PM2_HOME is the default daemon, as pm2 reads it', () => {
	assert.equal(
		pm2HomeOf({ PM2_HOME: '' }, '/home/selva', (a, b) => `${a}/${b}`),
		'/home/selva/.pm2'
	);
	assert.equal(pm2HomeOf({ PM2_HOME: '/srv/pm2' }, '/home/selva'), '/srv/pm2');
});
