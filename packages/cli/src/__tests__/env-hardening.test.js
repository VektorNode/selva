import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeEnvValue, parseEnv, renameEnvKeys, setEnvValues } from '../env.js';
import { planEnvMigration } from '../env-migration.js';
import { backupPathFor, backupStamp, freeBackupStamp } from '../commands/migrate.js';
import { satisfiesNodeRange } from '../node-range.js';

const BS = '\\';

test('every encoded value reads back unchanged through Node', () => {
	const values = [
		`O'Brien${BS}new`,
		`C:${BS}Users${BS}O'Neil${BS}new`,
		`it's a${BS}nb`,
		'a\'b"c`d',
		'{"json": "x\'y`"}',
		'with # hash',
		' lead',
		'x=y',
		`${BS}${BS}`
	];
	for (const value of values) {
		assert.equal(parseEnv(`K=${encodeEnvValue(value)}`).K, value, JSON.stringify(value));
	}
});

test('a carriage return or newline is refused, not written', () => {
	assert.throws(() => encodeEnvValue('a\rb'), /Multi-line/);
	assert.throws(() => encodeEnvValue('a\nb'), /Multi-line/);
});

test('an edit Node would read differently is refused', () => {
	// `K= ` swallows the next line, so an appended key would become SMTP_PASSWORD's value.
	assert.throws(
		() => setEnvValues('SMTP_PASSWORD= ', { SELVA_HMAC_KEY_PREVIOUS: 'old' }),
		/Refusing/
	);
	// A key inside a multi-line quoted value is not a key.
	assert.throws(() => setEnvValues("B='multi\nK=inside\nend'\n", { K: 'new' }), /Refusing/);
});

test('a blank new name does not shadow the old one it replaces', () => {
	const { text, changes } = renameEnvKeys('OLD=10\nNEW=\n', { OLD: 'NEW' });
	assert.deepEqual(changes, [['OLD', 'NEW', 'renamed']]);
	assert.equal(parseEnv(text).NEW, '10');
});

test('an `export`ed old name is renamed too', () => {
	const { text } = renameEnvKeys('export OLD=1\n', { OLD: 'NEW' });
	assert.equal(parseEnv(text).NEW, '1');
});

test('inherited object keys are never treated as renames', () => {
	assert.deepEqual(renameEnvKeys('constructor=1\n', {}).changes, []);
});

test('a blank legacy value stays unset rather than being rewritten', () => {
	const plan = planEnvMigration('SMTP_SECURE=\n');
	assert.deepEqual(plan.mismatches, []);
	assert.equal(parseEnv(plan.text).SMTP_SECURE, '');
});

test('two backups within one second get distinct names', () => {
	const dir = mkdtempSync(join(tmpdir(), 'selva-bak-'));
	const envPath = join(dir, '.env');
	const now = new Date('2026-12-08T10:00:00.400Z');
	writeFileSync(backupPathFor(envPath, backupStamp(now)), 'first');
	const stamp = freeBackupStamp([envPath], now);
	assert.notEqual(stamp, backupStamp(now));
	assert.equal(stamp, '2026-12-08T10-00-01');
});

test('partial versions span their range, as semver reads them', () => {
	assert.equal(satisfiesNodeRange('22.5.0', '~22'), true);
	assert.equal(satisfiesNodeRange('22.5.0', '<=22'), true);
	assert.equal(satisfiesNodeRange('22.5.0', '>22'), false);
	assert.equal(satisfiesNodeRange('23.0.0', '>22'), true);
	assert.equal(satisfiesNodeRange('22.5.0', '<=22.4'), false);
	assert.equal(satisfiesNodeRange('22.4.9', '<=22.4'), true);
});

test('a range with an unparseable clause is unknown, never a false failure', () => {
	assert.equal(satisfiesNodeRange('23.1.0', '22.0.0 - 24.0.0'), null);
});
