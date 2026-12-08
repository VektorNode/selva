// The scaffolder runs once, unattended or half-watched, and what it writes is the
// deployment's root keys. These cover the ways it used to lose them or ship a
// config that only failed after `npm install`.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { runCreate } from '../commands/create.js';
import { setupUrlFor } from '../commands/setup-url.js';
import { collectConfig, collectConfigFromEnv } from '../prompts.js';
import { parseEnv } from '../env.js';
import { KEY_PLACEHOLDER } from '../secrets.js';
import {
	buildDeploymentPackageJson,
	isFloatingPin,
	isPrereleasePin,
	resolveSelvaPins
} from '../deployment-package.js';

const ENTRA = {
	SELVA_AUTH_PROVIDER: 'entra',
	ENTRA_TENANT_ID: 'tenant',
	ENTRA_CLIENT_ID: 'client',
	ENTRA_CLIENT_SECRET: 'secret',
	ORIGIN: 'https://selva.example.com'
};

const SUPABASE = {
	SUPABASE_URL: 'https://project.supabase.co',
	SUPABASE_ANON_KEY: 'sb_publishable_x',
	SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x'
};

// ── Arguments ───────────────────────────────────────────────────────────

async function printed(fn) {
	const lines = [];
	const info = console.info;
	console.info = (...args) => lines.push(args.join(' '));
	try {
		await fn();
	} finally {
		console.info = info;
	}
	return lines.join('\n');
}

test('-h and --help print usage instead of scaffolding a directory named -h', async () => {
	for (const flag of ['-h', '--help']) {
		assert.match(await printed(() => runCreate([flag])), /^Usage: npx @selvajs\/cli <directory>/);
	}
});

test('-v and --version print the package version', async () => {
	const { version } = JSON.parse(
		readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
	);
	for (const flag of ['-v', '--version']) {
		assert.equal((await printed(() => runCreate([flag]))).trim(), version);
	}
});

test('an unknown short or long flag is rejected, not taken as the directory', async () => {
	await assert.rejects(() => runCreate(['-f']), /Unknown flag: -f/);
	await assert.rejects(() => runCreate(['deploy', '-x']), /Unknown flag: -x/);
	await assert.rejects(() => runCreate(['--bogus']), /Unknown flag: --bogus/);
});

// ── Config validation ───────────────────────────────────────────────────

test('a newline in a secret names the key, before anything is installed', () => {
	assert.throws(
		() => collectConfigFromEnv({ ...ENTRA, ENTRA_CLIENT_SECRET: 'abc\ndef' }),
		/ENTRA_CLIENT_SECRET must not contain control characters or newlines/
	);
	assert.throws(
		() => collectConfigFromEnv({ ORIGIN: 'https://a.com\nSELVA_HMAC_KEY=evil' }),
		/ORIGIN must not contain control characters/
	);
	assert.throws(
		() => collectConfigFromEnv({ DATA_PATH: './data\tx' }),
		/DATA_PATH must not contain control characters/
	);
});

test('surrounding whitespace is trimmed from every answer', () => {
	const v = collectConfigFromEnv({
		...ENTRA,
		ENTRA_CLIENT_SECRET: '  secret\n',
		ORIGIN: ' https://selva.example.com ',
		BOOTSTRAP_INSTANCE_ADMIN_EMAIL: ' a@b.co \n'
	});
	assert.equal(v.ENTRA_CLIENT_SECRET, 'secret');
	assert.equal(v.ORIGIN, 'https://selva.example.com');
	assert.equal(v.BOOTSTRAP_INSTANCE_ADMIN_EMAIL, 'a@b.co');
});

test('ORIGIN must be an http(s) URL with no path', () => {
	for (const bad of ['localhost:3000', 'ftp://x.com', 'mailto:a@b.co', 'https://a.com/app']) {
		assert.throws(() => collectConfigFromEnv({ ORIGIN: bad }), /ORIGIN /, bad);
	}
	assert.throws(() => collectConfigFromEnv({ ORIGIN: 'https://u:p@a.com' }), /ORIGIN /);
	assert.throws(() => collectConfigFromEnv({ ORIGIN: 'https://a.com/' }), /trailing slash/);
});

test('the scheme is compared case-insensitively and stored lowercase', () => {
	assert.equal(collectConfigFromEnv({ ORIGIN: 'HTTPS://A.COM' }).ORIGIN, 'https://a.com');
	assert.equal(collectConfigFromEnv({ ORIGIN: 'http://a.com:8080' }).ORIGIN, 'http://a.com:8080');
});

test('SUPABASE_URL must be an http(s) URL', () => {
	for (const bad of ['foo:bar', 'ftp://x.supabase.co', 'x.supabase.co']) {
		assert.throws(
			() =>
				collectConfigFromEnv({ SELVA_AUTH_PROVIDER: 'supabase', ...SUPABASE, SUPABASE_URL: bad }),
			/SUPABASE_URL /,
			bad
		);
	}
});

