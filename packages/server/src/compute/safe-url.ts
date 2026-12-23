import { lookup } from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { isIP } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';
import { NoopLogger, type ILogger } from '@selvajs/platform';

/**
 * SSRF guard for the remote-definition fetch. Without it an authenticated user
 * could submit `http://169.254.169.254/...` (cloud metadata) or any intranet
 * endpoint and the server would fetch it on their behalf.
 *
 * Two layers:
 *
 *   1. `isSafeRemoteDefinitionUrl` — synchronous, DNS-free literal filter.
 *      Rejects the protocol, hostname literals, and every IP *encoding* that
 *      maps to a blocked address: dotted-decimal, integer, octal, hex,
 *      short-form, IPv4-mapped IPv6.
 *   2. `assertSafeRemoteDefinitionUrl` — resolves the hostname and re-checks the
 *      *resolved* IP, catching a public name that points at a private one.
 *
 * Outbound requests use the same resolved addresses via the guarded dispatcher.
 */

/**
 * True when `ip` (a normalized IPv4 or IPv6 literal from `isIP`/`dns.lookup`)
 * is loopback, private, link-local, or otherwise must-not-fetch. IPv4-mapped
 * IPv6 (`::ffff:a.b.c.d`) is unwrapped first so the v4 rules apply.
 */
function isBlockedIp(ip: string): boolean {
	let addr = ip.toLowerCase();

	// Unwrap IPv4-mapped IPv6 so the embedded address is judged by the IPv4
	// rules below. `URL` compresses the dotted form to hex (`::ffff:127.0.0.1`
	// → `::ffff:7f00:1`), so handle both spellings.
	const mappedDotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(addr);
	if (mappedDotted) {
		addr = mappedDotted[1];
	} else {
		const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(addr);
		if (mappedHex) {
			const hi = parseInt(mappedHex[1], 16);
			const lo = parseInt(mappedHex[2], 16);
			addr = [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff].join('.');
		}
	}

	if (isIP(addr) === 4) {
		const octets = addr.split('.').map(Number);
		if (octets.length !== 4 || octets.some((o) => o > 255)) return true; // malformed → block
		const [a, b] = octets;
		if (a === 0) return true; // 0.0.0.0/8 (incl. 0.0.0.0)
		if (a === 127) return true; // loopback
		if (a === 10) return true; // RFC1918
		if (a === 192 && b === 168) return true; // RFC1918
		if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
		if (a === 169 && b === 254) return true; // link-local + cloud metadata
		if (a === 100 && b >= 64 && b <= 127) return true; // shared address space
		if (a === 192 && b === 0 && (octets[2] === 0 || octets[2] === 2)) return true;
		if (a === 192 && b === 88 && octets[2] === 99) return true;
		if (a === 198 && (b === 18 || b === 19 || (b === 51 && octets[2] === 100))) return true;
		if (a === 203 && b === 0 && octets[2] === 113) return true;
		if (a >= 224 || addr === '168.63.129.16') return true; // multicast, reserved, Azure WireServer
		return false;
	}

	// Only global unicast, excluding special-use ranges within it.
	const [first, second] = addr.split(':').map((part) => parseInt(part || '0', 16));
	return (
		!(first >= 0x2000 && first <= 0x3fff) ||
		(first === 0x2001 && (second <= 0x1ff || second === 0xdb8)) ||
		first === 0x2002 ||
		(first === 0x3fff && second <= 0xfff)
	);
}

/**
 * Parse a bare-IPv4 hostname in any encoding browsers/glibc accept — integer
 * (`2130706433`), octal (`0177.0.0.1`), hex (`0x7f000001`), and short forms
 * (`127.1`) — into canonical dotted-decimal. An already-valid dotted-quad comes
 * back unchanged. Returns null only when the host is not a numeric IPv4 literal
 * at all, i.e. it's a real name — which is what callers use to decide whether
 * DNS resolution is needed.
 */
