// Checks that read only `.env` values — no filesystem, no network, no
// subprocesses. These decide whether a deployment is validly configured, so
// they run on every `selva doctor` regardless of which providers are in play.
//
// The reverse-proxy and body-limit rules (checkClientAddress, checkBodySizeLimit)
// are duplicated in @selvajs/server/ops deploymentConfig.ts, which the admin
// health panel runs so an operator who never opens a shell sees the same
// findings. Duplicated because this package is dependency-free by design — it
// scaffolds the deployment that installs the runtime, so it cannot import from
// it. `__tests__/doctor-config-parity.test.js` asserts both against one fixture
// table, so a rule changed here and not there fails CI.

import { RENAMED_ENV_VARS, RETIRED_ENV_VARS } from '../env.js';
import { keyRotationStatus } from '../generated/config.js';
import { KEY_PLACEHOLDER } from '../secrets.js';
import { green, red, yellow } from './result.js';

const HEX_64 = /^[0-9a-f]{64}$/i;

const VALID_AUTH = ['local', 'supabase', 'header', 'entra'];
// Header-auth is an auth provider only — it has no data or storage layer.
const VALID_DATA = ['local', 'supabase'];

/**
 * Guards SELVA_HMAC_KEY and SELVA_AT_REST_KEY. A placeholder or short key
 * starts and serves traffic — the damage (forgeable sessions, weak at-rest
 * encryption) is invisible until someone looks for it.
 */
export function checkSecret(value, label) {
	if (!value) return red(`${label} — unset`);
	if (value === KEY_PLACEHOLDER) return red(`${label} — still the placeholder`);
	if (!HEX_64.test(value) && !isBase64Of32Bytes(value)) {
		return red(`${label} — not 32 bytes as 64 hex chars or base64`);
	}
	return green(label);
}

/**
 * SELVA_HMAC_KEY takes any string of 32+ characters (the token codec's rule),
 * not only hex: reding a valid key would send an operator rotating it.
 */
export function checkHmacKey(value) {
	const label = 'SELVA_HMAC_KEY is at least 32 characters';
	if (!value) return red(`${label} — unset`);
	if (value === KEY_PLACEHOLDER) return red(`${label} — still the placeholder`);
	if (value.length < 32) return red(`${label} — only ${value.length}`);
	return green(label);
}

// Mirrors decodeSecretKey in @selvajs/platform: only a round trip proves the
// whole string was base64, since Buffer.from skips what it can't decode.
function isBase64Of32Bytes(value) {
	const buf = Buffer.from(value, 'base64');
	return (
		buf.length === 32 && buf.toString('base64').replace(/=+$/, '') === value.replace(/=+$/, '')
	);
}

// Lowercased and defaulted the same way create-selva-providers.ts defaults them.
export function resolveProviders(env) {
	return {
		auth: (env.SELVA_AUTH_PROVIDER ?? 'local').toLowerCase(),
		data: (env.SELVA_DATA_PROVIDER ?? 'local').toLowerCase(),
		storage: (env.SELVA_STORAGE_PROVIDER ?? 'local').toLowerCase()
	};
}

export function checkProviders(providers) {
	const checks = [];
	if (!VALID_AUTH.includes(providers.auth)) {
		checks.push(
			red(`SELVA_AUTH_PROVIDER="${providers.auth}" — expected local|supabase|header|entra`)
		);
	}
	if (!VALID_DATA.includes(providers.data)) {
		checks.push(red(`SELVA_DATA_PROVIDER="${providers.data}" — expected local|supabase`));
	}
	if (!VALID_DATA.includes(providers.storage)) {
		checks.push(red(`SELVA_STORAGE_PROVIDER="${providers.storage}" — expected local|supabase`));
	}
	return checks;
}

/**
 * Entra keeps its files beside local's and builds its redirect URIs from the sign-in addresses.
 * The client secret is only checked for presence, never printed.
 */
export function checkEntra(env, providers) {
	const checks = [];
	if (providers.data !== 'local') {
		checks.push(
			red(`SELVA_AUTH_PROVIDER=entra needs SELVA_DATA_PROVIDER=local, not ${providers.data}`)
		);
	}
	for (const key of ['ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET']) {
		checks.push(env[key] ? green(`${key} set`) : red(`${key} missing — required with entra`));
	}
	if (!env.ENTRA_ORIGINS && !env.ORIGIN) {
		checks.push(
			red('ENTRA_ORIGINS or ORIGIN missing — Entra checks the redirect URI built from it')
		);
	}
	const origins = (env.ENTRA_ORIGINS ?? '').split(',').filter((o) => o.trim());
	if (env.ORIGIN && origins.length > 1) {
		checks.push(
			red(
				'ORIGIN is set while ENTRA_ORIGINS lists several addresses: every request then looks like ORIGIN. Unset ORIGIN and set PROTOCOL_HEADER and HOST_HEADER.'
			)
		);
	}
	if (!env.ORIGIN && (!env.PROTOCOL_HEADER || !env.HOST_HEADER)) {
		checks.push(
			red(
				'ORIGIN unset with entra: set PROTOCOL_HEADER and HOST_HEADER, or every request looks like the internal host'
			)
		);
	}
	return checks;
}

