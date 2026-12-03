import type { ILogger } from '@selvajs/platform';
import { LOGIN, type EntraKeys } from './keys.js';

/** Entra and Selva clocks may disagree this much on `exp` and `nbf`. */
export const CLOCK_SKEW_SECONDS = 5 * 60;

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
	constructor(
		private readonly cfg: { tenantId: string; clientId: string; clientSecret: string },
		private readonly fetchImpl: typeof fetch,
		private readonly log: ILogger | undefined,
		private readonly keys: EntraKeys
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

	private verifyWithKeys(idToken: string) {
		return this.keys.verify(idToken, {
			issuer: `${LOGIN}/${this.cfg.tenantId}/v2.0`,
			audience: this.cfg.clientId,
			clockTolerance: CLOCK_SKEW_SECONDS
		});
	}
}
