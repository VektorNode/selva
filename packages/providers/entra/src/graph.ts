import type { DirectoryFailure, DirectoryResult, ILogger } from '@selvajs/platform';
import { MICROSOFT_ENDPOINTS } from './endpoints.js';

/** `Retry-After` above this is not worth holding a request for. */
const MAX_RETRY_WAIT_MS = 10_000;

interface GraphPage<T> {
	value: T[];
	'@odata.nextLink'?: string;
}

/**
 * Delegated Graph calls with one token. Advanced queries (`$search`, casts, `$count`) need
 * `ConsistencyLevel: eventual`; it costs nothing on a plain one, so every call sends it.
 *
 * Logs status codes and Graph's error code only: a Graph error body can hold names and UPNs.
 */
export class GraphClient {
	constructor(
		private readonly fetchImpl: typeof fetch,
		private readonly log: ILogger | undefined,
		private readonly sleep: (ms: number) => Promise<void> = (ms) =>
			new Promise((r) => setTimeout(r, ms)),
		/** Graph base, ending in the API version. A next link starts with it. */
		readonly base: string = MICROSOFT_ENDPOINTS.graph
	) {}

	async get<T>(token: string, pathOrUrl: string): Promise<DirectoryResult<T>> {
		const url = pathOrUrl.startsWith(`${this.base}/`) ? pathOrUrl : `${this.base}${pathOrUrl}`;
		for (let attempt = 0; ; attempt++) {
			let res: Response;
			try {
				res = await this.fetchImpl(url, {
					headers: { Authorization: `Bearer ${token}`, ConsistencyLevel: 'eventual' }
				});
			} catch {
				this.log?.warn('Graph request failed', { component: 'entra' });
				return { ok: false, reason: 'unavailable' };
			}
			if (res.ok) return { ok: true, value: (await res.json()) as T };

			const retryable = res.status === 429 || res.status === 503;
			const wait = retryAfterMs(res.headers.get('Retry-After'));
			if (retryable && attempt === 0 && wait <= MAX_RETRY_WAIT_MS) {
				await this.sleep(wait);
				continue;
			}
			const code = await graphErrorCode(res);
			this.log?.warn('Graph refused a request', { component: 'entra', status: res.status, code });
			return { ok: false, reason: failureFor(res.status) };
		}
	}

	/** Every page of a collection. A failure on any page fails the whole read. */
	async getAll<T>(token: string, path: string): Promise<DirectoryResult<T[]>> {
		const items: T[] = [];
		let next: string | undefined = path;
		while (next) {
			const page: DirectoryResult<GraphPage<T>> = await this.get<GraphPage<T>>(token, next);
			if (!page.ok) return page;
			items.push(...page.value.value);
			next = page.value['@odata.nextLink'];
		}
		return { ok: true, value: items };
	}
}

function failureFor(status: number): DirectoryFailure {
	if (status === 401 || status === 403) return 'forbidden';
	if (status === 404) return 'not_found';
	return 'unavailable';
}

function retryAfterMs(header: string | null): number {
	const seconds = Number(header);
	return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 1000;
}

async function graphErrorCode(res: Response): Promise<string | undefined> {
	try {
		const body = (await res.json()) as { error?: { code?: unknown } };
		return typeof body.error?.code === 'string' ? body.error.code : undefined;
	} catch {
		return undefined;
	}
}

/** A `$search` term inside double quotes: a quote or backslash would end it early. */
export function searchTerm(query: string): string {
	return query.replace(/["\\]/g, ' ').trim();
}
