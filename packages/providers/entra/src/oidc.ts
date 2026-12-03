import { createLocalJWKSet, errors as joseErrors, jwtVerify, type JSONWebKeySet } from 'jose';
import type { ILogger } from '@selvajs/platform';

const LOGIN = 'https://login.microsoftonline.com';

/** Entra and Selva clocks may disagree this much on `exp` and `nbf`. */
const CLOCK_SKEW_SECONDS = 5 * 60;
const JWKS_MAX_AGE_MS = 60 * 60 * 1000;

/** What every sign-in asks for. `profile` carries `oid`, the identity, and the UPN. */
export const SIGN_IN_SCOPES = ['openid', 'profile', 'https://graph.microsoft.com/User.Read'];

export interface IdTokenClaims {
	tid: string;
	oid: string;
	/** 0 member, 1 guest. Missing: treated as a guest. */
	acct?: number;
	preferred_username?: string;
	email?: string;
	name?: string;
	roles?: string[];
}

export interface TokenResponse {
	idToken: string;
	accessToken?: string;
	/** Seconds. */
	expiresIn?: number;
}

/** OIDC against one tenant's authority. No Selva state: the provider decides what follows. */
export class EntraOidc {
	private jwks: { set: ReturnType<typeof createLocalJWKSet>; fetchedAt: number } | null = null;

	constructor(
		private readonly cfg: { tenantId: string; clientId: string; clientSecret: string },
		private readonly fetchImpl: typeof fetch,
		private readonly log: ILogger | undefined
	) {}

	authorizeUrl(req: {
		state: string;
		nonce: string;
		codeChallenge: string;
		redirectUri: string;
		scopes: readonly string[];
	}): string {
		const url = new URL(`${LOGIN}/${this.cfg.tenantId}/oauth2/v2.0/authorize`);
		const params: Record<string, string> = {
			client_id: this.cfg.clientId,
			response_type: 'code',
			response_mode: 'query',
			redirect_uri: req.redirectUri,
			scope: req.scopes.join(' '),
			state: req.state,
			nonce: req.nonce,
			code_challenge: req.codeChallenge,
			code_challenge_method: 'S256'
		};
		for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
		return url.toString();
	}

	/** Null for any refusal; Entra's `error` and `error_codes` are logged, its description never. */
	async redeem(req: {
		code: string;
		codeVerifier: string;
		redirectUri: string;
		scopes: readonly string[];
	}): Promise<TokenResponse | null> {
		const body = new URLSearchParams({
			client_id: this.cfg.clientId,
			client_secret: this.cfg.clientSecret,
			grant_type: 'authorization_code',
			code: req.code,
			code_verifier: req.codeVerifier,
			redirect_uri: req.redirectUri,
			scope: req.scopes.join(' ')
		});
		let res: Response;
		try {
			res = await this.fetchImpl(`${LOGIN}/${this.cfg.tenantId}/oauth2/v2.0/token`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body
			});
		} catch {
			this.log?.warn('Entra token endpoint unreachable', { component: 'entra' });
			return null;
		}
		const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
		if (!res.ok || typeof json.id_token !== 'string') {
			this.log?.warn('Entra refused the code exchange', {
				component: 'entra',
				error: typeof json.error === 'string' ? json.error : undefined,
				error_codes: Array.isArray(json.error_codes) ? json.error_codes : undefined
			});
			return null;
		}
		return {
			idToken: json.id_token,
			accessToken: typeof json.access_token === 'string' ? json.access_token : undefined,
			expiresIn: typeof json.expires_in === 'number' ? json.expires_in : undefined
		};
	}

	/**
	 * Signature against the tenant's keys, `iss`, `aud`, `exp`/`nbf` with skew, then `tid` and
	 * `nonce`. Null on any mismatch.
	 */
	async verifyIdToken(idToken: string, nonce: string): Promise<IdTokenClaims | null> {
		try {
			const { payload } = await this.verifyWithKeys(idToken);
			if (payload.tid !== this.cfg.tenantId || payload.nonce !== nonce) return null;
			if (typeof payload.oid !== 'string') return null;
			return payload as unknown as IdTokenClaims;
		} catch (err) {
			this.log?.warn('Entra ID token rejected', {
				component: 'entra',
				reason: err instanceof Error ? err.name : 'unknown'
			});
			return null;
		}
	}

	private async verifyWithKeys(idToken: string) {
		const options = {
			issuer: `${LOGIN}/${this.cfg.tenantId}/v2.0`,
			audience: this.cfg.clientId,
			clockTolerance: CLOCK_SKEW_SECONDS
		};
		try {
			return await jwtVerify(idToken, await this.keys(false), options);
		} catch (err) {
			// Entra rolls its keys: an unknown `kid` is worth one fresh read.
			if (!(err instanceof joseErrors.JWKSNoMatchingKey)) throw err;
			return jwtVerify(idToken, await this.keys(true), options);
		}
	}

	private async keys(fresh: boolean): Promise<ReturnType<typeof createLocalJWKSet>> {
		if (!fresh && this.jwks && Date.now() - this.jwks.fetchedAt < JWKS_MAX_AGE_MS) {
			return this.jwks.set;
		}
		const res = await this.fetchImpl(`${LOGIN}/${this.cfg.tenantId}/discovery/v2.0/keys`);
		if (!res.ok) throw new Error(`Entra keys answered ${res.status}`);
		const set = createLocalJWKSet((await res.json()) as JSONWebKeySet);
		this.jwks = { set, fetchedAt: Date.now() };
		return set;
	}
}
