// The Caddyfile a Selva deployment sits behind.
//
// This is the same config `infra/startup.sh.tpl` writes on the Terraform path —
// kept here as the single source so the two deployment routes can't drift.
// Anything changed in one has to be changed in the other, and a diff between
// them is a bug.
//
// Only the production (HTTPS + ACME) shape is emitted. The dev/plain-HTTP
// variant is deliberately absent: it exists in
// docs/self-hosting/deployment/Caddyfile.example for hand-editing, and a
// generator that can silently produce a no-TLS config is a footgun — Secure
// cookies are dropped over http://, so login appears to work and every
// subsequent request is anonymous.

/**
 * Present in every Caddyfile this module renders. `setup-proxy` overwrites a file that has
 * it without asking, and asks first when the file lacks it.
 */
export const CADDYFILE_MARKER = '# Written by selva setup-proxy';

/**
 * Render a Caddyfile for `domain`, reverse-proxying to the local app port.
 *
 * `www.<domain>` gets a permanent redirect to the apex. Skipped when the domain
 * is already a subdomain — `www.app.example.dev` is not a name anyone points at,
 * and Caddy would try to provision a certificate for it on first boot and log a
 * failure every retry.
 */
export function renderCaddyfile({ domain, acmeEmail, port = 3000 }) {
	// The email lands in the global options block: whitespace or a brace would add directives.
	if (!isValidAcmeEmail(acmeEmail)) {
		throw new Error(`Invalid ACME email: ${JSON.stringify(acmeEmail)}`);
	}
	const labels = domain.split('.').length;
	const wantsWww = labels === 2;

	const site = `${domain} {
	encode gzip

	# === HEADER AUTH SLOT ===
	# Forward-auth providers go here. See packages/providers/header-auth/README.md.

	reverse_proxy 127.0.0.1:${port}

	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
		X-Content-Type-Options    "nosniff"
		Referrer-Policy           "strict-origin-when-cross-origin"
		Permissions-Policy        "geolocation=(), microphone=(), camera=()"
		-Server
	}

	@static path /assets/*
	header @static Cache-Control "public, max-age=31536000, immutable"
	@api path /api/*
	header @api Cache-Control "no-cache, no-store, must-revalidate"

	# Must clear the app's own caps (the solve request cap and BODY_SIZE_LIMIT,
	# both 256 MiB) — Caddy rejects first, so a lower value here silently caps
	# every upload no matter what .env says. Write MiB: Caddy's "mb" is 10^6 bytes.
	request_body {
		max_size 256MiB
	}

	log {
		output file /var/log/caddy/access.log
		format json
	}
}`;

	const www = wantsWww
		? `

www.${domain} {
	redir https://${domain}{uri} permanent
}`
		: '';

	return `{
	email ${acmeEmail}
}

${CADDYFILE_MARKER}
${site}${www}
`;
}

/** A hostname Caddy can request a certificate for. */
export function isServableDomain(value) {
	if (typeof value !== 'string') return false;
	const domain = value.trim();
	if (domain === '' || domain.length > 253) return false;
	// Rejects bare hostnames, IPs, and anything with a scheme, port, or path —
	// ACME issues against a resolvable FQDN and nothing else. No TLD is all digits,
	// which is what tells `1.2.3.4` from a name.
	if (/^\d+$/.test(domain.split('.').at(-1))) return false;
	return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(
		domain
	);
}

/** An address safe in the Caddyfile's global block. Does not trim. */
export function isValidAcmeEmail(value) {
	return typeof value === 'string' && /^[^\s@{}"]+@[^\s@{}"]+\.[^\s@{}"]+$/.test(value);
}

/** The origin a given domain implies, for cross-checking `.env`. */
export function originFor(domain) {
	return `https://${domain}`;
}
