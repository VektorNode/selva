import { decodeProtectedHeader, errors as joseErrors } from 'jose';
import type {
	BearerClientKind,
	BearerFailure,
	BearerResult,
	BrokeredTokens,
	BrokerFailure,
	IBearerAuth,
	ILogger,
	VerifiedBearer
} from '@selvajs/platform';
import { LOGIN, type EntraKeys } from './keys.js';
import { CLOCK_SKEW_SECONDS } from './oidc.js';
import type { EntraLinkStore } from './stores.js';
import type { TokenStash } from './tokens.js';

const MAX_TOKEN_BYTES = 8 * 1024;
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** `Retry-After` above this is not worth holding a request for. */
const MAX_RETRY_WAIT_MS = 10_000;
const GRAPH_USER_READ = 'https://graph.microsoft.com/User.Read';

const SCOPE_OF: Record<BearerClientKind, string> = {
	mcp: 'Selva.Mcp',
	grasshopper: 'Selva.Grasshopper'
};

export interface EntraBearerDeps {
	tenantId: string;
	clientId: string;
	clientSecret: string;
	/** Resource prefix of the scopes. The client id unless `ENTRA_API_IDENTIFIER` says otherwise. */
	apiIdentifier: string;
	/** `<origin>/auth/oauth/callback` for each origin; the broker redirects to no other. */
	redirectUris: ReadonlySet<string>;
	links: EntraLinkStore;
	keys: EntraKeys;
	/** Where a renewal leaves its Graph token for one `memberOf`. */
	tokens: TokenStash;
	fetch: typeof fetch;
	log?: ILogger;
	sleep?: (ms: number) => Promise<void>;
}

type TokenAnswer =
	{ ok: true; json: Record<string, unknown> } | { ok: false; reason: 'refused' | 'unavailable' };

/**
 * Microsoft access tokens for Selva's own API (`Selva.Mcp`, `Selva.Grasshopper`), which the
 * broker hands to MCP clients and the Grasshopper plugin. Selva verifies each one itself.
 */
export class EntraBearerAuth implements IBearerAuth {
	readonly id = 'entra';
	private readonly sleep: (ms: number) => Promise<void>;

	constructor(private readonly deps: EntraBearerDeps) {
		this.sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
	}

	claims(token: string): boolean {
		return token.length <= MAX_TOKEN_BYTES && !token.startsWith('selva_') && JWT_SHAPE.test(token);
	}

	async verify(token: string): Promise<BearerResult<VerifiedBearer, BearerFailure>> {
		const invalid = (why: string) => {
			this.deps.log?.info('Entra access token refused', { component: 'entra', reason: why });
			return { ok: false as const, reason: 'invalid' as const };
		};
		if (!this.claims(token)) return invalid('shape');

		let header: ReturnType<typeof decodeProtectedHeader>;
		try {
			header = decodeProtectedHeader(token);
		} catch {
			return invalid('header');
		}
		// Microsoft signs Graph tokens with a `nonce` header that no third party can verify.
		if (header.alg !== 'RS256' || !header.kid || 'nonce' in header) return invalid('header');

		let payload: Record<string, unknown>;
		try {
			({ payload } = await this.deps.keys.verify(token, {
				algorithms: ['RS256'],
				clockTolerance: CLOCK_SKEW_SECONDS
			}));
		} catch (err) {
			if (
				err instanceof joseErrors.JWTExpired ||
				(err instanceof joseErrors.JWTClaimValidationFailed && err.claim === 'nbf')
			) {
				return { ok: false, reason: 'expired' };
			}
			return invalid(err instanceof Error ? err.name : 'signature');
		}

		const { tenantId, clientId } = this.deps;
		if (payload.ver !== '2.0') return invalid('ver');
		if (payload.iss !== `${LOGIN}/${tenantId}/v2.0` || payload.tid !== tenantId) {
			return invalid('issuer');
		}
		if (payload.aud !== clientId || payload.azp !== clientId) return invalid('audience');
		// Only the confidential client, with its secret, gets a token whose `azpacr` isn't 0.
		if (payload.azpacr === undefined || String(payload.azpacr) === '0') {
			return invalid('public_client');
		}

		const scp = typeof payload.scp === 'string' ? payload.scp.split(' ') : [];
		const kinds = (Object.keys(SCOPE_OF) as BearerClientKind[]).filter((k) =>
			scp.includes(SCOPE_OF[k])
		);
		if (kinds.length === 0) return invalid('scope');

		const { oid, uti, exp } = payload;
		if (typeof oid !== 'string' || !oid || typeof uti !== 'string' || !uti) {
			return invalid('identity');
		}
		if (typeof exp !== 'number') return invalid('exp');

		const link = await this.deps.links.byOid(oid);
		if (!link) return { ok: false, reason: 'unlinked' };

		return {
			ok: true,
			value: {
				userId: link.userId,
				kinds,
				tokenId: `${this.id}:${uti}`,
				expiresAt: new Date(exp * 1000).toISOString(),
				roles: Array.isArray(payload.roles)
					? payload.roles.filter((r): r is string => typeof r === 'string')
					: []
			}
		};
	}

