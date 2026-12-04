import { env } from '#lib/server/env.js';

/**
 * The request's URL as the browser sees it. A configured ORIGIN takes precedence over the
 * adapter's request URL, including when a development server or custom adapter supplies it.
 */
export function publicUrl(url: URL): URL {
	if (!env.ORIGIN) return url;
	// No `url.hash`: the server never receives one, and SvelteKit's request URL throws on access.
	const result = new URL(env.ORIGIN);
	result.pathname = url.pathname;
	result.search = url.search;
	return result;
}

export function configuredHttpOrigin(value: string | undefined): string | undefined {
	const url = value ? URL.parse(value) : null;
	if (url?.protocol === 'http:' || url?.protocol === 'https:') return url.origin;
}

/** Links carrying credentials require an operator-set origin or a loopback URL. */
export function trustedPublicOrigin(url: URL): string | undefined {
	if (env.ORIGIN) return configuredHttpOrigin(env.ORIGIN);
	if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
		return configuredHttpOrigin(url.origin);
	}
}
