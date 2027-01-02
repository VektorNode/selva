/**
 * Drift guard for the app↔DB schema handshake (audit O3).
 *
 * `EXPECTED_MIGRATION_HEAD` is a hand-maintained constant; this test derives
 * the real head from the migrations directory so CI fails the moment someone
 * adds a migration without bumping the constant. Runs without a live stack.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPECTED_MIGRATION_HEAD, REQUIRED_MIGRATION_HEAD } from '../migrationHead.js';
import { migratedDb } from './pglite-harness.js';

const MIGRATIONS_DIR = join(
	dirname(fileURLToPath(import.meta.url)),
	'..',
	'..',
	'..',
	'supabase',
	'migrations'
);

describe('EXPECTED_MIGRATION_HEAD', () => {
	it('matches the newest migration in supabase/migrations/', () => {
		const stamps = readdirSync(MIGRATIONS_DIR)
			.filter((f) => /^\d{14}_.+\.sql$/.test(f))
			.map((f) => f.slice(0, 14))
			.sort();
		expect(stamps.length).toBeGreaterThan(0);
		expect(EXPECTED_MIGRATION_HEAD).toBe(stamps[stamps.length - 1]);
		// The floor names a real migration at or below the newest.
		expect(stamps).toContain(REQUIRED_MIGRATION_HEAD);
		expect(REQUIRED_MIGRATION_HEAD <= EXPECTED_MIGRATION_HEAD).toBe(true);
	});
});

describe('REQUIRED_MIGRATION_HEAD', () => {
	async function columnsAt(head: string): Promise<string[]> {
		const db = await migratedDb(head);
		const { rows } = await db.query<{ column: string }>(
			`select table_name || '.' || column_name as column
			 from information_schema.columns where table_schema = 'selva'`
		);
		await db.close();
		return rows.map((row) => row.column);
	}

	// PostgREST refuses a whole select over one unknown column, so a floor below the migration
	// that adds it passes the handshake and then fails every read of that table.
	it('has every column the newest schema has', async () => {
		const [floor, newest] = await Promise.all([
			columnsAt(REQUIRED_MIGRATION_HEAD),
			columnsAt(EXPECTED_MIGRATION_HEAD)
		]);
		expect(newest.length).toBeGreaterThan(0);
		expect(newest.filter((column) => !floor.includes(column))).toEqual([]);
	});
});
