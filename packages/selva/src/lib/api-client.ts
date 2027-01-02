import type { ApiErrorBody } from '@selvajs/server/api';

export interface ApiFailure {
	ok: false;
	/** Null when no answer arrived. */
	status: number | null;
	/** Ready to show: the server's own message, else the caller's `fallback`. */
	message: string;
	code?: ApiErrorBody['code'];
	details?: ApiErrorBody['details'];
}

export type ApiResult<T> = { ok: true; status: number; body: T } | ApiFailure;

export interface ApiRequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	/** `FormData` goes out as multipart, anything else as JSON. */
	body?: unknown;
	/** What to say when the server gave no message. `status` is null when no answer arrived. */
	fallback?: string | ((status: number | null) => string);
}

const defaultFallback = (status: number | null) =>
	status === null ? 'Could not reach the server.' : `The server answered ${status}`;

/**
 * One request to Selva's own API. Never throws: a failure, network included, comes back as a
 * message to show. `T` is the JSON body; leave it out for an endpoint that answers 204.
 *
 * Not for streams or upload progress: it waits for the whole answer.
 */
export async function apiRequest<T = undefined>(
	path: string,
	{ method = 'GET', body, fallback = defaultFallback }: ApiRequestOptions = {}
): Promise<ApiResult<T>> {
	const fallbackText = (status: number | null) =>
		typeof fallback === 'string' ? fallback : fallback(status);

	let status: number;
	let ok: boolean;
	let text: string;
	try {
		const res = await fetch(path, { method, ...encodeBody(body) });
		({ status, ok } = res);
		// Read on every path: `/api/v1` answers `no-store`, and Chromium never finishes a fetch
		// whose `no-store` body stays unread.
		text = await res.text();
	} catch {
		return { ok: false, status: null, message: fallbackText(null) };
	}

	const parsed = parseJson(text);
	if (ok && parsed.valid) return { ok: true, status, body: parsed.value as T };

	const error = (parsed.value ?? {}) as Partial<ApiErrorBody>;
	return {
		ok: false,
		status,
		message: errorText(parsed.value) ?? fallbackText(status),
		code: error.code,
		details: error.details
	};
}

function encodeBody(body: unknown): RequestInit {
	if (body === undefined) return {};
	// No content type for a form: the browser adds the boundary.
	if (body instanceof FormData) return { body };
	return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function parseJson(text: string): { valid: boolean; value?: unknown } {
	if (!text) return { valid: true };
	try {
		return { valid: true, value: JSON.parse(text) };
	} catch {
		return { valid: false };
	}
}

/** `message` is the API's own; a proxy in front of it may answer `{ error: string }`. */
function errorText(body: unknown): string | undefined {
	const { message, error } = (body ?? {}) as { message?: unknown; error?: unknown };
	return [message, error].find((t): t is string => typeof t === 'string' && t !== '');
}
