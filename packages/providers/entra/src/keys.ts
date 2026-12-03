import {
	createLocalJWKSet,
	errors as joseErrors,
	jwtVerify,
	type JSONWebKeySet,
	type JWTVerifyOptions
} from 'jose';

export const LOGIN = 'https://login.microsoftonline.com';
const JWKS_MAX_AGE_MS = 60 * 60 * 1000;

/**
 * The tenant's signing keys, fetched once and kept for an hour. ID tokens and API access tokens
 * share one instance, so a process reads the key set once.
 */
export class EntraKeys {
	private jwks: { set: ReturnType<typeof createLocalJWKSet>; fetchedAt: number } | null = null;

	constructor(
		private readonly tenantId: string,
		private readonly fetchImpl: typeof fetch
	) {}

	async verify(token: string, options: JWTVerifyOptions) {
		try {
			return await jwtVerify(token, await this.keys(false), options);
		} catch (err) {
			// Entra rolls its keys: an unknown `kid` is worth one fresh read.
			if (!(err instanceof joseErrors.JWKSNoMatchingKey)) throw err;
			return jwtVerify(token, await this.keys(true), options);
		}
	}

	private async keys(fresh: boolean): Promise<ReturnType<typeof createLocalJWKSet>> {
		if (!fresh && this.jwks && Date.now() - this.jwks.fetchedAt < JWKS_MAX_AGE_MS) {
			return this.jwks.set;
		}
		const res = await this.fetchImpl(`${LOGIN}/${this.tenantId}/discovery/v2.0/keys`);
		if (!res.ok) throw new Error(`Entra keys answered ${res.status}`);
		const set = createLocalJWKSet((await res.json()) as JSONWebKeySet);
		this.jwks = { set, fetchedAt: Date.now() };
		return set;
	}
}