	authorizationUrl(request: {
		kind: BearerClientKind;
		state: string;
		codeChallenge: string;
		redirectUri: string;
	}): string {
		this.assertRedirect(request.redirectUri);
		const url = new URL(`${LOGIN}/${this.deps.tenantId}/oauth2/v2.0/authorize`);
		const params: Record<string, string> = {
			client_id: this.deps.clientId,
			response_type: 'code',
			response_mode: 'query',
			redirect_uri: request.redirectUri,
			// An authorize request may span resources, so the refresh token covers Graph as well.
			scope: `${this.scopeFor(request.kind)} ${GRAPH_USER_READ}`,
			state: request.state,
			code_challenge: request.codeChallenge,
			code_challenge_method: 'S256'
		};
		for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
		return url.toString();
	}

	async redeemCode(
		code: string,
		exchange: { kind: BearerClientKind; codeVerifier: string; redirectUri: string }
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>> {
		this.assertRedirect(exchange.redirectUri);
		const answer = await this.post({
			grant_type: 'authorization_code',
			code,
			code_verifier: exchange.codeVerifier,
			redirect_uri: exchange.redirectUri,
			scope: this.scopeFor(exchange.kind)
		});
		return this.tokensFrom(answer, exchange.kind);
	}

	async refresh(
		refreshToken: string,
		kind: BearerClientKind,
		opts: { forDirectory?: boolean } = {}
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>> {
		const answer = await this.post({
			grant_type: 'refresh_token',
			refresh_token: refreshToken,
			scope: this.scopeFor(kind)
		});
		const result = await this.tokensFrom(answer, kind);
		if (result.ok && opts.forDirectory) await this.leaveGraphToken(result.value);
		return result;
	}

	/**
	 * A Graph token for one `memberOf`, from the refresh token just received. The answer's own
	 * refresh token is dropped: the request names no `offline_access`, so Microsoft may send none.
	 */
	private async leaveGraphToken(tokens: BrokeredTokens): Promise<void> {
		const answer = await this.post({
			grant_type: 'refresh_token',
			refresh_token: tokens.refreshToken,
			scope: GRAPH_USER_READ
		});
		if (answer.ok && typeof answer.json.access_token === 'string') {
			this.deps.tokens.putSignIn(tokens.bearer.userId, answer.json.access_token);
			return;
		}
		this.deps.log?.warn('Entra Graph token for the group read failed', { component: 'entra' });
	}

	private async tokensFrom(
		answer: TokenAnswer,
		kind: BearerClientKind
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>> {
		if (!answer.ok) return answer;
		const { access_token: accessToken, refresh_token: refreshToken, expires_in } = answer.json;
		if (typeof refreshToken !== 'string' || !refreshToken) {
			this.deps.log?.warn('Entra answered without a refresh token', {
				component: 'entra',
				reason: 'no_refresh_token'
			});
			return { ok: false, reason: 'refused' };
		}
		if (typeof accessToken !== 'string') return { ok: false, reason: 'invalid' };
		const verified = await this.verify(accessToken);
		if (!verified.ok) return verified;
		if (!verified.value.kinds.includes(kind)) {
			this.deps.log?.warn('Entra token lacks the requested scope', { component: 'entra', kind });
			return { ok: false, reason: 'invalid' };
		}
		return {
			ok: true,
			value: {
				accessToken,
				expiresIn: typeof expires_in === 'number' ? expires_in : 3600,
				refreshToken,
				bearer: verified.value
			}
		};
	}

	/** Logs Entra's `error` and `error_codes`; never its description, which can name the user. */
	private async post(params: Record<string, string>): Promise<TokenAnswer> {
		const url = `${LOGIN}/${this.deps.tenantId}/oauth2/v2.0/token`;
		for (let attempt = 0; ; attempt++) {
			let res: Response;
			try {
				res = await this.deps.fetch(url, {
					method: 'POST',
					headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
					body: new URLSearchParams({
						client_id: this.deps.clientId,
						client_secret: this.deps.clientSecret,
						...params
					})
				});
			} catch {
				this.deps.log?.warn('Entra token endpoint unreachable', { component: 'entra' });
				return { ok: false, reason: 'unavailable' };
			}
			const retryable = res.status === 429 || res.status === 503;
			const wait = retryAfterMs(res.headers.get('Retry-After'));
			if (retryable && attempt === 0 && wait <= MAX_RETRY_WAIT_MS) {
				await this.sleep(wait);
				continue;
			}
			const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
			if (res.status >= 500 || res.status === 429) {
				this.deps.log?.warn('Entra token endpoint failed', {
					component: 'entra',
					status: res.status
				});
				return { ok: false, reason: 'unavailable' };
			}
			if (!res.ok || typeof json.error === 'string') {
				this.deps.log?.warn('Entra refused a token request', {
					component: 'entra',
					grant: params.grant_type,
					error: typeof json.error === 'string' ? json.error : undefined,
					error_codes: Array.isArray(json.error_codes) ? json.error_codes : undefined
				});
				return { ok: false, reason: 'refused' };
			}
			return { ok: true, json };
		}
	}

	private scopeFor(kind: BearerClientKind): string {
		return `offline_access ${this.deps.apiIdentifier}/${SCOPE_OF[kind]}`;
	}

	private assertRedirect(redirectUri: string): void {
		if (!this.deps.redirectUris.has(redirectUri)) {
			throw new Error('This address is not one of the instance’s sign-in addresses.');
		}
	}
}

function retryAfterMs(header: string | null): number {
	const seconds = Number(header);
	return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 1000;
}
