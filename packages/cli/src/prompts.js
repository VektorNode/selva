// Shared prompt flow for create and init; differs only in defaults and output.

import * as p from '@clack/prompts';
import pc from 'picocolors';

const TRUTHY = new Set(['true', '1', 'yes']);

// Mirrors FLAG_KEYS in @selvajs/server's create-selva-providers.ts. Every key
// here is written to .env; `promptable: false` only hides it from the wizard.
const FLAG_OPTIONS = [
	{
		value: 'ALLOW_ORG_CREATION',
		label: 'Allow non-admin users to create their own orgs',
		hint: 'multi-tenant self-service',
		multiOnly: true,
		// No route consults this flag yet — self-service org creation has not
		// shipped. Offering it would promise behaviour nothing implements.
		promptable: false
	},
	{
		value: 'ALLOW_CROSS_ORG_PUBLIC',
		label: 'Public projects visible across all orgs',
		hint: 'instance-wide discovery',
		multiOnly: true
	},
	{
		value: 'ALLOW_ORG_COMPUTE_OVERRIDE',
		label: 'Orgs can configure their own Rhino.Compute server',
		hint: 'BYO compute',
		multiOnly: true
	},
	{
		value: 'ALLOW_REMOTE_DEFINITIONS',
		label: 'Allow signed-in users to run definitions from remote URLs',
		promptable: false
	},
	{
		value: 'ENABLE_PLATFORM_PROJECTS',
		label: 'Platform projects (admin-owned, granted to orgs/users)',
		hint: 'cross-org sharing without membership'
	},
	{
		value: 'ENABLE_SHARING',
		label: 'Per-definition share links (anonymous external access)',
		hint: 'tokenized URLs'
	}
];

const FLAG_NAMES = FLAG_OPTIONS.map((o) => o.value);

/**
 * Flags worth offering for a given tenancy. Cross-org flags are hidden under
 * `single`, where one org makes both settings describe the same set.
 */
export function promptableFlags(tenancy) {
	return FLAG_OPTIONS.filter(
		(o) => o.promptable !== false && (tenancy === 'multi' || !o.multiOnly)
	);
}

function envBool(v) {
	if (v === undefined) return false;
	return TRUTHY.has(String(v).toLowerCase());
}

