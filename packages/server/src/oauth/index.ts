/**
 * OAuth 2.1 for MCP clients and the Grasshopper plugin, with this instance as
 * its own authorization server.
 *
 * The access token is an ordinary API token. The host mints it while the user is
 * signed in, at consent, through the same path as Team → API tokens; this
 * module seals the raw key into the authorization code and hands it over at the
 * token endpoint. So `/mcp` and `/api/v1` keep one credential type.
 *
 * Under an auth provider that issues its own tokens (`auth.bearer`), a broker
 * replaces the mint: the code carries the IdP's refresh token, the client gets
 * the IdP's access token, and a sealed envelope around the refresh token
 * renews it at this token endpoint.
 *
 * Nothing here is stored. A registered client's id is its own signed metadata,
 * and a code is its own encrypted grant, bound to the issuing origin. The only
 * state is the set of redeemed codes, in the host's memory, so on several
 * replicas a code could be redeemed once per replica within its minute, and only
 * by whoever holds the PKCE verifier.
 */

import {
	createCipheriv,
	createDecipheriv,
	createHash,
	createHmac,
	hkdfSync,
	randomBytes,
	timingSafeEqual
} from 'node:crypto';
import type { BearerClientKind } from '@selvajs/platform';

/** The scopes a grant can carry. Each maps to one org-wide API scope. */
export const OAUTH_SCOPES = ['read', 'solve', 'write', 'upload', 'create_projects'] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];

/**
 * All a host may hand registered (DCR or CIMD) clients. Their name and redirects
 * are whatever the registrant chose, so `upload`, which puts code on the org's
 * Compute server, and `create_projects` aren't here. `write` is, but `write:all`
 * covers both at `/api/v1` and can delete projects and definitions, so it is
 * off by default. An allowlist: a new scope reaches registered clients only
 * once it is added here.
 */
export const REGISTERABLE_SCOPES = [
	'read',
	'solve',
	'write'
] as const satisfies readonly OAuthScope[];
export type RegisteredClientScope = (typeof REGISTERABLE_SCOPES)[number];

/** The default `registeredClientScopes`. */
export const REGISTERED_CLIENT_SCOPES = [
	'read',
	'solve'
] as const satisfies readonly RegisteredClientScope[];

/** The Grasshopper plugin's client id. Built in, so it needs no registration and works air-gapped. */
export const GRASSHOPPER_CLIENT_ID = 'selva-grasshopper';

// Loopback on any port (RFC 8252 §7.3), but only this host and path: the code
// can only ever reach a program on the user's own machine.
const GRASSHOPPER_CLIENT: OAuthClient = {
	clientId: GRASSHOPPER_CLIENT_ID,
	name: 'Selva for Grasshopper',
	redirectUris: ['http://127.0.0.1/callback'],
	builtIn: true,
	scopes: ['read', 'upload', 'create_projects']
};

export const MCP_PATH = '/mcp';

export type ClientKind = BearerClientKind;

/** The built-in plugin client is Grasshopper; every DCR and CIMD client is MCP. */
export function clientKind(clientId: string): ClientKind {
	return clientId === GRASSHOPPER_CLIENT_ID ? 'grasshopper' : 'mcp';
}

/**
 * What a brokered token may do, per kind. The one table: the request resolver and the token
 * answer both read it.
 */
export const CLIENT_KIND_SCOPES: Record<ClientKind, readonly OAuthScope[]> = {
	mcp: ['read', 'solve', 'write'],
	grasshopper: GRASSHOPPER_CLIENT.scopes
};

export const CODE_TTL_MS = 60_000;
const CLIENT_NAME_MAX = 100;
const REDIRECT_URIS_MAX = 10;
const CIMD_TTL_MS = 60 * 60_000;
// A failing metadata URL is not refetched for this long: each fetch is outbound
// work an anonymous caller could otherwise trigger at will.
const CIMD_FAILURE_TTL_MS = 60_000;
const CIMD_CACHE_MAX = 500;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export class OAuthError extends Error {
	constructor(
		/** RFC 6749 / 7591 error code. */
		readonly error: string,
		description: string,
		readonly status = 400
	) {
		super(description);
		this.name = 'OAuthError';
	}

	toBody(): { error: string; error_description: string } {
		return { error: this.error, error_description: this.message };
	}
}

