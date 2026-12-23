// `selva setup-url`: the link that claims an instance with no admin yet.

import { join } from 'node:path';
import pc from 'picocolors';
import { readEnvFile } from '../env.js';
import { KEY_PLACEHOLDER } from '../secrets.js';
import { requireDeploymentDir, resolveDeploymentDir } from '../paths.js';
import { setupUrl } from '../generated/config.js';

/** The link for this deployment's `.env`, or an error naming what is missing. */
export function setupUrlFor(env) {
	const key = env.SELVA_HMAC_KEY?.trim();
	if (!key) return { error: 'SELVA_HMAC_KEY is not set in .env. Run `selva doctor`.' };
	// The token is an HMAC of this key: with the public placeholder anyone can compute it.
	if (key === KEY_PLACEHOLDER) {
		return {
			error: 'SELVA_HMAC_KEY is still the template placeholder. Run `selva init` to generate one.'
		};
	}
	const origin = env.ORIGIN?.trim() || `http://localhost:${env.PORT?.trim() || '3000'}`;
	if (!/^https?:\/\/[^/]/i.test(origin)) {
		return { error: `ORIGIN must start with http:// or https:// (got "${origin}").` };
	}
	return { url: setupUrl(origin, key) };
}

export async function runSetupUrl() {
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	const result = setupUrlFor(readEnvFile(join(dir, '.env')));
	if (result.error) {
		console.error(pc.red(result.error));
		process.exit(1);
	}
	console.log(
		[
			result.url,
			'',
			pc.dim('Works only while the instance has no admin. Anyone holding it can claim'),
			pc.dim('the instance until then, so do not paste it into a chat or a ticket.')
		].join('\n')
	);
}