export function collectConfigFromEnv(rawEnv = process.env) {
	const get = (name) => {
		const value = String(rawEnv[name] ?? '').trim();
		if (hasControlChars(value)) {
			throw new Error(`${name} must not contain control characters or newlines.`);
		}
		return value;
	};
	const need = (name) => {
		const value = get(name);
		if (!value) throw new Error(`${name} is required.`);
		return value;
	};

	const tenancy = pick(get('SELVA_TENANCY'), ['single', 'multi'], 'single', 'SELVA_TENANCY');
	const auth = pick(
		get('SELVA_AUTH_PROVIDER'),
		['local', 'supabase', 'header', 'entra'],
		'local',
		'SELVA_AUTH_PROVIDER'
	);
	// Header-auth and Entra have no data layer, so they fall through to local unless overridden.
	const dataDefault = auth === 'header' || auth === 'entra' ? 'local' : auth;
	const data = pick(
		get('SELVA_DATA_PROVIDER'),
		['local', 'supabase'],
		dataDefault,
		'SELVA_DATA_PROVIDER'
	);
	const storage = pick(
		get('SELVA_STORAGE_PROVIDER'),
		['local', 'supabase'],
		dataDefault,
		'SELVA_STORAGE_PROVIDER'
	);

	const values = {
		SELVA_TENANCY: tenancy,
		SELVA_AUTH_PROVIDER: auth,
		SELVA_DATA_PROVIDER: data,
		SELVA_STORAGE_PROVIDER: storage
	};

	if (auth === 'local' || data === 'local' || storage === 'local') {
		values.DATA_PATH = get('DATA_PATH') || './.selva-data';
	}

	if (auth === 'supabase' || data === 'supabase' || storage === 'supabase') {
		const url = need('SUPABASE_URL');
		const problem = urlProblem(url);
		if (problem) throw new Error(`SUPABASE_URL ${problem}`);
		values.SUPABASE_URL = url;
		values.SUPABASE_ANON_KEY = need('SUPABASE_ANON_KEY');
		values.SUPABASE_SERVICE_ROLE_KEY = need('SUPABASE_SERVICE_ROLE_KEY');
	}

	if (auth === 'header') {
		values.HOST = get('HOST') || '127.0.0.1';
		if (data !== 'local') {
			values.HEADER_AUTH_DATA_DIR = need('HEADER_AUTH_DATA_DIR');
		} else if (get('HEADER_AUTH_DATA_DIR')) {
			values.HEADER_AUTH_DATA_DIR = get('HEADER_AUTH_DATA_DIR');
		}
		for (const name of [
			'HEADER_AUTH_UPN_HEADER',
			'HEADER_AUTH_EMAIL_HEADER',
			'HEADER_AUTH_DISPLAY_NAME_HEADER'
		]) {
			if (get(name)) values[name] = get(name);
		}
	}

	if (auth === 'entra') {
		// Entra keeps its state next to the local files, as the prompts assume.
		for (const [name, provider] of [
			['SELVA_DATA_PROVIDER', data],
			['SELVA_STORAGE_PROVIDER', storage]
		]) {
			if (provider !== 'local') throw new Error(`SELVA_AUTH_PROVIDER=entra needs ${name}=local.`);
		}
		values.ENTRA_TENANT_ID = need('ENTRA_TENANT_ID');
		values.ENTRA_CLIENT_ID = need('ENTRA_CLIENT_ID');
		values.ENTRA_CLIENT_SECRET = need('ENTRA_CLIENT_SECRET');
		if (get('ENTRA_ORIGINS')) values.ENTRA_ORIGINS = get('ENTRA_ORIGINS');
		if (!get('ENTRA_ORIGINS') && !get('ORIGIN')) {
			throw new Error('SELVA_AUTH_PROVIDER=entra needs ENTRA_ORIGINS or ORIGIN.');
		}
	}

	const adminRequired = auth === 'header' || tenancy === 'multi';
	const adminEmail = get('BOOTSTRAP_INSTANCE_ADMIN_EMAIL');
	if (adminRequired && !adminEmail) {
		throw new Error(
			`BOOTSTRAP_INSTANCE_ADMIN_EMAIL is required for ${auth === 'header' ? 'header-auth' : 'multi-tenant'} deployments.`
		);
	}
	if (adminEmail && emailProblem(adminEmail)) {
		throw new Error('BOOTSTRAP_INSTANCE_ADMIN_EMAIL is not a valid email.');
	}
	values.BOOTSTRAP_INSTANCE_ADMIN_EMAIL = adminEmail;

	let origin = '';
	if (get('ORIGIN')) {
		const problem = originProblem(get('ORIGIN'));
		if (problem) throw new Error(`ORIGIN ${problem}`);
		origin = normalizeOrigin(get('ORIGIN'));
	}
	values.ORIGIN = origin;

	// Behind a proxy the app must only be reachable through it: ADDRESS_HEADER
	// trusts client-supplied X-Forwarded-For, so a direct caller on a public
	// bind picks its own rate-limit bucket.
	if (origin && !values.HOST) values.HOST = get('HOST') || '127.0.0.1';

	// An explicitly-set flag is preserved verbatim even when tenancy makes it
	// inert: rewriting it to '' would hide the operator's misconfiguration
	// rather than fix it, and the server already reads every key as opt-in.
	for (const f of FLAG_NAMES) {
		const key = `SELVA_FLAG_${f}`;
		values[key] = envBool(get(key)) ? 'true' : '';
	}

	return values;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hasControlChars(value) {
	return [...value].some((c) => c < ' ' || c === '\x7f');
}

// The problem functions take a trimmed value and return the end of a sentence
// that starts with the key name, or undefined. A control character has to be
// caught first: `new URL` silently drops tabs and newlines, and a newline
// reaching .env starts a new line there.
function textProblem(value) {
	return hasControlChars(value) ? 'must not contain control characters or newlines.' : undefined;
}

function urlProblem(value) {
	const bad = textProblem(value);
	if (bad) return bad;
	let url;
	try {
		url = new URL(value);
	} catch {
		return 'must be a valid URL.';
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return 'must start with http:// or https://.';
	}
	return undefined;
}

function originProblem(value) {
	const bad = urlProblem(value);
	if (bad) return bad;
	const url = new URL(value);
	if (url.username || url.password) return 'must not contain credentials.';
	if (url.pathname !== '/' || url.search || url.hash)
		return 'must have no path, query or fragment.';
	if (value.endsWith('/')) return 'must not have a trailing slash.';
	return undefined;
}

// The URL parser lowercases the scheme and host, so `HTTPS://A.COM` is stored
// the way the checks that compare against `https://` expect.
function normalizeOrigin(value) {
	return new URL(value).origin;
}

function emailProblem(value) {
	return textProblem(value) ?? (EMAIL.test(value) ? undefined : 'must be a valid email.');
}

/** A clack `validate` over a trimmed value; `required` is the message for a blank one, or false. */
function validator(check = textProblem, { required = 'Required.' } = {}) {
	return (v) => {
		const value = (v ?? '').trim();
		if (!value) return required || undefined;
		const problem = check(value);
		return problem && problem[0].toUpperCase() + problem.slice(1);
	};
}

function pick(value, allowed, fallback, name) {
	if (!value) return fallback;
	if (!allowed.includes(value)) {
		throw new Error(`${name} must be one of: ${allowed.join(', ')} (got "${value}").`);
	}
	return value;
}

export async function collectConfig({ defaults = {}, mode = 'create' } = {}) {
	const isInit = mode === 'init';

	// Without a TTY the first prompt never settles and node exits 13 with no message.
	if (!process.stdin.isTTY) {
		throw new Error(
			isInit
				? '`selva init` needs a terminal to prompt on.'
				: 'No terminal to prompt on. Pass --yes to read the configuration from environment variables.'
		);
	}

	p.intro(pc.bgCyan(pc.black(isInit ? ' selva init ' : ' Selva — new deployment ')));

	const tenancy = await p.select({
		message: 'Tenancy mode',
		initialValue: defaults.SELVA_TENANCY ?? 'single',
		options: [
			{
				value: 'single',
				label: 'single',
				hint: 'one org per deployment (white-label)'
			},
			{
				value: 'multi',
				label: 'multi',
				hint: 'orgs are first-class (SaaS-style)'
			}
		]
	});
	cancelOn(tenancy);

	const auth = await p.select({
		message: 'Auth backend',
		initialValue: defaults.SELVA_AUTH_PROVIDER ?? 'local',
		options: [
			{ value: 'local', label: 'local', hint: 'filesystem + HMAC sessions' },
			{ value: 'supabase', label: 'supabase', hint: 'managed auth + Postgres + storage' },
			{
				value: 'header',
				label: 'header',
				hint: 'forward-auth via reverse proxy (Entra, oauth2-proxy, …)'
			},
			{
				value: 'entra',
				label: 'entra',
				hint: 'Microsoft Entra ID sign-in, with local password admins'
			}
		]
	});
	cancelOn(auth);

	let data;
	let storage;
	if (auth === 'header') {
		p.note(headerAuthSecurityWarning(), pc.yellow('⚠ Read before deploying'));

		const dataChoice = await p.select({
			message: 'Data backend (header-auth has none — pair with local or supabase)',
			initialValue: defaults.SELVA_DATA_PROVIDER ?? 'local',
			options: [
				{ value: 'local', label: 'local', hint: 'filesystem JSON' },
				{ value: 'supabase', label: 'supabase', hint: 'Postgres' }
			]
		});
		cancelOn(dataChoice);
		data = dataChoice;

		const storageChoice = await p.select({
			message: 'Storage backend',
			initialValue: defaults.SELVA_STORAGE_PROVIDER ?? data,
			options: [
				{ value: 'local', label: 'local', hint: 'filesystem' },
				{ value: 'supabase', label: 'supabase', hint: 'Supabase Storage' }
			]
		});
		cancelOn(storageChoice);
		storage = storageChoice;
	} else if (auth === 'entra') {
		p.note(
			'Entra keeps its links and settings next to the local files, so data and storage are local.',
			'Entra'
		);
		data = 'local';
		storage = 'local';
	} else {
		const mixProviders = await p.confirm({
			message: `Use ${pc.cyan(auth)} for data and storage too?`,
			initialValue: pickSameProviderDefault(defaults, auth)
		});
		cancelOn(mixProviders);

		data = auth;
		storage = auth;
		if (!mixProviders) {
			const dataChoice = await p.select({
				message: 'Data backend',
				initialValue: defaults.SELVA_DATA_PROVIDER ?? auth,
				options: [
					{ value: 'local', label: 'local' },
					{ value: 'supabase', label: 'supabase' }
				]
			});
			cancelOn(dataChoice);
			data = dataChoice;

			const storageChoice = await p.select({
				message: 'Storage backend',
				initialValue: defaults.SELVA_STORAGE_PROVIDER ?? auth,
				options: [
					{ value: 'local', label: 'local' },
					{ value: 'supabase', label: 'supabase' }
				]
			});
			cancelOn(storageChoice);
			storage = storageChoice;
		}
	}

	const providerValues = {};
	if (auth === 'local' || data === 'local' || storage === 'local') {
		const dataPath = await p.text({
			message: 'DATA_PATH — directory for users/orgs JSON + uploaded .gh files',
			placeholder: './.selva-data',
			initialValue: defaults.DATA_PATH ?? './.selva-data',
			validate: validator(textProblem, { required: false })
		});
		cancelOn(dataPath);
		providerValues.DATA_PATH = String(dataPath).trim() || './.selva-data';
	}

	if (auth === 'supabase' || data === 'supabase' || storage === 'supabase') {
		const supabaseUrl = await p.text({
			message: 'SUPABASE_URL',
			placeholder: 'https://<project-ref>.supabase.co',
			initialValue: defaults.SUPABASE_URL ?? '',
			validate: validator(urlProblem, { required: 'Required for the Supabase provider.' })
		});
		cancelOn(supabaseUrl);

		const supabaseAnon = await p.text({
			message: 'SUPABASE_ANON_KEY (publishable)',
			placeholder: 'sb_publishable_…',
			initialValue: defaults.SUPABASE_ANON_KEY ?? '',
			validate: validator()
		});
		cancelOn(supabaseAnon);

		const supabaseService = await p.password({
			message: 'SUPABASE_SERVICE_ROLE_KEY (secret, server-only)',
			validate: (v) =>
				!v?.trim() && defaults.SUPABASE_SERVICE_ROLE_KEY ? undefined : validator()(v)
		});
		cancelOn(supabaseService);

		providerValues.SUPABASE_URL = String(supabaseUrl).trim();
		providerValues.SUPABASE_ANON_KEY = String(supabaseAnon).trim();
		providerValues.SUPABASE_SERVICE_ROLE_KEY =
			String(supabaseService).trim() || defaults.SUPABASE_SERVICE_ROLE_KEY || '';
	}

	if (auth === 'header') {
		if (data !== 'local') {
			const dataDir = await p.text({
				message: 'HEADER_AUTH_DATA_DIR — directory for header-allowlist.json',
				placeholder: './.selva-data',
				initialValue: defaults.HEADER_AUTH_DATA_DIR ?? './.selva-data',
				validate: validator(textProblem, { required: 'Required when data provider is not local.' })
			});
			cancelOn(dataDir);
			providerValues.HEADER_AUTH_DATA_DIR = stringValue(dataDir);
		} else if (defaults.HEADER_AUTH_DATA_DIR) {
			providerValues.HEADER_AUTH_DATA_DIR = defaults.HEADER_AUTH_DATA_DIR;
		}

		const customizeHeaders = await p.confirm({
			message: 'Customize the trusted header names?',
			initialValue: Boolean(
				defaults.HEADER_AUTH_UPN_HEADER ||
				defaults.HEADER_AUTH_EMAIL_HEADER ||
				defaults.HEADER_AUTH_DISPLAY_NAME_HEADER
			)
		});
		cancelOn(customizeHeaders);

		if (customizeHeaders) {
			const upn = await p.text({
				message: 'HEADER_AUTH_UPN_HEADER',
				placeholder: 'SELVA-UserPrincipalName',
				initialValue: defaults.HEADER_AUTH_UPN_HEADER ?? '',
				validate: validator(textProblem, { required: false })
			});
			cancelOn(upn);
			const email = await p.text({
				message: 'HEADER_AUTH_EMAIL_HEADER',
				placeholder: 'SELVA-Email',
				initialValue: defaults.HEADER_AUTH_EMAIL_HEADER ?? '',
				validate: validator(textProblem, { required: false })
			});
			cancelOn(email);
			const display = await p.text({
				message: 'HEADER_AUTH_DISPLAY_NAME_HEADER',
				placeholder: 'SELVA-DisplayName',
				initialValue: defaults.HEADER_AUTH_DISPLAY_NAME_HEADER ?? '',
				validate: validator(textProblem, { required: false })
			});
			cancelOn(display);

			providerValues.HEADER_AUTH_UPN_HEADER = stringValue(upn);
			providerValues.HEADER_AUTH_EMAIL_HEADER = stringValue(email);
			providerValues.HEADER_AUTH_DISPLAY_NAME_HEADER = stringValue(display);
		}

		// Not enforced — a Docker network can still route to the container on another host.
		const bindLoopback = await p.confirm({
			message: 'Bind the app to 127.0.0.1 only? (recommended for header-auth)',
			initialValue: !defaults.HOST || defaults.HOST === '127.0.0.1' || defaults.HOST === 'localhost'
		});
		cancelOn(bindLoopback);
		providerValues.HOST = bindLoopback ? '127.0.0.1' : stringValue(defaults.HOST);
	}

	if (auth === 'entra') {
		const tenantId = await p.text({
			message: 'ENTRA_TENANT_ID (Directory ID)',
			initialValue: defaults.ENTRA_TENANT_ID ?? '',
			validate: validator()
		});
		cancelOn(tenantId);
		const clientId = await p.text({
			message: 'ENTRA_CLIENT_ID (Application ID)',
			initialValue: defaults.ENTRA_CLIENT_ID ?? '',
			validate: validator()
		});
		cancelOn(clientId);
		const clientSecret = await p.password({
			message: 'ENTRA_CLIENT_SECRET (secret, server-only)',
			validate: (v) => (!v?.trim() && defaults.ENTRA_CLIENT_SECRET ? undefined : validator()(v))
		});
		cancelOn(clientSecret);
		const origins = await p.text({
			message: 'ENTRA_ORIGINS — every address people sign in on, comma-separated',
			placeholder: '(press Enter to use ORIGIN)',
			initialValue: defaults.ENTRA_ORIGINS ?? '',
			validate: validator(textProblem, { required: false })
		});
		cancelOn(origins);

		providerValues.ENTRA_TENANT_ID = stringValue(tenantId);
		providerValues.ENTRA_CLIENT_ID = stringValue(clientId);
		providerValues.ENTRA_CLIENT_SECRET =
			stringValue(clientSecret) || defaults.ENTRA_CLIENT_SECRET || '';
		providerValues.ENTRA_ORIGINS = stringValue(origins);
	}

	if (auth === 'header') {
		p.note(
			[
				'Header-auth has no /setup form. The first proxy-authenticated visit whose',
				'email matches this var becomes ' +
					pc.bold('instance admin') +
					' automatically. Set it now so you',
				'can claim admin on first visit — otherwise you will need to hand-edit JSON',
				'files on the server to bootstrap.',
				'',
				pc.dim('Only consulted while no admin exists yet — safe to leave permanently set.')
			].join('\n'),
			'Bootstrap admin (required for header-auth)'
		);
	} else if (tenancy === 'multi') {
		p.note(
			[
				'On a public multi-tenant instance, the FIRST user to sign in becomes',
				pc.bold('Selva staff') + ' (every platform permission) unless you lock the bootstrap',
				'to a specific email. Strongly recommended to set this — leave blank only',
				'if you know what you are doing.',
				'',
				pc.dim('Also doubles as the recovery email if admin is ever lost.')
			].join('\n'),
			'Bootstrap admin'
		);
	} else {
		p.note(
			[
				'OPTIONAL — leave blank to let the first user who completes /setup become',
				'admin. Set it if you want only a specific email to be eligible (useful when',
				'the URL is shared before setup, or as a recovery handle if admin is ever lost).',
				'',
				pc.dim('Only consulted while no admin exists yet — safe to leave permanently set.')
			].join('\n'),
			'Bootstrap admin (optional)'
		);
	}

	const adminRequired = auth === 'header' || tenancy === 'multi';
	const adminEmail = await p.text({
		message: adminRequired
			? 'Email allowed to claim admin on first signup'
			: 'Email allowed to claim admin (leave blank to skip)',
		placeholder: adminRequired ? 'you@your-org.com' : '(press Enter to skip)',
		initialValue: defaults.BOOTSTRAP_INSTANCE_ADMIN_EMAIL ?? '',
		validate: validator(emailProblem, {
			required: adminRequired && 'Required for this configuration.'
		})
	});
	cancelOn(adminEmail);

	const behindProxy = await p.confirm({
		message: 'Behind a reverse proxy (Caddy, nginx, etc.)?',
		initialValue: Boolean(defaults.ORIGIN)
	});
	cancelOn(behindProxy);

	let origin = '';
	if (behindProxy) {
		const value = await p.text({
			message: 'Public-facing origin (no trailing slash) — sets ORIGIN',
			placeholder: 'https://your-domain.com',
			initialValue: defaults.ORIGIN ?? '',
			validate: validator(originProblem, { required: 'Required when behind a proxy.' })
		});
		cancelOn(value);
		origin = normalizeOrigin(stringValue(value));

		if (origin.startsWith('http://')) {
			p.note(
				'Sessions use Secure cookies in production; browsers will silently\n' +
					'drop them over http://, so login will appear to succeed but the\n' +
					'next request will be anonymous.\n\n' +
					'Fix one of:\n' +
					'  • put TLS in front (recommended) — e.g. a domain + Caddy auto-cert\n' +
					'  • set ALLOW_INSECURE_COOKIES=true in .env (testing only — password\n' +
					'    auth over plain HTTP sends credentials in cleartext)',
				pc.yellow('⚠ Plain HTTP origin')
			);
		}
	}

	const flagOptions = promptableFlags(tenancy);

	const flagDefaults = flagOptions
		.map((o) => o.value)
		.filter((v) => envBool(defaults[`SELVA_FLAG_${v}`]));

	const flags = await p.multiselect({
		message: 'Platform feature flags (space to toggle, enter to confirm)',
		options: flagOptions,
		initialValues: flagDefaults,
		required: false
	});
	cancelOn(flags);

	// Same reason as in collectConfigFromEnv: behind a proxy, bind loopback
	// unless an existing .env already chose a host.
	if (behindProxy && !providerValues.HOST) providerValues.HOST = defaults.HOST || '127.0.0.1';

	const values = {
		SELVA_TENANCY: tenancy,
		SELVA_AUTH_PROVIDER: auth,
		SELVA_DATA_PROVIDER: data,
		SELVA_STORAGE_PROVIDER: storage,
		BOOTSTRAP_INSTANCE_ADMIN_EMAIL: stringValue(adminEmail),
		ORIGIN: origin,
		...providerValues
	};

	// Every key is written, including the ones the prompt hid — a missing key
	// reads as "unset" downstream, which is indistinguishable from "removed".
	// A hidden flag keeps whatever the existing .env had; only offered flags
	// are decided by the multiselect, so `init` can't silently clear one.
	const offered = new Set(flagOptions.map((o) => o.value));
	for (const name of FLAG_NAMES) {
		const key = `SELVA_FLAG_${name}`;
		if (!offered.has(name)) {
			values[key] = envBool(defaults[key]) ? 'true' : '';
			continue;
		}
		values[key] = Array.isArray(flags) && flags.includes(name) ? 'true' : '';
	}

	return values;
}

function pickSameProviderDefault(defaults, auth) {
	const data = defaults.SELVA_DATA_PROVIDER ?? auth;
	const storage = defaults.SELVA_STORAGE_PROVIDER ?? auth;
	// No existing defaults means a fresh `create`, not a re-prompted `init` — default to
	// "same provider for all three" since there's nothing yet to disagree with auth.
	if (!defaults.SELVA_DATA_PROVIDER && !defaults.SELVA_STORAGE_PROVIDER) return true;
	return data === auth && storage === auth;
}

function cancelOn(v) {
	if (p.isCancel(v)) {
		p.cancel('Cancelled.');
		process.exit(130);
	}
}

function stringValue(v) {
	if (v === undefined || v === null) return '';
	return String(v).trim();
}

function headerAuthSecurityWarning() {
	return [
		'Header-auth trusts identity headers from the upstream proxy. Anyone who',
		'reaches the app process directly can spoof them. You MUST ensure:',
		'',
		`  ${pc.bold('1.')} Network isolation — bind to 127.0.0.1 (or use a Unix socket / firewall).`,
		`  ${pc.bold('2.')} Proxy-side auth — the proxy authenticates every request against the IdP.`,
		`  ${pc.bold('3.')} Header scrubbing — the proxy strips inbound SELVA-* headers before adding`,
		'     its own, otherwise a browser can spoof them alongside the real ones.',
		'',
		pc.dim('See packages/providers/header-auth/README.md for the full deployment checklist.')
	].join('\n');
}
