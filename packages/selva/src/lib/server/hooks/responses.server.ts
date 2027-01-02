import { isApiError } from '@selvajs/server/api';
import { applySecurityHeaders } from '@selvajs/server/http';
import { renderThrown, REQUEST_ID_HEADER } from '@selvajs/server/logging';
import { deniesFraming } from '#lib/server/framing.js';
import { getErrorReporter, getLogger } from '#lib/server/providers.server.js';

// ============================================================================
// Response headers
// ============================================================================
//
// Applied to every response — successful resolves and the 401/503
// refusals of the auth gate. The browser-hardening set (nosniff, Referrer-Policy,
// Permissions-Policy, HSTS in production) lives in `@selvajs/server/http` —
// see `applySecurityHeaders` there. Cache-control stays here: it encodes this
// app's asset layout.
//
// Frame headers are the one route-dependent piece (`deniesFraming`).

export function applyResponseHeaders(
	response: Response,
	pathname: string,
	requestId: string
): Response {
	applySecurityHeaders(response, {
		hsts: process.env.NODE_ENV === 'production',
		denyFraming: deniesFraming(pathname)
	});

	// Echoed so a user reporting "request X failed" gives an operator the
	// exact key to grep logs with.
	response.headers.set(REQUEST_ID_HEADER, requestId);

	// Cache-control: hashed build assets are immutable; other static assets
	// get a short TTL.
	if (pathname.startsWith('/_app/')) {
		response.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
	} else if (pathname.startsWith('/api/v1/') && !response.headers.has('Cache-Control')) {
		// Authenticated JSON: no intermediary may keep a copy.
		response.headers.set('Cache-Control', 'private, no-store');
	} else if (
		pathname.startsWith('/favicon/') ||
		pathname === '/favicon.svg' ||
		pathname === '/robots.txt'
	) {
		response.headers.set('Cache-Control', 'public, max-age=604800');
	}

	return response;
}

/**
 * Copies the request id into an API error's JSON body, so a client that logs only the body still
 * has the id an operator greps for. The header alone is lost by most HTTP client error paths.
 */
export async function withRequestIdInErrorBody(
	response: Response,
	pathname: string
): Promise<Response> {
	if (response.status < 400 || !pathname.startsWith('/api/')) return response;
	if (!response.headers.get('Content-Type')?.includes('application/json')) return response;
	const requestId = response.headers.get(REQUEST_ID_HEADER);
	if (!requestId) return response;
	let body: unknown;
	try {
		body = await response.clone().json();
	} catch {
		return response;
	}
	if (!body || typeof body !== 'object' || Array.isArray(body) || 'requestId' in body) {
		return response;
	}
	const headers = new Headers(response.headers);
	headers.delete('Content-Length');
	return new Response(JSON.stringify({ ...body, requestId }), {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}

export const handleError: import('@sveltejs/kit/hooks').HandleServerError = ({
	kind,
	error,
	event
}) => {
	// `error(...)` bodies already carry `code`/`fields`, so they reach the client as thrown.
	if (kind === 'app') return error;
	if (kind !== 'unknown') {
		return error.status === 404 ? { message: 'Page not found.', code: 'NOT_FOUND' } : error;
	}
	// Backstop only. `ApiError` reaching here means a page load called a guard
	// without going through `asHttpError()`.
	if (isApiError(error)) {
		return {
			status: error.status,
			message: error.message,
			code: error.code,
			fields: error.fields,
			details: error.details
		};
	}
	// SvelteKit's default logging drops `cause`, which is where provider
	// adapters tend to stash the real reason (Supabase network error, fs
	// EACCES, etc.) — kept as a separate field so the message still groups
	// cleanly while the stack stays searchable.
	//
	// `locals.log` already carries requestId/method/route, but handleError can
	// fire before `handle` populates locals (a throw in an earlier hook), so
	// fall back to the root logger and re-state the fields.
	const log =
		event.locals.log ??
		getLogger().child({ method: event.request.method, route: event.url.pathname });
	log.error('Unhandled error', {
		component: 'handleError',
		err: renderThrown(error),
		cause: error instanceof Error && error.cause ? String(error.cause) : undefined
	});
	// Only reached for genuinely unexpected errors — intentional HTTP outcomes
	// (incl. the compute route's `apiError(500)` on a failed solve) are
	// `HttpError`s handled above. No-op unless SENTRY_DSN is configured.
	getErrorReporter().capture(error, {
		method: event.request.method,
		route: event.url.pathname,
		userId: event.locals.ctx?.userId || undefined,
		orgId: event.locals.ctx?.actingOrgId
	});
	return { message: 'An unexpected error occurred.', code: 'INTERNAL' };
};