function canonicalizeNumericIpv4(host: string): string | null {
	// Already a clean dotted-quad — let isIP handle it directly.
	if (isIP(host) === 4) return host;

	const rawParts = host.split('.');
	if (rawParts.length === 0 || rawParts.length > 4) return null;

	const parseUInt = (s: string): number | null => {
		if (s === '') return null;
		let n: number;
		if (/^0x[0-9a-f]+$/i.test(s)) n = parseInt(s, 16);
		else if (/^0[0-7]+$/.test(s)) n = parseInt(s, 8);
		else if (/^[0-9]+$/.test(s)) n = parseInt(s, 10);
		else return null;
		return Number.isFinite(n) ? n : null;
	};

	const nums = rawParts.map(parseUInt);
	if (nums.some((n) => n === null)) return null;
	const parts = nums as number[];

	// inet_aton semantics: the final part absorbs all remaining low-order bytes.
	// 1 part  → 32-bit value; 2 → a.(24-bit); 3 → a.b.(16-bit); 4 → a.b.c.d.
	let value: number;
	switch (parts.length) {
		case 1:
			value = parts[0];
			break;
		case 2:
			if (parts[0] > 0xff || parts[1] > 0xffffff) return null;
			value = (parts[0] << 24) | parts[1];
			break;
		case 3:
			if (parts[0] > 0xff || parts[1] > 0xff || parts[2] > 0xffff) return null;
			value = (parts[0] << 24) | (parts[1] << 16) | parts[2];
			break;
		default:
			if (parts.some((p) => p > 0xff)) return null;
			value = (parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3];
	}
	value = value >>> 0; // force unsigned 32-bit
	if (value > 0xffffffff) return null;

	return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff].join(
		'.'
	);
}

/**
 * Synchronous literal pre-filter: rejects bad schemes, loopback hostnames, and
 * any IP literal (in any encoding) that maps to a blocked address. Does NOT
 * perform DNS — a public *name* that points at a private IP passes here and is
 * caught only by `assertSafeRemoteDefinitionUrl`.
 */
export function isSafeRemoteDefinitionUrl(raw: string): boolean {
	let parsed: URL;
	try {
		parsed = new URL(raw);
	} catch {
		return false;
	}
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;

	let host = parsed.hostname.toLowerCase();
	if (!host) return false;

	// Hostname literals that never reach DNS.
	if (host === 'localhost' || host.endsWith('.localhost')) return false;

	// Strip the brackets URL keeps around IPv6 literals.
	const isBracketed = host.startsWith('[') && host.endsWith(']');
	if (isBracketed) host = host.slice(1, -1);

	if (isIP(host) === 6) return !isBlockedIp(host);

	// Numeric IPv4 in any encoding → canonicalize, then judge.
	const canonical = canonicalizeNumericIpv4(host);
	if (canonical) return !isBlockedIp(canonical);

	// A real hostname — passes the literal filter; DNS resolution is the gate.
	return true;
}

/**
 * True when `raw` targets the link-local range (`169.254.0.0/16`), which
 * carries the cloud metadata service at `169.254.169.254` — the endpoint that
 * hands out a host's own IAM credentials to anything on the box.
 *
 * A far narrower judgement than {@link isSafeRemoteDefinitionUrl}, for the one
 * caller that must tolerate private addresses: an operator's own compute server
 * legitimately lives on `localhost` or a LAN, so blocking RFC1918 there would
 * reject the ordinary self-hosted layout. Nothing legitimate is ever reached
 * over link-local, so this stays blocked with no opt-out.
 *
 * Shares `canonicalizeNumericIpv4`, so the encodings that bypass a naive string
 * comparison — `http://2852039166/`, `http://0251.0376.0251.0376/`,
 * `http://0xa9fea9fe/` — all resolve to the same verdict.
 */
