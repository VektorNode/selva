// Entry for the CLI's bundled `selva entra` commands (scripts/generate-cli-config.js). Kept out of
// cli-entry.ts: it carries the local stores, which every other CLI command would load for nothing.
// The instance must be stopped: it loads these files once and writes its own copy back.

import * as path from 'node:path';
import { createLocalAuthUserStore } from '@selvajs/local-provider/auth';
import { LocalDataProvider } from '@selvajs/local-provider/data';
import {
	EntraConfigStore,
	EntraLinkStore,
	importHeaderAllowlist,
	type HeaderImportResult
} from '@selvajs/entra-provider/migrate';
import { createPasswordAdmin, type PasswordAdminOutcome } from '@selvajs/server/provisioning';

type Env = Record<string, string | undefined>;

function dataPath(env: Env): string {
	const dir = env.DATA_PATH?.trim();
	if (!dir) throw new Error('DATA_PATH is not set in .env');
	return dir;
}

export function headerAllowlistPath(env: Env): string {
	return path.join(env.HEADER_AUTH_DATA_DIR?.trim() || dataPath(env), 'header-allowlist.json');
}

export async function importHeaderAuth(env: Env): Promise<HeaderImportResult> {
	const tenantId = env.ENTRA_TENANT_ID?.trim();
	if (!tenantId) throw new Error('ENTRA_TENANT_ID is not set in .env');
	const dir = dataPath(env);
	const links = new EntraLinkStore(path.join(dir, 'entra-links.json'), tenantId);
	links.assertTenant();
	return importHeaderAllowlist(
		{
			users: createLocalAuthUserStore(path.join(dir, 'auth-users.json')),
			links,
			config: new EntraConfigStore(path.join(dir, 'entra-config.json'))
		},
		headerAllowlistPath(env)
	);
}

export async function addPasswordAdmin(
	env: Env,
	input: { email: string; password: string; orgId?: string }
): Promise<PasswordAdminOutcome> {
	const users = createLocalAuthUserStore(path.join(dataPath(env), 'auth-users.json'));
	return createPasswordAdmin(
		{
			users: { createUser: (email, password) => users.createUser(email, password) },
			data: LocalDataProvider.fromEnv(env)
		},
		input
	);
}