test('entra with supabase storage is refused, as the prompts force storage local', () => {
	assert.throws(
		() =>
			collectConfigFromEnv({
				...ENTRA,
				SELVA_STORAGE_PROVIDER: 'supabase',
				...SUPABASE
			}),
		/SELVA_STORAGE_PROVIDER=local/
	);
});

test(
	'prompting without a terminal fails with the flag to pass',
	{ skip: process.stdin.isTTY },
	async () => {
		await assert.rejects(() => collectConfig({ mode: 'create' }), /Pass --yes/);
		await assert.rejects(() => collectConfig({ mode: 'init' }), /needs a terminal/);
	}
);

// ── Pins ────────────────────────────────────────────────────────────────

const stubResolve = () => '9.9.9';

test('non-registry specs are left alone', () => {
	for (const pin of [
		'file:../selva',
		'link:../selva',
		'workspace:*',
		'github:VektorNode/selva#main',
		'git+https://example.com/selva.git',
		'../selva'
	]) {
		const { pins } = resolveSelvaPins({ '@selvajs/selva': pin, '@selvajs/cli': pin }, stubResolve);
		assert.equal(pins['@selvajs/selva'], pin);
		assert.equal(pins['@selvajs/cli'], pin);
		assert.ok(!isFloatingPin(pin), `${pin} is not a moving dist-tag`);
	}
});

test('a beta or next dist-tag resolves on its own channel instead of moving to stable', () => {
	const byTag = (_name, tag) => (tag === 'latest' ? '9.9.9' : `10.0.0-${tag}.1`);
	const failing = () => {
		throw new Error('offline');
	};
	for (const tag of ['beta', 'next']) {
		const { pins } = resolveSelvaPins({ '@selvajs/selva': tag }, byTag);
		assert.equal(pins['@selvajs/selva'], `^10.0.0-${tag}.1`);
		// Offline, the tag is kept rather than replaced by `latest`.
		assert.equal(resolveSelvaPins({ '@selvajs/selva': tag }, failing).pins['@selvajs/selva'], tag);
	}
	assert.ok(!isPrereleasePin('latest'));
	assert.ok(!isPrereleasePin('*'));
});

test('the <5.0.0-0 range idiom is not a prerelease pin', () => {
	assert.ok(!isPrereleasePin('>=4.0.0 <5.0.0-0'));
	assert.ok(!isPrereleasePin('<5.0.0-0'));
	assert.ok(isPrereleasePin('^4.8.0-beta.11'));
	assert.ok(isPrereleasePin('>=4.8.0-rc.1 <5.0.0-0'));
	assert.equal(
		resolveSelvaPins({ '@selvajs/selva': '>=4.0.0 <5.0.0-0' }, stubResolve).pins['@selvajs/selva'],
		'^9.9.9'
	);
});

test('a dependency named like an Object.prototype member is not a pin override', () => {
	const pkg = buildDeploymentPackageJson({
		name: 'x',
		dependencies: { constructor: '^1', toString: '1' }
	});
	assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@selvajs/cli', '@selvajs/selva', 'pm2']);
});

// ── Setup link ──────────────────────────────────────────────────────────

test('the setup link is refused for the template placeholder key', () => {
	const { url, error } = setupUrlFor({ SELVA_HMAC_KEY: KEY_PLACEHOLDER });
	assert.equal(url, undefined);
	assert.match(error, /placeholder/);
});

test('the setup link is refused for an origin without a scheme', () => {
	assert.match(
		setupUrlFor({ SELVA_HMAC_KEY: 'k'.repeat(64), ORIGIN: 'selva.example.com' }).error,
		/ORIGIN/
	);
	assert.match(
		setupUrlFor({ SELVA_HMAC_KEY: 'k'.repeat(64), ORIGIN: 'localhost:3000' }).error,
		/ORIGIN/
	);
	assert.match(
		setupUrlFor({ SELVA_HMAC_KEY: 'k'.repeat(64), ORIGIN: 'https://selva.example.com' }).url,
		/^https:\/\/selva\.example\.com\/setup\?token=/
	);
});

// ── Re-running over an existing deployment ──────────────────────────────

// `npm view` fails and no install runs, so no test depends on the network.
function withFakeNpm(fn) {
	const bin = mkdtempSync(join(tmpdir(), 'selva-fake-npm-'));
	writeFileSync(join(bin, 'npm.cmd'), '@exit /b 1\r\n');
	writeFileSync(join(bin, 'npm'), '#!/bin/sh\nexit 1\n');
	chmodSync(join(bin, 'npm'), 0o755);
	const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
	const saved = process.env[pathKey];
	process.env[pathKey] = bin + delimiter + saved;
	return fn().finally(() => {
		process.env[pathKey] = saved;
		rmSync(bin, { recursive: true, force: true });
	});
}

