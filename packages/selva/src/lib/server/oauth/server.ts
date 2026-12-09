/**
 * This instance's OAuth authorization server for MCP clients. The protocol lives
 * in `@selvajs/server/oauth`; this file supplies the secret, the SSRF-guarded
 * metadata fetch, per-IP limits for both endpoints, and the broker for providers
 * that issue API tokens.
 */

import { json, type RequestEvent } from '@sveltejs/kit';
import { hmacKeys } from '#lib/server/keys.server.js';
import { reconcileDeps } from '#lib/server/provisioning.server.js';
import { getAuthProvider, getLogger, getPermissionStore } from '#lib/server/providers.server.js';
import {
	createRemoteDefinitionDispatcher,
	createComputeRateLimiter,
	fetchPinned,
	readBodyWithCap
} from '@selvajs/server/compute';
import {
	CODE_TTL_MS,
	createIssuedTokenList,
	createOAuthBroker,
	createOAuthServer,
	type BrokerDeps,
	type OAuthBroker,
	type OAuthServer
} from '@selvajs/server/oauth';
import { reconcileProvisionedAccess, syncDirectoryGroups } from '@selvajs/server/provisioning';
import { MIN_TOKEN_SECRET_LENGTH } from '@selvajs/server/tokens';

const METADATA_TIMEOUT_MS = 5_000;
const METADATA_MAX_BYTES = 64 * 1024;

// One slot, as for `/mcp`: the origin comes from the request, so a map would grow
// with whatever hosts a caller sends. Re-keyed on the secret, like the token codecs.
let cached: { origin: string; secret: string; server: OAuthServer } | null = null;
// Outlives `cached`, so rebuilding the server for another origin can't forget a redeemed code.
const redeemedCodes = new Map<string, number>();
// One per process: the broker writes it, the hook reads it on every provider-token request.
const issuedTokens = createIssuedTokenList();

export function issuedTokenList() {
	return issuedTokens;
}

/** What the broker needs, or null when the auth provider issues no API tokens of its own. */
export function brokerDeps(): BrokerDeps | null {
	const auth = getAuthProvider();
	if (!auth.bearer) return null;
	const log = getLogger();
	return {
		bearer: auth.bearer,
		issued: issuedTokens,
		auth,
		permissions: getPermissionStore(),
		provisioning: auth.provisioning,
		directory: auth.directory,
		linkedGroupIds: async () =>
			(await auth.directory?.listLinkedGroups())?.map((g) => g.externalId) ?? [],
		syncDirectoryGroups: (userId, groups) =>
			syncDirectoryGroups(reconcileDeps(log), userId, groups),
		reconcile: (userId) => reconcileProvisionedAccess(reconcileDeps(log), userId),
		log
	};
}

// Reads the providers per call, as everything else here does: the server outlives a provider
// swap in tests.
const lazyBroker: OAuthBroker = {
	redeem: async (input) => {
		const deps = brokerDeps();
		if (!deps) return { ok: false, error: 'invalid_grant', description: 'Sign in again.' };
		return createOAuthBroker(deps).redeem(input);
	}
};

// The key is minted at consent, before its code is redeemed. A client that never
// exchanges the code would leave a live key nobody holds, so it is revoked once
// the code can no longer be redeemed. Lost on restart: best effort.
const ABANDON_AFTER_MS = CODE_TTL_MS + 60_000;
const unredeemed = new Map<string, ReturnType<typeof setTimeout>>();

/** Revoke `tokenId` with `revoke` unless its code is redeemed in time. */
export function expectRedemption(tokenId: string, revoke: () => Promise<void>): void {
	const timer = setTimeout(() => {
		unredeemed.delete(tokenId);
		revoke().catch((err) =>
			getLogger().warn('OAuth: revoking an unredeemed consent key failed', {
				tokenId,
				message: err instanceof Error ? err.message : String(err)
			})
		);
	}, ABANDON_AFTER_MS);
	timer.unref?.();
	unredeemed.set(tokenId, timer);
}

function onRedeemed(tokenId: string): void {
	clearTimeout(unredeemed.get(tokenId));
	unredeemed.delete(tokenId);
}

/** Whether `oauthServer` would build one, without building it. */
function oauthConfigured(): boolean {
	const secret = hmacKeys().current;
	return Boolean(secret && secret.length >= MIN_TOKEN_SECRET_LENGTH);
}

/** Undefined without a usable SELVA_HMAC_KEY: the endpoints then answer 503. */
export function oauthServer(origin: string): OAuthServer | undefined {
	if (!oauthConfigured()) return undefined;
	const { current, previous } = hmacKeys();
	const secret = current!;
	const broker = brokerDeps();
	// The broker flag too: a provider switch in tests must rebuild the server.
	const cacheKey = `${secret}\n${previous ?? ''}\n${broker ? 'broker' : ''}`;
	if (cached?.origin !== origin || cached.secret !== cacheKey) {
		cached = {
			origin,
			secret: cacheKey,
			server: createOAuthServer({
				origin,
				secret,
				...(previous ? { previousSecret: previous } : {}),
				fetchClientMetadata,
				redeemedCodes,
				onRedeemed,
				...(broker
					? {
							registeredClientScopes: ['read', 'solve', 'write'] as const,
							broker: lazyBroker
						}
					: {})
			})
		};
	}
	return cached.server;
}

/** The URL is an unknown client's, so it goes through the same guard as remote definitions. */
async function fetchClientMetadata(url: string): Promise<unknown> {
	const dispatcher = await createRemoteDefinitionDispatcher(url, getLogger());
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), METADATA_TIMEOUT_MS);
	try {
		const init = {
			headers: { Accept: 'application/json' },
			redirect: 'error' as const,
			signal: controller.signal,
			dispatcher
		};
		const res = await fetchPinned(url, init);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		// Counted while streaming: a body with no or a lying Content-Length must not buffer whole.
		const bytes = await readBodyWithCap(res, METADATA_MAX_BYTES, controller);
		return JSON.parse(new TextDecoder().decode(bytes));
	} finally {
		clearTimeout(timer);
		await dispatcher.destroy();
	}
}

// Registration and token exchange take no credential, so the IP is the only key.
const limiter = createComputeRateLimiter({ windowMs: 60_000, maxPerWindow: 30 });

/** A 429 response when the caller's IP is over the limit, else undefined. */
export function oauthRateLimited(
	event: RequestEvent,
	endpoint: 'register' | 'token'
): Response | undefined {
	const verdict = limiter.check(`oauth:${endpoint}:${event.getClientAddress()}`);
	if (verdict.allowed) return undefined;
	return json(
		{ error: 'slow_down', error_description: 'Too many requests. Try again shortly.' },
		{ status: 429, headers: { 'Retry-After': String(verdict.retryAfter ?? 60) } }
	);
}

export function oauthUnavailable(): Response {
	return json(
		{ error: 'temporarily_unavailable', error_description: 'OAuth is not configured here.' },
		{ status: 503 }
	);
}

/** Discovery documents are read by browser-based clients too. */
export const DISCOVERY_HEADERS = {
	'Access-Control-Allow-Origin': '*',
	'Cache-Control': 'public, max-age=3600'
};
