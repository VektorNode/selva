import * as fs from 'node:fs/promises';
import type { LocalAuthUserStore } from '@selvajs/local-provider/auth';
import { ProviderError, type DirectoryImportSummary } from '@selvajs/platform';
import type { EntraConfigStore, EntraLinkStore } from './stores.js';

export { EntraConfigStore, EntraLinkStore } from './stores.js';

export interface HeaderImportResult {
	imported: string[];
	alreadyPresent: string[];
	conflicts: DirectoryImportSummary['conflicts'];
}

export interface HeaderImportDeps {
	users: LocalAuthUserStore;
	links: EntraLinkStore;
	config: EntraConfigStore;
}

/**
 * The header-auth row as the file holds it. Typed loosely on purpose: the file may be hand-edited,
 * and an entry without `upn` must land on the conflict list, not crash the import.
 */
interface AllowlistRow {
	id?: unknown;
	upn?: unknown;
	email?: unknown;
	createdAt?: unknown;
	lastLoginAt?: unknown;
	disabled?: unknown;
	claimedByUpn?: unknown;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

async function readAllowlist(allowlistPath: string): Promise<AllowlistRow[]> {
	let raw: string;
	try {
		raw = await fs.readFile(allowlistPath, 'utf-8');
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
			throw new Error(`No allowlist at ${allowlistPath}`, { cause: err });
		}
		throw err;
	}
	const parsed = JSON.parse(raw) as { users?: unknown };
	if (!Array.isArray(parsed.users)) throw new Error(`${allowlistPath} has no "users" list`);
	return parsed.users as AllowlistRow[];
}

/**
 * Copies each header-auth user into `auth-users.json` under the same id, so every membership and
 * permission row keeps pointing at them, and leaves a pending UPN match for their first Entra
 * sign-in. Repeatable: a user already present is skipped. Never writes the allowlist.
 */
export async function importHeaderAllowlist(
	deps: HeaderImportDeps,
	allowlistPath: string
): Promise<HeaderImportResult> {
	const rows = await readAllowlist(allowlistPath);
	const result: HeaderImportResult = { imported: [], alreadyPresent: [], conflicts: [] };

	for (const row of rows) {
		const id = text(row.id);
		if (!id) continue;
		if (await deps.users.findById(id)) {
			result.alreadyPresent.push(id);
			continue;
		}
		const upn = text(row.upn);
		const email = text(row.email) || upn;
		if (!email) {
			result.conflicts.push({ userId: id, reason: 'no_identifier' });
			continue;
		}
		try {
			await deps.users.importUser({
				id,
				email,
				createdAt: text(row.createdAt) || new Date().toISOString(),
				...(text(row.lastLoginAt) ? { lastLoginAt: text(row.lastLoginAt) } : {}),
				// No link exists yet, so nothing marks this disable as the directory's: a refresh
				// never lifts it.
				disabled: row.disabled === true
			});
		} catch (err) {
			if (err instanceof ProviderError && err.statusCode === 409) {
				result.conflicts.push({ userId: id, reason: 'email_taken' });
				continue;
			}
			throw err;
		}
		const signInName = (text(row.claimedByUpn) || upn).toLowerCase();
		if (signInName) {
			await deps.links.addPending({
				userId: id,
				upn: signInName,
				createdAt: new Date().toISOString()
			});
		}
		result.imported.push(id);
	}

	await deps.config.setLastImport({
		at: new Date().toISOString(),
		imported: result.imported.length,
		conflicts: result.conflicts
	});
	return result;
}