export function isLinkLocalUrl(raw: string): boolean {
	let host: string;
	try {
		host = new URL(raw).hostname.toLowerCase();
	} catch {
		return false;
	}
	if (!host) return false;
	if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);

	// IPv6 link-local (fe80::/10), the v6 counterpart of the range below.
	if (isIP(host) === 6) return /^fe[89ab][0-9a-f]:/.test(host);

	const canonical = canonicalizeNumericIpv4(host);
	if (!canonical) return false; // a real hostname — DNS is not this check's job
	const [a, b] = canonical.split('.').map(Number);
	return a === 169 && b === 254;
}

/**
 * Full SSRF check: literal pre-filter, then resolve every A/AAAA record and
 * reject if *any* resolved IP is blocked. Returns the original URL on success
 * so callers can `await assertSafeRemoteDefinitionUrl(url)` inline.
 *
 * Every rejection throws the same generic message so the caller gets no oracle;
 * which host was blocked and by which layer is logged server-side instead.
 */
export async function assertSafeRemoteDefinitionUrl(
	raw: string,
	logger: ILogger = new NoopLogger()
): Promise<string> {
	await resolveRemoteDefinitionAddresses(raw, logger);
	return raw;
}

async function resolveRemoteDefinitionAddresses(
	raw: string,
	logger: ILogger
): Promise<LookupAddress[]> {
	if (!isSafeRemoteDefinitionUrl(raw)) {
		logger.warn('Blocked remote definition URL', {
			component: 'Compute/ssrf',
			reason: 'literal-filter',
			host: hostOf(raw)
		});
		throw new Error('Remote definition URL is not allowed');
	}

	const host = new URL(raw).hostname.toLowerCase().replace(/^\[|\]$/g, '');

	// Already an IP literal — isSafeRemoteDefinitionUrl validated it; no DNS.
	const family = isIP(host);
	if (family) return [{ address: host, family }];

	let resolved: LookupAddress[];
	try {
		resolved = await lookup(host, { all: true });
	} catch {
		logger.warn('Blocked remote definition URL', {
			component: 'Compute/ssrf',
			reason: 'dns-lookup-failed',
			host
		});
		throw new Error('Remote definition URL is not allowed');
	}
	if (resolved.length === 0 || resolved.some((r) => isBlockedIp(r.address))) {
		const blocked = resolved.filter((r) => isBlockedIp(r.address)).map((r) => r.address);
		logger.warn('Blocked remote definition URL', {
			component: 'Compute/ssrf',
			reason: 'resolves-to-blocked-ip',
			host,
			blockedIps: blocked
		});
		throw new Error('Remote definition URL is not allowed');
	}
	return resolved;
}

/** Keep the original URL for Host and TLS while dialing only validated addresses. */
export async function createRemoteDefinitionDispatcher(
	raw: string,
	logger: ILogger = new NoopLogger()
): Promise<Agent> {
	const addresses = await resolveRemoteDefinitionAddresses(raw, logger);
	return new Agent({
		connect: {
			lookup(_host, options, callback) {
				const requestedFamily =
					options.family === 'IPv4' ? 4 : options.family === 'IPv6' ? 6 : options.family;
				const matching = requestedFamily
					? addresses.filter(({ family }) => family === requestedFamily)
					: addresses;
				const first = matching[0];
				if (!first) {
					callback(new Error('No validated address for this family'), []);
					return;
				}
				if (options.all) callback(null, matching);
				else callback(null, first.address, first.family);
			}
		}
	});
}

/**
 * Fetch through a dispatcher from `createRemoteDefinitionDispatcher`. Never pass that dispatcher
 * to the global `fetch`: Node bundles its own undici (7 on Node 24), which rejects an undici 8
 * Agent with "invalid onRequestStart method".
 */
export async function fetchPinned(
	url: string,
	init: NonNullable<Parameters<typeof undiciFetch>[1]> & { dispatcher: Agent }
): Promise<Response> {
	return (await undiciFetch(url, init)) as unknown as Response;
}

/** Best-effort hostname for logging; falls back to a truncated raw string. */
function hostOf(raw: string): string {
	try {
		return new URL(raw).hostname;
	} catch {
		return raw.slice(0, 120);
	}
}
