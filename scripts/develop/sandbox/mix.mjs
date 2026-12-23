// Which providers a sandbox runs, and the environment that follows from them.
//
//   <provider> = local | supabase | header | entra
//   --data local|supabase  --storage local|supabase  --tenancy single|multi
//
// Data and storage follow the provider; header and entra keep them on local, as customers run
// them. Entra is single-tenant only: its links and the password admin sit beside local's files.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCompany } from './company.mjs';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const PROVIDERS = ['local', 'supabase', 'header', 'entra'];
const BACKENDS = ['local', 'supabase'];
const TENANCIES = ['single', 'multi'];

/** The browser's URL in dev. Header puts Caddy here and Vite behind it on APP_PORT + 1. */
export const APP_PORT = Number(process.env.SELVA_SANDBOX_PORT ?? 5273);
/** The browser's URL with `--docker`. */
export const DOCKER_PORT = Number(process.env.SELVA_SANDBOX_DOCKER_PORT ?? 8180);
export const FAKE_ENTRA_PORT = Number(process.env.SELVA_SANDBOX_ENTRA_PORT ?? 5280);
export const LOCAL_COMPUTE_PORT = Number(process.env.SELVA_COMPUTE_LOCAL_PORT ?? 6510);

// Throwaway keys for throwaway data. Never reuse them anywhere real.
export const SANDBOX_KEYS = {
	SELVA_HMAC_KEY: '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff', // gitleaks:allow Fixed sandbox signing key.
	SELVA_AT_REST_KEY: 'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100'
};

// The Supabase CLI stack's fixed local-dev values (packages/providers/supabase/supabase/config.toml).
// API is 54421, not the 54321 the Supabase docs use. Not secrets.
export const SUPABASE_ENV = {
	SUPABASE_URL: 'http://127.0.0.1:54421',
	SUPABASE_ANON_KEY: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', // gitleaks:allow Default key for the local Supabase CLI stack.
	SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz', // gitleaks:allow Default key for the local Supabase CLI stack.
	SUPABASE_JWT_SECRET: 'super-secret-jwt-token-with-at-least-32-characters-long',
	SUPABASE_PUBLIC_BUCKET: 'selva-public',
	SUPABASE_PRIVATE_BUCKET: 'selva-private',
	SUPABASE_ENABLE_SELF_SIGNUP: 'true'
};
export const SUPABASE_PORT = Number(new URL(SUPABASE_ENV.SUPABASE_URL).port);

function option(argv, name, allowed, fallback) {
	const at = argv.indexOf(`--${name}`);
	if (at === -1) return fallback;
	const value = argv[at + 1];
	if (!allowed.includes(value)) {
		throw new Error(`--${name} takes ${allowed.join(' | ')}, got "${value ?? ''}".`);
	}
	return value;
}

/** Throws on an unknown value, so a typo never boots a shape nobody asked for. */
export function parseMix(auth, argv = []) {
	if (!PROVIDERS.includes(auth)) {
		throw new Error(`The provider is ${PROVIDERS.join(' | ')}, got "${auth}".`);
	}
	const backend = auth === 'supabase' ? 'supabase' : 'local';
	const mix = {
		auth,
		data: option(argv, 'data', BACKENDS, backend),
		storage: option(argv, 'storage', BACKENDS, backend),
		tenancy: option(argv, 'tenancy', TENANCIES, 'single')
	};
	if (auth === 'entra' && (mix.data !== 'local' || mix.tenancy !== 'single')) {
		throw new Error('entra runs on local data, single-tenant: that is the only shape it supports.');
	}
	return mix;
}

export function usesSupabase(mix) {
	return mix.auth === 'supabase' || mix.data === 'supabase' || mix.storage === 'supabase';
}

/** `header`, or `header+data-supabase+multi` when a slot differs from its default. */
export function mixLabel(mix) {
	const plain = parseMix(mix.auth);
	const parts = [mix.auth];
	if (mix.data !== plain.data) parts.push(`data-${mix.data}`);
	if (mix.storage !== plain.storage) parts.push(`storage-${mix.storage}`);
	if (mix.tenancy !== plain.tenancy) parts.push(mix.tenancy);
	return parts.join('+');
}

/** The flags that rebuild `mix`: `local --tenancy multi`. */
export function mixArgs(mix) {
	const plain = parseMix(mix.auth);
	const args = [mix.auth];
	for (const slot of ['data', 'storage', 'tenancy']) {
		if (mix[slot] !== plain[slot]) args.push(`--${slot}`, mix[slot]);
	}
	return args.join(' ');
}

/** One folder per mix: a store written by one shape must not be read by another. */
export function dataDir(mix) {
	return path.join(rootDir, '.selva-data', `sandbox-${mixLabel(mix)}`);
}

/** The fake tenant's origin as the app reaches it: the same from a container, via Caddy. */
export const fakeEntraOrigin = `http://localhost:${FAKE_ENTRA_PORT}`;

/**
 * Everything the app needs for `mix` at `origin`. Complete on its own: the dev server is told to
 * skip packages/selva/.env, so nothing from a personal setup leaks in.
 */
export function appEnv(mix, origin) {
	const company = loadCompany();
	const admin = company.people.find((p) => p.key === company.orgs[0].owner);
	const env = {
		SELVA_AUTH_PROVIDER: mix.auth,
		SELVA_DATA_PROVIDER: mix.data,
		SELVA_STORAGE_PROVIDER: mix.storage,
		SELVA_TENANCY: mix.tenancy,
		ORIGIN: origin,
		SELVA_BRAND_NAME: 'Sandbox',
		// The company seeds share links and a platform project; both are off by default.
		SELVA_FLAG_ENABLE_SHARING: 'true',
		SELVA_FLAG_ENABLE_PLATFORM_PROJECTS: 'true',
		// Header and Entra have no /setup: the first sign-in with this address becomes admin. The
		// CLI also asks for it multi-tenant. Under local and Supabase /setup claims it anyway.
		BOOTSTRAP_INSTANCE_ADMIN_EMAIL: admin.upn ?? admin.email,
		...SANDBOX_KEYS,
		...(usesSupabase(mix) ? SUPABASE_ENV : {})
	};
	if (mix.auth === 'entra') {
		Object.assign(env, {
			ENTRA_TENANT_ID: company.tenant.id,
			ENTRA_CLIENT_ID: company.tenant.client,
			ENTRA_CLIENT_SECRET: 'sandbox-client-secret',
			ENTRA_DEV_AUTHORITY: fakeEntraOrigin
		});
	}
	return env;
}

export function parseEnv(text) {
	const out = {};
	for (const line of text.split(/\r?\n/)) {
		const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
		if (match) out[match[1]] = match[2].replace(/^"(.*)"$/, '$1');
	}
	return out;
}

export function readJson(file) {
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}