export interface OAuthClient {
	clientId: string;
	/** Shown on the consent page. Unverified for a registered client: whatever it claimed. */
	name: string;
	redirectUris: string[];
	/** Shipped with this server, so its name can be trusted. */
	builtIn: boolean;
	/** All this client can be granted, whatever it asks for. */
	scopes: readonly OAuthScope[];
}

/** A validated `/oauth/authorize` request, ready for the consent page. */
export interface AuthorizeRequest {
	client: OAuthClient;
	redirectUri: string;
	state?: string;
	codeChallenge: string;
	scopes: OAuthScope[];
	resource: string;
}

/** What the host minted at consent. `secret` is the raw API key. */
export interface KeyGrant {
	/** Absent on codes sealed before brokered grants existed. */
	kind?: 'key';
	tokenId: string;
	secret: string;
	scopes: OAuthScope[];
	expiresAt: string;
}

/** The IdP signed the user in for the client. */
export interface BrokeredGrant {
	kind: 'broker';
	userId: string;
	/** The IdP's refresh token. Only ever inside a sealed code or envelope. */
	refreshToken: string;
}

export type Grant = KeyGrant | BrokeredGrant;

export type BrokerRedeemResult =
	| { ok: true; accessToken: string; expiresIn: number; refreshToken: string }
	| { ok: false; error: 'invalid_grant' | 'temporarily_unavailable'; description: string };

export interface OAuthBroker {
	/** Trades the IdP refresh token for a fresh pair, after every access check. */
	redeem(input: {
		clientId: string;
		kind: ClientKind;
		userId: string;
		refreshToken: string;
	}): Promise<BrokerRedeemResult>;
}

/** The refresh token a brokered client holds. Opaque to it; no `selva_` prefix. */
interface RefreshEnvelope {
	v: 1;
	/** The client it was issued to. */
	c: string;
	/** The user who consented. */
	u: string;
	/** The IdP's refresh token. */
	rt: string;
	/** When the user consented, carried over unchanged by every rotation. */
	i: number;
}

export interface OAuthServerOptions {
	/** This instance's origin, e.g. `https://selva.example.com`. */
	origin: string;
	/** `SELVA_HMAC_KEY`. Signs client ids and seals codes. */
	secret: string;
	/** The key before the last rotation: client ids and codes it made still verify. */
	previousSecret?: string;
	/**
	 * All a DCR or CIMD client can be granted, from {@link REGISTERABLE_SCOPES}
	 * and including `read`. Default {@link REGISTERED_CLIENT_SCOPES}. Serve the
	 * server's discovery documents and pass its `registeredScopes` as the MCP
	 * 401 challenge's scopes, so clients ask for this same list.
	 */
	registeredClientScopes?: readonly RegisteredClientScope[];
	/**
	 * Fetches a Client ID Metadata Document. The URL comes from an unknown client,
	 * so the host must guard it against SSRF. Without it, URL client ids are refused.
	 */
	fetchClientMetadata?: (url: string) => Promise<unknown>;
	/**
	 * Redeemed code hashes and their expiry. Pass one map for the process so a
	 * rebuilt server (a new origin, a rotated secret) still refuses a replay.
	 */
	redeemedCodes?: Map<string, number>;
	/** Called once a key grant's code is exchanged, with the token it carries. */
	onRedeemed?: (tokenId: string) => void;
	/** Present on a host whose auth provider brokers sign-in (`auth.bearer`). */
	broker?: OAuthBroker;
	now?: () => number;
}

interface HttpResult {
	status: number;
	body: Record<string, unknown>;
}

// ============================================================================
// Discovery documents
// ============================================================================

export function mcpResourceUrl(origin: string): string {
	return origin + MCP_PATH;
}

export function resourceMetadataUrl(origin: string): string {
	return `${origin}/.well-known/oauth-protected-resource${MCP_PATH}`;
}

/**
 * RFC 9728. Claude uses only the first authorization server. `scopes` is what a
 * registered client may be granted; prefer the server's own method, which
 * passes its `registeredClientScopes`.
 */
