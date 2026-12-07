/** Where the provider reaches Microsoft: the sign-in authority and Graph. */
export interface EntraEndpoints {
	/** Authorize, token and key URLs hang off `<login>/<tenant>/`; the issuer is `<login>/<tenant>/v2.0`. */
	login: string;
	/** Graph base, ending in the API version. */
	graph: string;
}

export const MICROSOFT_ENDPOINTS: EntraEndpoints = {
	login: 'https://login.microsoftonline.com',
	graph: 'https://graph.microsoft.com/v1.0'
};

/** Hosts a development authority may sit on. `host.docker.internal` is the host seen from a container. */
const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);

/**
 * `ENTRA_DEV_AUTHORITY`: a fake tenant on this machine, serving sign-in at its root and Graph under
 * `/graph/v1.0`. Anything off-machine is refused: the authority is what Selva trusts to say who
 * someone is, so a stray value in a production `.env` must stop the boot, not move that trust.
 */
export function devEndpoints(authority: string): EntraEndpoints {
	let url: URL;
	try {
		url = new URL(authority);
	} catch {
		throw new Error(`ENTRA_DEV_AUTHORITY is not a URL: ${authority}`);
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error(`ENTRA_DEV_AUTHORITY must be http or https: ${authority}`);
	}
	if (!DEV_HOSTS.has(url.hostname)) {
		throw new Error(
			`ENTRA_DEV_AUTHORITY must point at this machine (localhost, 127.0.0.1, [::1] or host.docker.internal), not ${url.hostname}. It is for the development sandbox only.`
		);
	}
	if (url.pathname !== '/' || url.search || url.hash) {
		throw new Error(`ENTRA_DEV_AUTHORITY is an origin without a path: ${authority}`);
	}
	return { login: url.origin, graph: `${url.origin}/graph/v1.0` };
}
