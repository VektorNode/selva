// `selva entra import-header-auth` and `selva entra add-password-admin <email> [--org <id>]`.
//
// Both run before SELVA_AUTH_PROVIDER switches to entra, with the instance stopped. After the
// switch nobody could reach an admin page to do this, and a running instance loads these files
// once and writes its own copy back over ours.

import { join } from 'node:path';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { readEnvFile } from '../env.js';
import { resolveProviders } from '../checks/config.js';
import { requireDeploymentDir, resolveDeploymentDir } from '../paths.js';
import { stillAnswering } from './pm2.js';

// The break-glass admin skips Entra's MFA, so its password carries the account alone.
const MIN_PASSWORD_LENGTH = 15;

const loadCores = () => import('../generated/entra.js');

/** Why this deployment can't run the commands now, or null. */
export async function refusal(env, probe = fetch) {
	const { data } = resolveProviders(env);
	if (data !== 'local') {
		return `SELVA_DATA_PROVIDER is "${data}". These commands write the local data files; Entra needs SELVA_DATA_PROVIDER=local.`;
	}
	if (!env.DATA_PATH?.trim()) return 'DATA_PATH is not set in .env.';
	if (await stillAnswering(env, 1, probe, 0)) {
		return 'The instance is running. Stop it first (`selva stop`): it would write its own copy of the files back over the changes.';
	}
	return null;
}

export function formatImportResult(result) {
	const lines = [
		`${pc.green('Imported:')}        ${result.imported.length}`,
		`Already present:  ${result.alreadyPresent.length}`,
		`${result.conflicts.length ? pc.yellow('Conflicts:') : 'Conflicts:'}        ${result.conflicts.length}`
	];
	for (const c of result.conflicts) {
		const why =
			c.reason === 'email_taken'
				? 'its address belongs to another account'
				: 'the entry has neither a UPN nor an email';
		lines.push(`  ${c.userId}  ${why}`);
	}
	if (result.conflicts.length) {
		lines.push(
			'',
			pc.dim('Fix the address in header-allowlist.json or delete the stale account, then run'),
			pc.dim('this again. /admin/directory lists the same conflicts.')
		);
	}
	return lines;
}

export async function importHeaderAuthCommand(env, cores) {
	const result = await cores.importHeaderAuth(env);
	return { ok: true, lines: formatImportResult(result) };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Same reading as the Entra provider's. */
function passwordLoginOn(env) {
	return ['true', '1', 'yes'].includes(
		String(env.ENTRA_PASSWORD_LOGIN ?? '')
			.trim()
			.toLowerCase()
	);
}

/**
 * `askPassword(message)` returns the typed string, or null when the operator cancels. The password
 * goes to the core and nowhere else: never into a message, a log line or an error.
 */
export async function addPasswordAdminCommand(env, input, askPassword, cores) {
	const email = input.email?.trim();
	if (!email || !EMAIL.test(email)) {
		return { ok: false, lines: ['Usage: selva entra add-password-admin <email> [--org <id>]'] };
	}
	const password = await askPassword('Password for the new admin');
	if (password === null) return { ok: false, lines: ['Cancelled.'] };
	if (password.length < MIN_PASSWORD_LENGTH) {
		return {
			ok: false,
			lines: [`The password needs at least ${MIN_PASSWORD_LENGTH} characters.`]
		};
	}
	const again = await askPassword('Type it again');
	if (again === null) return { ok: false, lines: ['Cancelled.'] };
	if (again !== password)
		return { ok: false, lines: ['The passwords differ. Nothing was written.'] };

	let outcome;
	try {
		outcome = await cores.addPasswordAdmin(env, { email, password, orgId: input.orgId });
	} catch (err) {
		if (err?.statusCode === 409) {
			return {
				ok: false,
				lines: [`An account with ${email} exists already. Nothing was written.`]
			};
		}
		throw err;
	}
	switch (outcome.kind) {
		case 'ok':
			return {
				ok: true,
				lines: [
					`${pc.green('Created')} ${email}: instance_admin and owner of org ${outcome.orgId}.`,
					pc.dim(
						passwordLoginOn(env)
							? 'Sign in with the password at /login, which skips the Microsoft sign-in.'
							: 'Password sign-in is off on this instance; set ENTRA_PASSWORD_LOGIN=true and restart to use it.'
					)
				]
			};
		case 'org_required':
			return { ok: false, lines: ['This instance has several orgs: name one with --org <id>.'] };
		case 'org_not_found':
			return { ok: false, lines: [`No org with id ${input.orgId}.`] };
		default:
			return { ok: false, lines: ['This instance has no org yet. Finish /setup first.'] };
	}
}

export function parseAddPasswordAdminArgs(argv) {
	const input = { email: undefined, orgId: undefined };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === '--org') {
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith('-')) input.orgId = argv[++i];
		} else if (arg.startsWith('--org=')) input.orgId = arg.slice('--org='.length) || undefined;
		else if (!arg.startsWith('-') && !input.email) input.email = arg;
	}
	return input;
}

async function promptPassword(message) {
	const value = await p.password({ message, mask: '*' });
	return p.isCancel(value) ? null : String(value);
}

export async function runEntra(argv) {
	const [sub, ...rest] = argv;
	if (sub !== 'import-header-auth' && sub !== 'add-password-admin') {
		console.error(
			'Usage: selva entra import-header-auth\n       selva entra add-password-admin <email> [--org <id>]'
		);
		process.exit(1);
	}
	const dir = resolveDeploymentDir();
	requireDeploymentDir(dir);
	const env = readEnvFile(join(dir, '.env'));
	const refused = await refusal(env);
	if (refused) {
		console.error(pc.red(refused));
		process.exit(1);
	}
	const cores = await loadCores();
	const result =
		sub === 'import-header-auth'
			? await importHeaderAuthCommand(env, cores)
			: await addPasswordAdminCommand(env, parseAddPasswordAdminArgs(rest), promptPassword, cores);
	const print = result.ok ? console.log : console.error;
	print(result.lines.join('\n'));
	if (!result.ok) process.exit(1);
}