export function protectedResourceMetadata(
	origin: string,
	scopes: readonly RegisteredClientScope[] = REGISTERED_CLIENT_SCOPES
) {
	return {
		resource: mcpResourceUrl(origin),
		authorization_servers: [origin],
		scopes_supported: [...scopes],
		bearer_methods_supported: ['header']
	};
}

/**
 * RFC 8414. Claude picks Client ID Metadata Documents only when both
 * `client_id_metadata_document_supported` and the `none` auth method appear.
 * Advertises only scopes some client can be granted: a client that asks for one
 * it can never get re-authorizes in a loop. Prefer the server's own method.
 */
export function authorizationServerMetadata(
	origin: string,
	registeredScopes: readonly RegisteredClientScope[] = REGISTERED_CLIENT_SCOPES,
	opts: { broker?: boolean } = {}
) {
	return {
		issuer: origin,
		authorization_endpoint: `${origin}/oauth/authorize`,
		token_endpoint: `${origin}/oauth/token`,
		registration_endpoint: `${origin}/oauth/register`,
		response_types_supported: ['code'],
		grant_types_supported: opts.broker
			? ['authorization_code', 'refresh_token']
			: ['authorization_code'],
		code_challenge_methods_supported: ['S256'],
		token_endpoint_auth_methods_supported: ['none'],
		scopes_supported: OAUTH_SCOPES.filter(
			(s) =>
				GRASSHOPPER_CLIENT.scopes.includes(s) ||
				(registeredScopes as readonly OAuthScope[]).includes(s)
		),
		client_id_metadata_document_supported: true,
		authorization_response_iss_parameter_supported: true,
		// RFC 8414 extension. Absent means keys work, which every older Selva says by silence.
		...(opts.broker ? { selva_api_keys_supported: false } : {})
	};
}

/**
 * The host's list, checked: a JS host or a cast gets past the type, and a list
 * without `read` would leave every consent page empty with a message blaming
 * the user's account.
 */
function checkRegisteredScopes(scopes: readonly string[]): RegisteredClientScope[] {
	for (const s of scopes) {
		if (!(REGISTERABLE_SCOPES as readonly string[]).includes(s)) {
			throw new TypeError(
				`registeredClientScopes: "${s}" can't be granted to a registered client.`
			);
		}
	}
	if (!scopes.includes('read')) throw new TypeError('registeredClientScopes must include "read".');
	return REGISTERABLE_SCOPES.filter((s) => scopes.includes(s));
}

// ============================================================================
// Server
// ============================================================================