export function checkTenancy(env) {
	const tenancy = (env.SELVA_TENANCY ?? 'single').toLowerCase();
	if (tenancy !== 'single' && tenancy !== 'multi') {
		return red(`SELVA_TENANCY="${tenancy}" — expected single|multi`);
	}
	return green(`SELVA_TENANCY=${tenancy}`);
}

export function checkOrigin(env) {
	if (!env.ORIGIN) return yellow('ORIGIN unset — required behind a reverse proxy');
	let url;
	try {
		url = new URL(env.ORIGIN);
	} catch {
		return red(`ORIGIN="${env.ORIGIN}" is not a valid URL`);
	}
	// `host:3000` parses, with `host:` as the scheme; adapter-node refuses anything but http(s) at boot.
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return red(`ORIGIN="${env.ORIGIN}" must start with http:// or https://`);
	}
	return green(`ORIGIN=${env.ORIGIN}`);
}

// Duplicated from HeaderAuthProvider.DEFAULT_HEADERS to avoid loading the runtime here.
// A test in providers/header-auth pins both sides, so drift surfaces in CI.
export const DEFAULT_HEADER_NAMES = {
	upn: 'SELVA-UserPrincipalName',
	email: 'SELVA-Email',
	displayName: 'SELVA-DisplayName'
};

// oauth2-proxy's `set_xauthrequest` names. Two proxy styles are documented and
// both are correct, but they need opposite env config:
//
//   rewrite      — Caddy maps X-Auth-Request-* onto SELVA-* before proxying.
//                  Selva sees SELVA-*, so the overrides must be UNSET.
//   copy-through — Caddy forwards X-Auth-Request-* unchanged.
//                  Selva sees those names, so all three must be overridden.
//
// Mixing them is the failure this check exists to catch: a name Selva reads but
// the proxy never sends yields `null` from identifyFromHeaders (for the UPN, a
// total login failure) with nothing in the logs pointing at the env var.
const OAUTH2_PROXY_HEADERS = new Set([
	'x-auth-request-user',
	'x-auth-request-email',
	'x-auth-request-preferred-username'
]);

/**
 * Reports the header names the provider will actually read, and flags the
 * combinations that can't match any documented proxy config.
 *
 * Deliberately not a "did you override all three" count: with the rewrite
 * style, zero overrides is the correct answer, so counting alone would push
 * operators toward breaking a working deployment.
 */
export function checkHeaderNames(env) {
	const resolved = {
		upn: env.HEADER_AUTH_UPN_HEADER || DEFAULT_HEADER_NAMES.upn,
		email: env.HEADER_AUTH_EMAIL_HEADER || DEFAULT_HEADER_NAMES.email,
		displayName: env.HEADER_AUTH_DISPLAY_NAME_HEADER || DEFAULT_HEADER_NAMES.displayName
	};
	const list = `UPN=${resolved.upn}, Email=${resolved.email}, DisplayName=${resolved.displayName}`;

	const oauth2 = Object.values(resolved).filter((h) =>
		OAUTH2_PROXY_HEADERS.has(h.toLowerCase())
	).length;
	const defaults = Object.entries(resolved).filter(
		([slot, name]) => name === DEFAULT_HEADER_NAMES[slot]
	).length;

	if (oauth2 === 0) {
		return defaults === 3
			? green(`header names (bundled defaults): ${list}`)
			: green(`header names (custom): ${list}`);
	}

	// Some X-Auth-Request-*, some SELVA-* defaults — neither proxy style emits
	// that mix, so whichever slots are still on a default are being read from a
	// header nothing sets.
	if (defaults > 0) {
		const stale = Object.entries(resolved)
			.filter(([slot, name]) => name === DEFAULT_HEADER_NAMES[slot])
			.map(([slot, name]) => `${slot}=${name}`)
			.join(', ');
		return yellow(
			`header names mix oauth2-proxy and bundled-default names: ${list} — ` +
				`${stale} will never arrive if your proxy forwards X-Auth-Request-* unchanged. ` +
				`Either override all three with the X-Auth-Request-* names, or map them to SELVA-* ` +
				`in the proxy and unset all three overrides.`
		);
	}

	return green(`header names (oauth2-proxy pass-through): ${list}`);
}