const withDir = async (fn) => {
	const dir = mkdtempSync(join(tmpdir(), 'selva-create-'));
	try {
		return await fn(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

const scaffold = (target, ...flags) =>
	withFakeNpm(() => printed(() => runCreate([target, '--yes', '--skip-install', ...flags])));

test('--force keeps the root keys and backs up the .env it replaces', async () => {
	await withDir(async (dir) => {
		const target = join(dir, 'app');
		await scaffold(target);
		const first = parseEnv(readFileSync(join(target, '.env'), 'utf8'));
		assert.match(first.SELVA_HMAC_KEY, /^[0-9a-f]{64}$/);

		await scaffold(target, '--force');
		const second = parseEnv(readFileSync(join(target, '.env'), 'utf8'));
		assert.equal(second.SELVA_HMAC_KEY, first.SELVA_HMAC_KEY);
		assert.equal(second.SELVA_AT_REST_KEY, first.SELVA_AT_REST_KEY);

		const backups = readdirSync(target).filter((f) => /^\.env\..+\.bak$/.test(f));
		assert.equal(backups.length, 1);
		assert.equal(
			parseEnv(readFileSync(join(target, backups[0]), 'utf8')).SELVA_HMAC_KEY,
			first.SELVA_HMAC_KEY
		);
	});
});

test('a placeholder key in an existing .env is replaced, a real one is not', async () => {
	await withDir(async (dir) => {
		writeFileSync(
			join(dir, '.env'),
			`SELVA_HMAC_KEY=${KEY_PLACEHOLDER}\nSELVA_AT_REST_KEY=${'a'.repeat(64)}\n`
		);
		await scaffold(dir, '--force');
		const env = parseEnv(readFileSync(join(dir, '.env'), 'utf8'));
		assert.match(env.SELVA_HMAC_KEY, /^[0-9a-f]{64}$/);
		assert.equal(env.SELVA_AT_REST_KEY, 'a'.repeat(64));
	});
});

test('a skipped install still leaves .env and package.json, with the pins left as dist-tags', async () => {
	await withDir(async (dir) => {
		const target = join(dir, 'app');
		await scaffold(target);
		assert.ok(existsSync(join(target, '.env')));
		assert.ok(existsSync(join(target, 'package.json')));
		assert.ok(!existsSync(join(target, 'ecosystem.config.cjs')));
		const pkg = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'));
		assert.equal(pkg.dependencies['@selvajs/selva'], 'latest');
		assert.ok(parseEnv(readFileSync(join(target, '.env'), 'utf8')).SELVA_HMAC_KEY);
	});
});

test('re-running once the runtime is installed completes the scaffold with the same keys', async () => {
	await withDir(async (dir) => {
		const target = join(dir, 'app');
		await scaffold(target);
		const before = parseEnv(readFileSync(join(target, '.env'), 'utf8'));

		const templates = join(target, 'node_modules', '@selvajs', 'selva', 'templates');
		mkdirSync(templates, { recursive: true });
		writeFileSync(join(templates, '.env.example'), 'BODY_SIZE_LIMIT=256M\n');
		writeFileSync(join(templates, 'ecosystem.config.cjs'), 'module.exports = {};\n');

		await scaffold(target, '--force');
		const after = parseEnv(readFileSync(join(target, '.env'), 'utf8'));
		assert.equal(after.SELVA_HMAC_KEY, before.SELVA_HMAC_KEY);
		assert.equal(after.BODY_SIZE_LIMIT, '256M');
		assert.ok(existsSync(join(target, 'ecosystem.config.cjs')));
	});
});

test('the .gitignore covers .env backups, and an older one is extended, not replaced', async () => {
	await withDir(async (dir) => {
		const target = join(dir, 'app');
		await scaffold(target);
		const lines = readFileSync(join(target, '.gitignore'), 'utf8').split('\n');
		for (const entry of ['.env', '.env.*', '*.bak']) assert.ok(lines.includes(entry), entry);

		writeFileSync(join(target, '.gitignore'), 'node_modules/\n.env\nmy-notes.txt');
		await scaffold(target, '--force');
		const merged = readFileSync(join(target, '.gitignore'), 'utf8').split('\n');
		assert.ok(merged.includes('my-notes.txt'));
		assert.ok(merged.includes('.env.*'));
		assert.equal(merged.filter((l) => l === '.env').length, 1);
	});
});

test('the target directory is not created when the config is refused', async () => {
	await withDir(async (dir) => {
		const target = join(dir, 'app');
		const saved = process.env.ORIGIN;
		process.env.ORIGIN = 'not a url';
		try {
			await assert.rejects(() => scaffold(target), /ORIGIN must be a valid URL/);
		} finally {
			if (saved === undefined) delete process.env.ORIGIN;
			else process.env.ORIGIN = saved;
		}
		assert.ok(!existsSync(target));
	});
});
