/**
 * Reading a request: path params, JSON bodies, multipart uploads.
 *
 * Every helper here fails by throwing `ApiError`, so a handler using them names
 * no web framework. They were written against SvelteKit's `error()` and moved
 * once the handlers themselves became transport-free — the logic never depended
 * on the framework, only the throw did.
 *
 * `requireCaller` reads identity off `ApiRequest`, never off a host's `locals`
 * — a host maps its own session shape onto `ctx`/`user` when it builds the
 * request, and nothing below this line knows how it did that.
 */

import type { AuthUser, RequestContext } from '@selvajs/platform';
import type { ZodError, ZodType } from 'zod';
import { apiError, ApiErrorCode } from './errors.js';
import type { FormField } from './multipart.js';
import type { ApiRequest } from './types.js';

/**
 * The authenticated caller, or a 401.
 *
 * `ctx` and `user` are optional on `ApiRequest` because a host builds one for
 * anonymous requests too (share-token solves reach handlers with a `ctx` and no
 * `user`). Every handler that needs an identity narrows it here rather than
 * asserting the fields non-null, so the unauthenticated path fails as a denial
 * instead of a crash.
 */
export function requireCaller(req: ApiRequest): { ctx: RequestContext; user: AuthUser } {
	if (!req.ctx || !req.user) {
		apiError(401, ApiErrorCode.UNAUTHORIZED, 'Unauthorized');
	}
	return { ctx: req.ctx, user: req.user };
}

/**
 * Refuse an API key: for actions whose effect outlives the key (members,
 * invites, keys themselves), so revoking a leaked key ends what it did.
 */
export function requireSession(req: ApiRequest, message: string): void {
	if (req.ctx?.apiScope) apiError(403, ApiErrorCode.FORBIDDEN, message);
}

/**
 * Fail with a Zod error's messages, one per field.
 *
 * The top-level `message` names the first problem so a human reading the
 * response learns something without parsing `fields`.
 */
export function throwZodError(err: ZodError): never {
	const fields: Record<string, string> = {};
	for (const issue of err.issues) {
		const key = issue.path.length ? issue.path.join('.') : '_';
		// First message per field wins; later issues on the same path are
		// usually redundant refinements.
		if (!(key in fields)) fields[key] = issue.message;
	}
	const first = err.issues[0];
	const path = first.path.length ? `${first.path.join('.')}: ` : '';
	apiError(400, ApiErrorCode.VALIDATION_FAILED, `${path}${first.message}`, fields);
}

// ============================================================================
// Path params
// ============================================================================

/**
 * Read required path params, 400ing on any that is missing or blank.
 *
 * A router types every param as `string`, but a route can be reached with an
 * empty segment — this catches that instead of letting a stale non-null
 * assertion paper over it.
 *
 * Does **not** validate format — a guid-shaped param still goes through a
 * schema where the route cares. Replaces the `if (!id) apiError(...)` preamble,
 * not the schema check.
 */
export function requireParams<K extends string>(
	params: Partial<Record<string, string>>,
	...names: K[]
): Record<K, string> {
	const out = {} as Record<K, string>;
	const missing: string[] = [];

	for (const name of names) {
		const value = params[name];
		if (!value) {
			missing.push(name);
			continue;
		}
		out[name] = value;
	}

	if (missing.length) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`Missing path parameter${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`
		);
	}
	return out;
}

/**
 * Read a path param through a Zod schema, 400ing on a bad value.
 *
 * The format-checking counterpart to `requireParams` — for guids, enum-shaped
 * segments, anything where "present" isn't the same as "valid".
 */
export function parseParam<T>(value: string | undefined, schema: ZodType<T>, name: string): T {
	const parsed = schema.safeParse(value);
	if (!parsed.success) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, `Invalid or missing ${name}`);
	}
	return parsed.data;
}

// ============================================================================
// Request bodies
// ============================================================================

