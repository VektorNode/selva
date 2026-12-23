// Entra as an auth provider in the CLI: the unattended scaffold and `selva doctor`.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectConfigFromEnv } from '../prompts.js';
import { checkEntra, checkProviders } from '../checks/config.js';

const ENTRA = {
	SELVA_AUTH_PROVIDER: 'entra',
	ENTRA_TENANT_ID: 'tenant',
	ENTRA_CLIENT_ID: 'client',
	ENTRA_CLIENT_SECRET: 'secret',
	ORIGIN: 'https://selva.example.com'
};

const reds = (checks) => checks.filter((c) => c.severity === 'red');

test('entra is a valid auth provider', () => {
	assert.deepEqual(checkProviders({ auth: 'entra', data: 'local', storage: 'local' }), []);
});

test('the scaffold takes the Entra settings and defaults data and storage to local', () => {
	const values = collectConfigFromEnv(ENTRA);
	assert.equal(values.SELVA_DATA_PROVIDER, 'local');
	assert.equal(values.SELVA_STORAGE_PROVIDER, 'local');
	assert.equal(values.ENTRA_TENANT_ID, 'tenant');
	assert.equal(values.ENTRA_CLIENT_SECRET, 'secret');
});

test('the scaffold refuses entra without its settings, an address, or with other data', () => {
	assert.throws(
		() => collectConfigFromEnv({ ...ENTRA, ENTRA_CLIENT_SECRET: '' }),
		/ENTRA_CLIENT_SECRET/
	);
	assert.throws(() => collectConfigFromEnv({ ...ENTRA, ORIGIN: '' }), /ENTRA_ORIGINS or ORIGIN/);
	assert.throws(
		() => collectConfigFromEnv({ ...ENTRA, SELVA_DATA_PROVIDER: 'supabase', ...SUPABASE_ENV }),
		/SELVA_DATA_PROVIDER=local/
	);
});

const SUPABASE_ENV = {
	SUPABASE_URL: 'https://project.supabase.co',
	SUPABASE_ANON_KEY: 'sb_publishable_x',
	SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x'
};

test('doctor passes a complete Entra setup and never prints the secret', () => {
	const checks = checkEntra(ENTRA, { auth: 'entra', data: 'local', storage: 'local' });
	assert.deepEqual(reds(checks), []);
	assert.ok(!checks.some((c) => c.line.includes('secret')));
});

test('doctor flags other data, a missing secret and two addresses under one ORIGIN', () => {
	const checks = checkEntra(
		{ ...ENTRA, ENTRA_CLIENT_SECRET: '', ENTRA_ORIGINS: 'https://a.example,https://b.example' },
		{ auth: 'entra', data: 'supabase', storage: 'local' }
	);
	const lines = reds(checks)
		.map((c) => c.line)
		.join('\n');
	assert.match(lines, /SELVA_DATA_PROVIDER=local/);
	assert.match(lines, /ENTRA_CLIENT_SECRET missing/);
	assert.match(lines, /lists several addresses/);
});

test('doctor wants the proxy headers when ORIGIN is unset', () => {
	const env = { ...ENTRA, ORIGIN: '', ENTRA_ORIGINS: 'https://a.example,https://b.example' };
	assert.match(
		reds(checkEntra(env, { auth: 'entra', data: 'local' }))
			.map((c) => c.line)
			.join(),
		/PROTOCOL_HEADER/
	);
	const ok = { ...env, PROTOCOL_HEADER: 'x-forwarded-proto', HOST_HEADER: 'x-forwarded-host' };
	assert.deepEqual(reds(checkEntra(ok, { auth: 'entra', data: 'local' })), []);
});