export function createOAuthServer(options: OAuthServerOptions) {
	const { origin } = options;
	const now = options.now ?? Date.now;
	const signKey = derive(options.secret, 'selva-oauth-client');
	const codeKey = derive(options.secret, `selva-oauth-code:${origin}`);
	const previous = options.previousSecret;
	const previousSignKey = previous ? derive(previous, 'selva-oauth-client') : undefined;
	const previousCodeKey = previous ? derive(previous, `selva-oauth-code:${origin}`) : undefined;
	const refreshKey = derive(options.secret, `selva-oauth-refresh:${origin}`);
	const previousRefreshKey = previous
		? derive(previous, `selva-oauth-refresh:${origin}`)
		: undefined;
	const { broker } = options;
	const redeemed = options.redeemedCodes ?? new Map<string, number>();
	const registeredScopes = checkRegisteredScopes(
		options.registeredClientScopes ?? REGISTERED_CLIENT_SCOPES
	);
	const metadataCache = new Map<
		string,
		{ at: number; client: OAuthClient } | { at: number; failure: OAuthError }
	>();

	// ==========================================================================
	// Clients
	// ==========================================================================

	/** RFC 7591. The client id carries the metadata, signed, so nothing is stored. */
	function register(input: unknown): HttpResult {
		try {
			const meta = (input ?? {}) as { client_name?: unknown; redirect_uris?: unknown };
			const redirectUris = checkRedirectUris(meta.redirect_uris);
			const name = typeof meta.client_name === 'string' ? meta.client_name.trim() : '';
			const payload = b64(
				JSON.stringify({ n: name.slice(0, CLIENT_NAME_MAX), r: redirectUris, t: now() })
			);
			const clientId = `dcr_${payload}.${sign(signKey, payload)}`;
			return {
				status: 201,
				body: {
					client_id: clientId,
					client_id_issued_at: Math.floor(now() / 1000),
					client_name: name || undefined,
					redirect_uris: redirectUris,
					grant_types: ['authorization_code'],
					response_types: ['code'],
					token_endpoint_auth_method: 'none'
				}
			};
		} catch (err) {
			if (err instanceof OAuthError) return { status: err.status, body: err.toBody() };
			throw err;
		}
	}

	async function resolveClient(clientId: string): Promise<OAuthClient> {
		if (clientId === GRASSHOPPER_CLIENT_ID) return GRASSHOPPER_CLIENT;
		if (clientId.startsWith('dcr_')) return registeredClient(clientId);
		if (clientId.startsWith('https://')) return metadataClient(clientId);
		throw new OAuthError('invalid_client', 'Unknown client.');
	}

	function registeredClient(clientId: string): OAuthClient {
		const [payload, signature] = clientId.slice('dcr_'.length).split('.');
		const signedBy = (key: Buffer | undefined) =>
			key !== undefined && safeEqual(signature, sign(key, payload));
		if (!payload || !signature || !(signedBy(signKey) || signedBy(previousSignKey))) {
			throw new OAuthError('invalid_client', 'Unknown client.');
		}
		const meta = JSON.parse(unb64(payload)) as { n: string; r: string[] };
		return {
			clientId,
			name: meta.n || 'An MCP client',
			redirectUris: meta.r,
			builtIn: false,
			scopes: registeredScopes
		};
	}

	async function metadataClient(url: string): Promise<OAuthClient> {
		const cached = metadataCache.get(url);
		if (cached) {
			if ('client' in cached && now() - cached.at < CIMD_TTL_MS) return cached.client;
			if ('failure' in cached && now() - cached.at < CIMD_FAILURE_TTL_MS) throw cached.failure;
		}
		if (!options.fetchClientMetadata) {
			throw new OAuthError('invalid_client', 'This server does not accept URL client ids.');
		}
		try {
			const client = await readMetadata(url, options.fetchClientMetadata, registeredScopes);
			remember(url, { at: now(), client });
			return client;
		} catch (err) {
			if (!(err instanceof OAuthError)) throw err;
			remember(url, { at: now(), failure: err });
			throw err;
		}
	}

	function remember(url: string, entry: Parameters<typeof metadataCache.set>[1]) {
		if (metadataCache.size >= CIMD_CACHE_MAX) {
			metadataCache.delete(metadataCache.keys().next().value!);
		}
		metadataCache.set(url, entry);
	}

	// ==========================================================================
	// Authorization
	// ==========================================================================

	/**
	 * Validates the query `/oauth/authorize` arrives with. An `OAuthError` from a
	 * bad client or redirect URI must be shown, not redirected: the redirect target
	 * is exactly what can't be trusted.
	 */
	async function parseAuthorizeRequest(query: URLSearchParams): Promise<AuthorizeRequest> {
		const client = await resolveClient(query.get('client_id') ?? '');
		const redirectUri = query.get('redirect_uri') ?? '';
		if (!client.redirectUris.some((r) => redirectMatches(r, redirectUri))) {
			throw new OAuthError(
				'invalid_request',
				'The redirect URI is not registered for this client.'
			);
		}
		if (query.get('response_type') !== 'code') {
			throw new OAuthError('unsupported_response_type', 'Only response_type=code is supported.');
		}
		const codeChallenge = query.get('code_challenge') ?? '';
		if (!codeChallenge || query.get('code_challenge_method') !== 'S256') {
			throw new OAuthError('invalid_request', 'PKCE with code_challenge_method=S256 is required.');
		}
		const resource = query.get('resource') ?? mcpResourceUrl(origin);
		if (!isThisResource(resource)) {
			throw new OAuthError('invalid_target', 'The resource is not this server.');
		}
		return {
			client,
			redirectUri,
			state: query.get('state') ?? undefined,
			codeChallenge,
			scopes: parseScopes(query.get('scope'), client.scopes),
			resource
		};
	}

	/** Where to send the browser after consent: the client's redirect URI with a code. */
	function approve(request: AuthorizeRequest, grant: Grant): string {
		const code = seal(codeKey, {
			c: request.client.clientId,
			r: request.redirectUri,
			p: request.codeChallenge,
			x: now() + CODE_TTL_MS,
			g: grant
		});
		return withParams(request.redirectUri, { code, state: request.state, iss: origin });
	}

	/** `description` is a fixed sentence from Selva, never text from the IdP. */
	function deny(request: AuthorizeRequest, description?: string): string {
		return withParams(request.redirectUri, {
			error: 'access_denied',
			error_description: description,
			state: request.state,
			iss: origin
		});
	}

	// ==========================================================================
	// Token endpoint
	// ==========================================================================

	async function exchange(form: URLSearchParams): Promise<HttpResult> {
		try {
			const grantType = form.get('grant_type');
			if (grantType === 'refresh_token' && broker) return await refresh(form, broker);
			if (grantType !== 'authorization_code') {
				throw new OAuthError(
					'unsupported_grant_type',
					broker
						? 'Only authorization_code and refresh_token are supported.'
						: 'Only authorization_code is supported.'
				);
			}
			const code = form.get('code') ?? '';
			const sealed = (open(codeKey, code) ??
				(previousCodeKey ? open(previousCodeKey, code) : null)) as {
				c: string;
				r: string;
				p: string;
				x: number;
				g: Grant;
			} | null;
			if (!sealed || sealed.x < now()) {
				throw new OAuthError('invalid_grant', 'The code is invalid or expired.');
			}
			if (sealed.c !== form.get('client_id') || sealed.r !== form.get('redirect_uri')) {
				throw new OAuthError('invalid_grant', 'The code was issued to another client.');
			}
			const verifier = form.get('code_verifier') ?? '';
			if (!safeEqual(createHash('sha256').update(verifier).digest('base64url'), sealed.p)) {
				throw new OAuthError('invalid_grant', 'The code_verifier does not match.');
			}
			const resource = form.get('resource');
			if (resource !== null && !isThisResource(resource)) {
				throw new OAuthError('invalid_target', 'The resource is not this server.');
			}
			// Marked before a brokered redeem, so two requests can't race one code to the IdP.
			// A redeem that then fails costs the code: the client signs in again.
			if (!markRedeemed(code, sealed.x)) {
				throw new OAuthError('invalid_grant', 'The code was already used.');
			}
			const { g } = sealed;
			if (g.kind === 'broker') {
				if (!broker) throw new OAuthError('invalid_grant', 'The code is invalid or expired.');
				return await brokered(broker, sealed.c, g.userId, g.refreshToken, now());
			}
			options.onRedeemed?.(g.tokenId);
			return {
				status: 200,
				body: {
					access_token: g.secret,
					token_type: 'Bearer',
					expires_in: Math.max(0, Math.floor((Date.parse(g.expiresAt) - now()) / 1000)),
					scope: g.scopes.join(' ')
				}
			};
		} catch (err) {
			if (err instanceof OAuthError) return { status: err.status, body: err.toBody() };
			throw err;
		}
	}

	/** A `scope` parameter is ignored: a brokered token can't be narrowed. */
	async function refresh(form: URLSearchParams, broker: OAuthBroker): Promise<HttpResult> {
		const raw = form.get('refresh_token') ?? '';
		const envelope = (open(refreshKey, raw) ??
			(previousRefreshKey ? open(previousRefreshKey, raw) : null)) as RefreshEnvelope | null;
		const clientId = form.get('client_id') ?? '';
		if (!envelope || envelope.v !== 1 || envelope.c !== clientId) {
			throw new OAuthError('invalid_grant', 'The refresh token is invalid.');
		}
		try {
			// A DCR id whose signing key rotated out, or a metadata document gone bad.
			await resolveClient(clientId);
		} catch (err) {
			if (err instanceof OAuthError) {
				throw new OAuthError('invalid_grant', 'The client is no longer known.');
			}
			throw err;
		}
		return brokered(broker, clientId, envelope.u, envelope.rt, envelope.i);
	}

	async function brokered(
		broker: OAuthBroker,
		clientId: string,
		userId: string,
		refreshToken: string,
		consentedAt: number
	): Promise<HttpResult> {
		const kind = clientKind(clientId);
		const result = await broker.redeem({ clientId, kind, userId, refreshToken });
		if (!result.ok) {
			return {
				status: result.error === 'temporarily_unavailable' ? 503 : 400,
				body: { error: result.error, error_description: result.description }
			};
		}
		const envelope: RefreshEnvelope = {
			v: 1,
			c: clientId,
			u: userId,
			rt: result.refreshToken,
			i: consentedAt
		};
		return {
			status: 200,
			body: {
				access_token: result.accessToken,
				token_type: 'Bearer',
				expires_in: result.expiresIn,
				scope: CLIENT_KIND_SCOPES[kind].join(' '),
				refresh_token: seal(refreshKey, envelope)
			}
		};
	}

	function markRedeemed(code: string, expiresAt: number): boolean {
		const t = now();
		for (const [k, x] of redeemed) if (x < t) redeemed.delete(k);
		const id = createHash('sha256').update(code).digest('base64url');
		if (redeemed.has(id)) return false;
		redeemed.set(id, expiresAt);
		return true;
	}

	function isThisResource(resource: string): boolean {
		const r = resource.replace(/\/$/, '');
		return r === origin || r === mcpResourceUrl(origin);
	}

	return {
		register,
		resolveClient,
		parseAuthorizeRequest,
		approve,
		deny,
		exchange,
		/** All a registered client can be granted: the MCP 401 challenge's scopes. */
		registeredScopes: registeredScopes as readonly RegisteredClientScope[],
		/** True when the auth provider brokers sign-in and Selva keys are off. */
		brokered: broker !== undefined,
		protectedResourceMetadata: () => protectedResourceMetadata(origin, registeredScopes),
		authorizationServerMetadata: () =>
			authorizationServerMetadata(origin, registeredScopes, { broker: broker !== undefined })
	};
}

