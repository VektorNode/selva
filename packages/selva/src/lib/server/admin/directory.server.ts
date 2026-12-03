import type { DirectoryFailure, IDirectory } from '@selvajs/platform';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { getAuthProvider } from '#lib/server/providers.server.js';

/** The auth provider's directory, or 404: the routes don't exist on an instance without one. */
export function requireDirectory(): IDirectory {
	const directory = getAuthProvider().directory;
	if (!directory) apiError(404, ApiErrorCode.NOT_FOUND, 'Not found');
	return directory;
}

/** Where the page sends an admin to consent, and back to the directory page afterwards. */
export function directoryConsentUrl(redirectTo = '/admin/directory'): string {
	const provider = getAuthProvider().oauth?.listProviders()[0] ?? '';
	return (
		`/auth/oauth/start?provider=${encodeURIComponent(provider)}&purpose=directory` +
		`&redirectTo=${encodeURIComponent(redirectTo)}`
	);
}

/** One answer per directory failure, shared by every directory route. */
export function failDirectory(reason: DirectoryFailure): never {
	switch (reason) {
		case 'token_required':
			return apiError(
				401,
				ApiErrorCode.DIRECTORY_CONSENT_REQUIRED,
				'Sign in to the directory again to continue.',
				undefined,
				{ startUrl: directoryConsentUrl() }
			);
		case 'forbidden':
			return apiError(403, ApiErrorCode.FORBIDDEN, 'The directory refused this request.');
		case 'not_found':
			return apiError(404, ApiErrorCode.NOT_FOUND, 'Not found in the directory.');
		case 'unavailable':
			return apiError(503, ApiErrorCode.INTERNAL, 'The directory is not reachable right now.');
	}
}

/** `?q=`, at least two characters: a one-letter search reads half the directory. */
export function requireSearchQuery(url: URL): string {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (q.length < 2 || q.length > 100) {
		apiError(400, ApiErrorCode.VALIDATION_FAILED, 'Search for at least two characters.');
	}
	return q;
}
