import { describe, it, expect } from 'vitest';
import {
	isPublicRoute,
	isStaticAsset,
	isSelfGatingApiRoute
} from '#lib/server/hooks/publicRoutes.server.js';

/**
 * `hooks.server.ts` runs deny-by-default: any path not classified as public
 * or a static asset requires a session. These tests pin the classification
 * for high-stakes paths so a refactor of the allowlists can't silently
 * flip a gated route public (or vice versa).
 *
 * The lists are short and obvious enough that exhaustive coverage isn't
 * the goal — the goal is "if this test goes red, the auth boundary moved."
 */
describe('isPublicRoute', () => {
	it.each([
		['/'],
		['/login'],
		['/setup'],
		['/accept-invite'],
		['/logout'],
		['/logout/'], // form action also matches the prefix
		['/auth/supabase/start'],
		['/auth/supabase/callback'],
		['/api/health'],
		// The post-update poller hits readiness across a restart, when no session
		// is guaranteed. Both probes are exact-match entries — neither inherits
		// public status from the other.
		['/api/health/ready'],
		['/api/v1/openapi.json'],
		// Self-gating: needs a key, which every /api/v1 call it makes checks.
		['/mcp'],
		// OAuth discovery, registration and token exchange take no session: MCP
		// clients call them server-to-server.
		['/.well-known/oauth-protected-resource'],
		['/.well-known/oauth-protected-resource/mcp'],
		['/.well-known/oauth-authorization-server'],
		['/oauth/register'],
		['/oauth/token'],
		// The blob proxy is self-gating: it must pass the hook so it can apply
		// per-asset-class auth itself (public branding for guests, 401 for
		// org/project assets without a session).
		['/api/files/orgs/abc/branding/logo.webp'],
		['/api/files/definitions/00000000-0000-0000-0000-000000000000/cover.webp'],
		// The API reference reads no tenant data.
		['/docs/api'],
		// An MCP solve's output files, served by an unguessable token.
		['/mcp/files/some-token/part.dwg']
	])('classifies %j as public', (path) => {
		expect(isPublicRoute(path)).toBe(true);
	});

	it.each([
		// Authenticated app surfaces.
		['/library'],
		['/library/abc-guid'],
		['/projects'],
		['/admin'],
		['/admin/users'],
		// Authenticated APIs (every /api/* except /api/health).
		['/api/v1/projects'],
		['/api/v1/definitions'],
		['/api/v1/compute'],
		['/api/v1/orgs/org-1/invites'],
		['/api/admin/users'],
		['/api/admin/orgs'],
		// Unknown future routes inherit "gated".
		['/billing'],
		['/billing/invoice/123'],
		['/help'],
		['/whatever'],
		['/docsX'],
		['/mcp/other'],
		['/.well-known/anything-else'],
		['/oauth/other'],
		// Consent needs the user's session.
		['/oauth/authorize']
	])('classifies %j as NOT public (deny-by-default)', (path) => {
		expect(isPublicRoute(path)).toBe(false);
	});

	it('treats /api/files as self-gating, not other /api routes', () => {
		expect(isSelfGatingApiRoute('/api/files/orgs/abc/branding/logo.webp')).toBe(true);
		expect(isSelfGatingApiRoute('/api/files/anything')).toBe(true);
		expect(isSelfGatingApiRoute('/api/v1/projects')).toBe(false);
		expect(isSelfGatingApiRoute('/api/health')).toBe(false);
		// `/api/filesX` must not be admitted by a loose prefix.
		expect(isSelfGatingApiRoute('/api/filesX/y')).toBe(false);
	});

	it('treats both solve-events routes as self-gating', () => {
		// The SSE stream IS the bare path (the stream is a query param), while the
		// Compute callback carries a solveId segment. A trailing slash on the prefix
		// admits only the callback, and the live channel then dies with the stream
		// denied before its route runs — silently, since the solve itself succeeds.
		expect(isSelfGatingApiRoute('/api/v1/solve-events')).toBe(true);
		expect(isSelfGatingApiRoute('/api/v1/solve-events/9f0c-solve-id')).toBe(true);
		// The cancel route is a sibling, not under this prefix, and stays gated.
		expect(isSelfGatingApiRoute('/api/v1/solve/abc/cancel')).toBe(false);
	});

	it('lets a share-link viewer poll a detached solve, which has no session behind it', () => {
		expect(isSelfGatingApiRoute('/api/v1/solves/9f0c-solve-id')).toBe(true);
		expect(isSelfGatingApiRoute('/api/v1/solvesX/9f0c')).toBe(false);
	});

	it('does not treat /loginX as public via prefix match', () => {
		// /login is exact-match in PUBLIC_PAGE_ROUTES — a sibling like
		// /login-other-thing must not be admitted by accident.
		expect(isPublicRoute('/login-other')).toBe(false);
		expect(isPublicRoute('/setupX')).toBe(false);
	});

	it('does not admit health-probe siblings via prefix match', () => {
		// Both probes are exact-match entries in the public API allowlist. A route
		// added under /api/health/ later must inherit "gated", not public.
		expect(isPublicRoute('/api/healthz')).toBe(false);
		expect(isPublicRoute('/api/health/ready/detail')).toBe(false);
		expect(isPublicRoute('/api/health/secrets')).toBe(false);
	});
});

describe('isStaticAsset', () => {
	it.each([
		['/_app/immutable/chunks/x.js'],
		['/favicon/16.png'],
		['/favicon.svg'],
		['/robots.txt']
	])('classifies %j as a static asset', (path) => {
		expect(isStaticAsset(path)).toBe(true);
	});

	it.each([['/'], ['/login'], ['/api/projects'], ['/_admin/something'], ['/favicon-other.png']])(
		'classifies %j as NOT a static asset',
		(path) => {
			expect(isStaticAsset(path)).toBe(false);
		}
	);
});