export type OAuthServer = ReturnType<typeof createOAuthServer>;

/** OAuth scopes to the API scopes a minted token gets. */
export function apiScopesFor(scopes: readonly OAuthScope[]): string[] {
	return scopes.map((s) => `${s}:all`);
}

// ============================================================================
// Helpers
// ============================================================================

async function readMetadata(
	url: string,
	fetchClientMetadata: (url: string) => Promise<unknown>,
	scopes: readonly OAuthScope[]
): Promise<OAuthClient> {
	let doc: { client_id?: unknown; client_name?: unknown; redirect_uris?: unknown };
	try {
		doc = (await fetchClientMetadata(url)) as typeof doc;
	} catch {
		throw new OAuthError('invalid_client', 'The client metadata document could not be read.');
	}
	if (doc?.client_id !== url) {
		throw new OAuthError('invalid_client', 'The metadata document names a different client_id.');
	}
	return {
		clientId: url,
		name:
			typeof doc.client_name === 'string' && doc.client_name.trim()
				? doc.client_name.trim().slice(0, CLIENT_NAME_MAX)
				: new URL(url).host,
		redirectUris: checkRedirectUris(doc.redirect_uris),
		builtIn: false,
		scopes
	};
}

/**
 * What the request asks for, within what its client may have. A scope outside
 * that is dropped, not refused, so a client that asks for every advertised
 * scope still signs in with what it may have. No `scope` at all means all of
 * them. Asking only for scopes it may not have gets `read`, never more than it
 * asked for. `read` rides along with `solve` and `write`, which the consent
 * page offers as "read and run solves" and "read and change".
 */
