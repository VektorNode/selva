/**
 * Timestamp prefix of the newest file in `supabase/migrations/`. Bump this
 * whenever a migration is added — `migration-head.test.ts` asserts it
 * matches the migrations directory, so CI catches drift.
 */
export const EXPECTED_MIGRATION_HEAD = '20261120150000';

/**
 * The oldest head this build runs on; the handshake fails below it. Raise it with
 * every migration that adds a column: the stores select columns by name, so an
 * older database fails those reads. It may stay behind
 * {@link EXPECTED_MIGRATION_HEAD} only for a migration the app runs without.
 */
export const REQUIRED_MIGRATION_HEAD = '20261120150000';
