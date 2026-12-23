/**
 * The transport-free error type every API handler raises.
 *
 * `apiError` used to throw SvelteKit's `error()` directly, which welded all 151
 * of its call sites to one framework. `ApiError` carries the same envelope as a
 * plain exception; the host adapter converts it to whatever its framework
 * expects (see `toApiResponse`). Call sites are unchanged — only the throw
 * site and the boundary know the difference.
 */

/** Stable, machine-readable error codes. Append-only — never renumber/rename. */
export const ApiErrorCode = {
	VALIDATION_FAILED: 'VALIDATION_FAILED',
	UNAUTHORIZED: 'UNAUTHORIZED',
	FORBIDDEN: 'FORBIDDEN',
	NOT_FOUND: 'NOT_FOUND',
	CONFLICT: 'CONFLICT',
	UNPROCESSABLE: 'UNPROCESSABLE',
	COMPUTE_UNAVAILABLE: 'COMPUTE_UNAVAILABLE',
	SETUP_REQUIRED: 'SETUP_REQUIRED',
	INTERNAL: 'INTERNAL',
	/** API tokens are switched off or misconfigured here; browser sessions still work. */
	API_TOKENS_UNAVAILABLE: 'API_TOKENS_UNAVAILABLE',
	/** Too many requests, or a share link's solve cap is spent. `Retry-After`, when sent, says when to retry. */
	RATE_LIMITED: 'RATE_LIMITED',
	/** The key is valid, but the host's holder policy no longer lets its owner hold API tokens. */
	API_TOKEN_HOLDER_REFUSED: 'API_TOKEN_HOLDER_REFUSED',
	/** The caller's last sign-in at the identity provider is too old for this; sign in again. */
	SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
	/** A group or IdP role keeps this membership; `details.sources` names them. Change the source. */
	MANAGED_MEMBERSHIP: 'MANAGED_MEMBERSHIP',
	/** An IdP role grants this platform permission; `details.sources` names it. */
	MANAGED_PERMISSION: 'MANAGED_PERMISSION',
	/** The directory needs a fresh delegated token; `details.startUrl` starts the round trip. */
	DIRECTORY_CONSENT_REQUIRED: 'DIRECTORY_CONSENT_REQUIRED',
	/** The directory group hides its members, so it can't be linked. */
	GROUP_HIDDEN_MEMBERSHIP: 'GROUP_HIDDEN_MEMBERSHIP',
	/** The directory group's members could not be read, so it can't be linked. */
	GROUP_UNREADABLE: 'GROUP_UNREADABLE',
	/** The group's members come from a directory and can't be edited here. */
	DIRECTORY_GROUP: 'DIRECTORY_GROUP',
	/** A valid provider token whose user lacks the client's option ("MCP allowed"). Ask an admin. */
	BEARER_NOT_ALLOWED: 'BEARER_NOT_ALLOWED'
} as const;

export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export class ApiError extends Error {
	readonly status: number;
	readonly code: ApiErrorCode;
	/** Per-field validation messages, keyed by dotted path. Only on VALIDATION_FAILED. */
	readonly fields?: Record<string, string>;
	/** Machine-readable context, e.g. `requiredScope` on a scope refusal. */
	readonly details?: Record<string, string>;

	constructor(
		status: number,
		code: ApiErrorCode,
		message: string,
		fields?: Record<string, string>,
		details?: Record<string, string>
	) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.code = code;
		this.fields = fields;
		this.details = details;
	}
}

export interface ApiErrorBody {
	message: string;
	code: ApiErrorCode;
	fields?: Record<string, string>;
	details?: Record<string, string>;
}

export function toErrorBody(err: ApiError): ApiErrorBody {
	const body: ApiErrorBody = { message: err.message, code: err.code };
	if (err.fields) body.fields = err.fields;
	if (err.details) body.details = err.details;
	return body;
}

export function isApiError(err: unknown): err is ApiError {
	return err instanceof ApiError;
}

/** Raise a structured API error. The only way handlers should fail. */
export function apiError(
	status: number,
	code: ApiErrorCode,
	message: string,
	fields?: Record<string, string>,
	details?: Record<string, string>
): never {
	throw new ApiError(status, code, message, fields, details);
}

/** Default code for a status, for mapping errors that carry no code of their own. */
export function codeForStatus(status: number): ApiErrorCode {
	switch (status) {
		case 400:
			return ApiErrorCode.VALIDATION_FAILED;
		case 401:
			return ApiErrorCode.UNAUTHORIZED;
		case 403:
			return ApiErrorCode.FORBIDDEN;
		case 404:
			return ApiErrorCode.NOT_FOUND;
		case 409:
			return ApiErrorCode.CONFLICT;
		case 422:
			return ApiErrorCode.UNPROCESSABLE;
		case 429:
			return ApiErrorCode.RATE_LIMITED;
		case 503:
			return ApiErrorCode.COMPUTE_UNAVAILABLE;
		default:
			return ApiErrorCode.INTERNAL;
	}
}