// Below this, an annotated .env is just a slightly chatty config file; above it
// the operator is scrolling past screens of prose that no command can correct.
const COMMENT_LINE_BUDGET = 40;

/**
 * Flags a `.env` still carrying the shipped documentation block.
 *
 * The block is a snapshot of the release the deployment was installed at.
 * `migrate` rewrites keys but never prose, so those comments keep describing
 * vars the code has since renamed or retired — confidently wrong instructions
 * sitting in the file an operator reaches for first. Nothing breaks, which is
 * why this is yellow, and why it needs saying at all.
 */
export function checkEnvDocumentation(commentLines, fix) {
	if (commentLines <= COMMENT_LINE_BUDGET) {
		return green('.env is values-only');
	}
	return yellow(
		`.env carries ~${commentLines} lines of shipped documentation. Comments are ` +
			`never updated by \`selva migrate\`, so they still describe the release this ` +
			`deployment was installed at — including variables the code no longer reads. ` +
			`Strip them (values and your own inline notes are kept, a backup is written):\n     ` +
			`npx selva doctor --fix`,
		fix
	);
}

/**
 * Parse a `BODY_SIZE_LIMIT` the way adapter-node does, so this check agrees with
 * the thing that actually rejects the request.
 *
 * The quirk is load-bearing: adapter-node reads only the LAST character as the
 * suffix, so `60mb` parses as the digits `60m` and happens to mean 60 MB, while
 * `60xy` silently becomes NaN. Returns bytes, or `null` when the value is one
 * adapter-node can't use.
 */
export function parseBodySizeLimit(raw) {
	if (raw == null || raw === '') return null;
	const value = String(raw).trim();
	if (value === '') return null;
	// Exact spelling: adapter-node's `Number('Infinity')`, and the suffix check sees a `y`.
	if (value === 'Infinity') return Infinity;

	// Mirrors adapter-node's parse_as_bytes (files/utils.js): only K/M/G count as
	// units, and the rest goes through `Number`, which is strict — "256mb" leaves
	// a trailing "m" and yields NaN, so adapter-node throws on boot.
	const units = { K: 1024, M: 1024 * 1024, G: 1024 * 1024 * 1024 };
	const multiplier = units[value.at(-1).toUpperCase()] ?? 1;
	const bytes = Number(multiplier !== 1 ? value.slice(0, -1) : value) * multiplier;
	if (!Number.isFinite(bytes) || bytes <= 0) return null;
	return bytes;
}

// The app's solve request cap (COMPUTE_REQUEST_MAX_BYTES in packages/server
// compute/limits.ts). Duplicated rather than imported: the CLI installs the
// runtime and cannot import from it.
const COMPUTE_REQUEST_MAX_BYTES = 256 * 1024 * 1024;

/**
 * BODY_SIZE_LIMIT has to clear the compute request cap, or adapter-node's global
 * backstop rejects the upload first — with a non-JSON body the app never sees
 * and cannot log. Unset is the dangerous case, not a neutral one: adapter-node
 * falls back to 512 KB, so every upload 413s on a deployment that looks fine.
 */
export function checkBodySizeLimit(env) {
	const raw = env.BODY_SIZE_LIMIT;
	const requestCap = COMPUTE_REQUEST_MAX_BYTES;
	const asMb = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

	if (raw == null || raw === '') {
		return red(
			`BODY_SIZE_LIMIT unset — adapter-node falls back to 512 KB, so uploads over ` +
				`that fail with an opaque 413 no app log records. Set it to at least ` +
				`${asMb(requestCap)} (the compute request cap).`
		);
	}

	const bytes = parseBodySizeLimit(raw);
	if (bytes === null) {
		return red(
			`BODY_SIZE_LIMIT="${raw}" — adapter-node cannot parse this and throws on boot. ` +
				`Use a byte count or a single K/M/G suffix, e.g. "256M".`
		);
	}

	if (bytes < requestCap) {
		return yellow(
			`BODY_SIZE_LIMIT=${raw} (${asMb(bytes)}) is below the ` +
				`${asMb(requestCap)} a solve may send — larger solves fail with 413 before Selva ` +
				`sees them. Raise it to at least ${asMb(requestCap)}.`
		);
	}

	return green(`BODY_SIZE_LIMIT=${raw}`);
}