function parseScopes(raw: string | null, allowed: readonly OAuthScope[]): OAuthScope[] {
	const requested = (raw ?? '').split(' ').filter(Boolean);
	if (!requested.length) return [...allowed];
	const asked = requested.filter((s): s is OAuthScope =>
		(allowed as readonly string[]).includes(s)
	);
	if (!asked.length) return allowed.includes('read') ? ['read'] : [];
	const impliesRead = asked.includes('solve') || asked.includes('write');
	return allowed.filter((s) => asked.includes(s) || (s === 'read' && impliesRead));
}

/** One access level a consent page offers, and the scopes approving it grants. */
export interface ConsentChoice {
	access: 'read' | 'solve' | 'write' | 'write_and_solve' | 'upload';
	scopes: OAuthScope[];
}

/**
 * The access levels a consent page offers for a request: `read` first, all it
 * asked for last. The user may narrow what the client asked for, never widen
 * it. `write` is offered with and without `solve`, so change access needn't
 * spend compute budget, and a host policy that allows one can still grant it.
 * An upload request is offered as asked: narrowing it to read would leave the
 * client unable to do the one thing it signed in for.
 */
export function consentChoices(scopes: readonly OAuthScope[]): ConsentChoice[] {
	if (!scopes.length) return [];
	if (scopes.includes('upload')) return [{ access: 'upload', scopes: [...scopes] }];
	const solve = scopes.includes('solve');
	const write = scopes.includes('write');
	const choices: ConsentChoice[] = [{ access: 'read', scopes: ['read'] }];
	if (solve) choices.push({ access: 'solve', scopes: ['read', 'solve'] });
	if (write) choices.push({ access: 'write', scopes: ['read', 'write'] });
	if (solve && write) {
		choices.push({ access: 'write_and_solve', scopes: ['read', 'solve', 'write'] });
	}
	return choices;
}

