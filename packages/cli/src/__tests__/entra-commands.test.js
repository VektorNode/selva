// `selva entra import-header-auth` and `selva entra add-password-admin`.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	addPasswordAdminCommand,
	formatImportResult,
	importHeaderAuthCommand,
	parseAddPasswordAdminArgs,
	refusal
} from '../commands/entra.js';
import * as cores from '../generated/entra.js';

const silent = () => Promise.reject(new Error('ECONNREFUSED'));
const answering = () => Promise.resolve({ ok: true });

const PASSWORD = 'correct horse battery';

/** Answers the prompts in order and records how often it was asked. */
function prompter(...answers) {
	const asked = [];
	const ask = async (message) => {
		asked.push(message);
		return answers.shift() ?? null;
	};
	return { ask, asked };
}

test('refuses other data, a missing DATA_PATH and a running instance', async () => {
	assert.match(
		await refusal({ SELVA_DATA_PROVIDER: 'supabase', DATA_PATH: './d' }, silent),
		/SELVA_DATA_PROVIDER=local/
	);
	assert.match(await refusal({}, silent), /DATA_PATH/);
	assert.match(await refusal({ DATA_PATH: './d' }, answering), /Stop it first/);
	assert.equal(await refusal({ DATA_PATH: './d' }, silent), null);
});

test('parses the email and --org in either order', () => {
	assert.deepEqual(parseAddPasswordAdminArgs(['--org', 'o1', 'a@b.test']), {
		email: 'a@b.test',
		orgId: 'o1'
	});
	assert.deepEqual(parseAddPasswordAdminArgs(['a@b.test']), {
		email: 'a@b.test',
		orgId: undefined
	});
});

test('add-password-admin asks twice and passes the password only to the core', async () => {
	const calls = [];
	const fake = {
		addPasswordAdmin: async (_env, input) => {
			calls.push(input);
			return { kind: 'ok', userId: 'u1', orgId: 'o1' };
		}
	};
	const { ask, asked } = prompter(PASSWORD, PASSWORD);

	const result = await addPasswordAdminCommand({}, { email: 'a@b.test' }, ask, fake);

	assert.equal(result.ok, true);
	assert.equal(asked.length, 2);
	assert.deepEqual(calls, [{ email: 'a@b.test', password: PASSWORD, orgId: undefined }]);
	assert.ok(!result.lines.join('\n').includes(PASSWORD));
	assert.match(result.lines.join('\n'), /Password sign-in is off.*ENTRA_PASSWORD_LOGIN=true/);

	const on = await addPasswordAdminCommand(
		{ ENTRA_PASSWORD_LOGIN: 'true' },
		{ email: 'a@b.test' },
		prompter(PASSWORD, PASSWORD).ask,
		fake
	);
	assert.match(on.lines.join('\n'), /Sign in with the password at \/login/);
});

test('add-password-admin writes nothing on a mismatch, a short password or a cancel', async () => {
	const fake = {
		addPasswordAdmin: async () => assert.fail('the core must not run')
	};
	const cases = [
		[[PASSWORD, 'something else'], /differ/],
		[['fourteen-chars', 'fourteen-chars'], /at least 15/],
		[[null], /Cancelled/],
		[[PASSWORD, null], /Cancelled/]
	];
	for (const [answers, message] of cases) {
		const result = await addPasswordAdminCommand(
			{},
			{ email: 'a@b.test' },
			prompter(...answers).ask,
			fake
		);
		assert.equal(result.ok, false);
		assert.match(result.lines.join('\n'), message);
		assert.ok(!result.lines.join('\n').includes(PASSWORD));
	}
	const bad = await addPasswordAdminCommand({}, { email: 'not-an-address' }, prompter().ask, fake);
	assert.match(bad.lines[0], /Usage/);
});

test('add-password-admin names a taken address and the org choices', async () => {
	const conflict = Object.assign(new Error('exists'), { statusCode: 409 });
	const taken = await addPasswordAdminCommand(
		{},
		{ email: 'a@b.test' },
		prompter(PASSWORD, PASSWORD).ask,
		{ addPasswordAdmin: () => Promise.reject(conflict) }
	);
	assert.match(taken.lines[0], /exists already/);

	const several = await addPasswordAdminCommand(
		{},
		{ email: 'a@b.test' },
		prompter(PASSWORD, PASSWORD).ask,
		{ addPasswordAdmin: async () => ({ kind: 'org_required' }) }
	);
	assert.match(several.lines[0], /--org/);
});

test('the import report lists each conflict by id and reason', () => {
	const text = formatImportResult({
		imported: ['u1'],
		alreadyPresent: [],
		conflicts: [
			{ userId: 'u2', reason: 'email_taken' },
			{ userId: 'u3', reason: 'no_identifier' }
		]
	}).join('\n');
	assert.match(text, /u2 {2}its address belongs to another account/);
	assert.match(text, /u3 {2}the entry has neither a UPN nor an email/);
});

// The bundled cores, against real files: proves `generated/entra.js` runs without dependencies.

const KEYS = {
	SELVA_HMAC_KEY: 'test-hmac-key-32-chars-min-length',
	SELVA_AT_REST_KEY: '0'.repeat(64),
	ENTRA_TENANT_ID: 'tenant'
};

test('the bundled import copies the allowlist and writes lastImport', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'selva-entra-cli-'));
	try {
		const id = '11111111-1111-4111-8111-111111111111';
		await writeFile(
			join(dir, 'header-allowlist.json'),
			JSON.stringify({
				users: [{ id, upn: 'alice@tenant.test', createdAt: '2025-01-01T00:00:00Z' }]
			})
		);
		const env = { ...KEYS, DATA_PATH: dir };

		const first = await importHeaderAuthCommand(env, cores);
		assert.match(first.lines[0], /1/);
		const users = JSON.parse(await readFile(join(dir, 'auth-users.json'), 'utf-8')).users;
		assert.deepEqual(
			users.map((u) => [u.id, u.email, u.passwordHash]),
			[[id, 'alice@tenant.test', null]]
		);
		const config = JSON.parse(await readFile(join(dir, 'entra-config.json'), 'utf-8'));
		assert.equal(config.lastImport.imported, 1);

		const second = await cores.importHeaderAuth(env);
		assert.deepEqual(second.alreadyPresent, [id]);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('the bundled password admin refuses an instance without an org', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'selva-entra-cli-'));
	try {
		const outcome = await cores.addPasswordAdmin(
			{ ...KEYS, DATA_PATH: dir },
			{ email: 'rescue@b.test', password: PASSWORD }
		);
		assert.deepEqual(outcome, { kind: 'no_org' });
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