/**
 * `ADDRESS_HEADER` / `XFF_DEPTH` are read by adapter-node, not by Selva, and
 * unset they are invisible: nothing fails, nothing logs, and the deployment
 * looks healthy.
 *
 * What actually happens is that `getClientAddress()` returns the socket peer,
 * which behind a reverse proxy is the proxy — `127.0.0.1` for every request
 * from every user. Login rate limiting keys on that, so the whole instance
 * shares one bucket: five failed logins from anywhere return 429 to everyone,
 * and only a *successful* login clears a bucket, which nobody can then reach.
 *
 * `ORIGIN` is the proxy tell. It is only needed when the app is served under a
 * public URL it can't derive from its own socket, so its presence means a proxy
 * is terminating requests. Without it we say nothing: on a directly-reachable
 * app these settings are a footgun, since `X-Forwarded-For` is client-supplied
 * and anyone could then pick their own rate-limit bucket.
 */
export function checkClientAddress(env) {
	const header = env.ADDRESS_HEADER;
	const depth = env.XFF_DEPTH;

	if (!env.ORIGIN) {
		// No proxy signal — nothing to advise either way.
		return green('ADDRESS_HEADER not needed (no ORIGIN, so no reverse proxy)');
	}

	if (!header) {
		return red(
			`ADDRESS_HEADER unset while ORIGIN is set — every request looks like it came from ` +
				`the proxy, so all users share ONE login rate-limit bucket. Five failed logins ` +
				`from anyone locks out the whole instance for 15 minutes. ` +
				`Set ADDRESS_HEADER=X-Forwarded-For and XFF_DEPTH=<number of proxies>.`
		);
	}

	if (header.toLowerCase() === 'x-forwarded-for' && !depth) {
		return yellow(
			`ADDRESS_HEADER=${header} but XFF_DEPTH is unset. X-Forwarded-For is a ` +
				`client-appendable list, so a caller can prepend fake entries — adapter-node ` +
				`needs the proxy count to know which entry is real. Set XFF_DEPTH=1 for a ` +
				`single reverse proxy, 2 if a CDN or load balancer sits in front of it.`
		);
	}

	if (depth !== undefined && !/^[1-9][0-9]*$/.test(depth)) {
		return red(
			`XFF_DEPTH="${depth}" is not a positive integer — it counts proxies from the ` +
				`outside in. Use 1 for a single reverse proxy.`
		);
	}

	// A trusted address header is only safe if every request passes through the
	// proxy: on a public bind a direct caller sets the header itself and picks
	// its own rate-limit bucket.
	const host = env.HOST ?? '0.0.0.0';
	if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
		return yellow(
			`ADDRESS_HEADER=${header} is trusted but HOST=${host} leaves the app reachable ` +
				`without the proxy, so a direct caller can set the header and pick its own ` +
				`rate-limit bucket. Set HOST=127.0.0.1 and keep port 3000 closed in the ` +
				`firewall (ignore this only if the proxy runs on another host behind network isolation).`
		);
	}

	return green(`ADDRESS_HEADER=${header}${depth ? ` (XFF_DEPTH=${depth})` : ''}`);
}

// Both are auto-fixable: `selva migrate` renames old names and removes retired keys.
export function checkDeprecatedEnv(env) {
	const checks = [];

	for (const [oldName, newName] of Object.entries(RENAMED_ENV_VARS)) {
		if (env[oldName] === undefined) continue;
		checks.push(
			env[newName] === undefined
				? yellow(`${oldName} is deprecated — \`selva migrate\` renames it to ${newName}`)
				: yellow(`${oldName} is deprecated and ignored — ${newName} is set and wins`)
		);
	}

	for (const [key, now] of Object.entries(RETIRED_ENV_VARS)) {
		if (env[key] === undefined) continue;
		checks.push(yellow(`${key} is no longer read (${now}) — \`selva migrate\` removes it`));
	}

	return checks;
}

/** Where each root key's rotation overlap stands. Nothing while no rotation is in progress. */
export function checkKeyRotation(env, now = Date.now()) {
	return keyRotationStatus(env, now).flatMap(({ key, state, expires, daysLeft }) => {
		const previous = `${key}_PREVIOUS`;
		const target = key === 'SELVA_HMAC_KEY' ? 'hmac' : 'at-rest';
		if (state === 'active') {
			return [
				green(`${previous} accepted for ${daysLeft} more days (until ${expires.slice(0, 10)})`)
			];
		}
		if (state === 'expired') {
			return [
				yellow(
					`${previous} is no longer accepted: its deadline (${expires}) has passed, is not an ISO date or is too far out. ` +
						`Remove it: npx selva keys rotate ${target} --finish`
				)
			];
		}
		if (state === 'no-deadline') {
			return [
				yellow(
					`${previous} has no deadline, so the old key is accepted for good. Set ` +
						`${previous}_EXPIRES, or remove it: npx selva keys rotate ${target} --finish`
				)
			];
		}
		return [];
	});
}