/**
 * Parse and validate a JSON body. Broken JSON is a 400, not a 500 from
 * `request.json()`.
 *
 * `missingAs` covers endpoints whose fields are all optional: passing `{}` lets
 * an empty body mean "no changes" instead of a validation failure. Only an
 * empty body: a truncated `{"versionId":…` read as "no changes" would publish
 * the draft instead of rolling back.
 */
export async function parseBody<T>(
	request: Request,
	schema: ZodType<T>,
	{ missingAs }: { missingAs?: unknown } = {}
): Promise<T> {
	const text = await request.text().catch(() => '');
	let raw: unknown = null;
	if (text.trim()) {
		try {
			raw = JSON.parse(text);
		} catch {
			apiError(400, ApiErrorCode.VALIDATION_FAILED, 'The request body is not valid JSON.');
		}
	}
	const parsed = schema.safeParse(raw ?? missingAs ?? null);
	if (!parsed.success) throwZodError(parsed.error);
	return parsed.data;
}

// ============================================================================
// Uploads
// ============================================================================

/** A form body of which only the declared fields can be read, so none stays undocumented. */
export interface UploadForm<K extends string = string> {
	get: (name: K) => FormDataEntryValue | null;
}

const parsedForms = new WeakMap<Request, Promise<FormData>>();

/**
 * The request's form body, parsed once: the idempotency fingerprint reads it
 * before the handler does, and a definition upload is too large to buffer twice.
 * On an idempotent route, `request.formData()` throws: the body is already used.
 * A conformance test keeps handlers off it.
 *
 * A handler passes its `fields` from `multipart.ts`; the types then refuse any other name.
 */
export function readForm(request: Request): Promise<FormData>;
export function readForm<F extends FormField>(
	request: Request,
	fields: readonly F[]
): Promise<UploadForm<F['field']>>;
export function readForm(request: Request): Promise<FormData> {
	let form = parsedForms.get(request);
	if (!form) {
		form = request
			.formData()
			.catch(() =>
				apiError(400, ApiErrorCode.VALIDATION_FAILED, 'The request body is not a valid form.')
			);
		parsedForms.set(request, form);
	}
	return form;
}

/**
 * Pull a required file out of a multipart body and check its size and, where
 * given, its extension.
 *
 * A second line of defence, not the first: a host's body-size guard should
 * reject an oversized request before it is buffered. This catches a file that
 * is individually too large inside a request that isn't.
 *
 * Caps are passed in rather than read here — they are deployment config, and a
 * package that resolved them would pin every host to one source of truth.
 */
export function requireUpload<K extends string>(
	form: UploadForm<K>,
	field: NoInfer<K>,
	{
		maxBytes,
		extensions,
		contentTypes,
		label = 'File'
	}: {
		maxBytes: number;
		extensions?: readonly string[];
		contentTypes?: { allowed: ReadonlySet<string>; message: string };
		label?: string;
	}
): { file: File; extension: string } {
	const file = form.get(field);
	if (!(file instanceof File) || file.size === 0) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, `A ${label.toLowerCase()} is required`);
	}

	const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
	if (extensions && !extensions.includes(extension)) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`File type not allowed. Allowed: ${extensions.join(', ')}`
		);
	}

	if (contentTypes && !contentTypes.allowed.has(file.type)) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, contentTypes.message);
	}

	if (file.size > maxBytes) {
		apiError(
			400,
			ApiErrorCode.VALIDATION_FAILED,
			`${label} too large. Max size: ${maxBytes / (1024 * 1024)} MB`
		);
	}

	return { file, extension };
}

/** A multipart text field, trimmed and length-capped. Absent stays `undefined`. */
export function formText<K extends string>(
	form: UploadForm<K>,
	field: NoInfer<K>,
	{ maxLength }: { maxLength?: number } = {}
): string | undefined {
	const raw = form.get(field);
	if (typeof raw !== 'string') return undefined;
	const trimmed = raw.trim();
	if (!trimmed) return undefined;
	return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}