function checkRedirectUris(value: unknown): string[] {
	if (!Array.isArray(value) || !value.length || value.length > REDIRECT_URIS_MAX) {
		throw new OAuthError('invalid_redirect_uri', 'Give between 1 and 10 redirect_uris.');
	}
	for (const uri of value) {
		if (typeof uri !== 'string' || !isAllowedRedirect(uri)) {
			throw new OAuthError(
				'invalid_redirect_uri',
				'Redirect URIs must be https, or http on a loopback address.'
			);
		}
	}
	return value as string[];
}

function isAllowedRedirect(uri: string): boolean {
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return false;
	}
	if (url.hash) return false;
	return (
		url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))
	);
}

/** A redirect to a program on the user's own machine, which any local process can claim. */
export function isLoopbackRedirect(uri: string): boolean {
	try {
		return LOOPBACK_HOSTS.has(new URL(uri).hostname);
	} catch {
		return false;
	}
}

/** Exact, except a loopback redirect matches on any port (RFC 8252 §7.3). */
export function redirectMatches(registered: string, requested: string): boolean {
	if (registered === requested) return true;
	let a: URL, b: URL;
	try {
		a = new URL(registered);
		b = new URL(requested);
	} catch {
		return false;
	}
	return (
		a.protocol === 'http:' &&
		b.protocol === 'http:' &&
		LOOPBACK_HOSTS.has(a.hostname) &&
		a.hostname === b.hostname &&
		a.pathname === b.pathname &&
		a.search === b.search &&
		!b.hash &&
		!b.username &&
		!b.password
	);
}

function withParams(uri: string, params: Record<string, string | undefined>): string {
	const url = new URL(uri);
	for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);
	return url.toString();
}

function derive(secret: string, info: string): Buffer {
	return Buffer.from(hkdfSync('sha256', secret, '', info, 32));
}

function sign(key: Buffer, data: string): string {
	return createHmac('sha256', key).update(data).digest('base64url');
}

function seal(key: Buffer, value: unknown): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, iv);
	const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function open(key: Buffer, sealed: string): unknown {
	try {
		const raw = Buffer.from(sealed, 'base64url');
		// Without the length, a short code is checked against however many tag bytes it has.
		const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), {
			authTagLength: 16
		});
		decipher.setAuthTag(raw.subarray(12, 28));
		const body = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
		return JSON.parse(body.toString('utf8'));
	} catch {
		return null;
	}
}

function b64(text: string): string {
	return Buffer.from(text).toString('base64url');
}

function unb64(text: string): string {
	return Buffer.from(text, 'base64url').toString('utf8');
}

function safeEqual(a: string, b: string): boolean {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

export {
	admitUser,
	connectionIdFor,
	createIssuedTokenList,
	createOAuthBroker,
	groupReadDue
} from './broker.js';
export type { AdmitOutcome, BrokerDeps, IssuedToken, IssuedTokenList } from './broker.js';
