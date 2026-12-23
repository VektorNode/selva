import {
	createLocalJWKSet,
	errors as joseErrors,
	jwtVerify,
	type JSONWebKeySet,
	type JWTVerifyOptions
} from 'jose';
import { MICROSOFT_ENDPOINTS } from './endpoints.js';

const JWKS_MAX_AGE_MS = 60 * 60 * 1000;
/**
 * The least time between two reads forced by an unknown `kid`. Anyone can send a token with a
 * made-up `kid`, before any authentication, so without it each such token costs a request to
 * Microsoft.
 */
const JWKS_REFRESH_COOLDOWN_MS = 30 * 1000;

type KeySet = ReturnType<typeof createLocalJWKSet>;

/**
 * The tenant's signing keys, fetched once and kept for an hour. ID tokens and API access tokens
 * share one instance, so a process reads the key set once.
 */
export class EntraKeys {
	private jwks: { set: KeySet; fetchedAt: number } | null = null;
	private inFlight: Promise<KeySet> | null = null;
	private lastForcedAt = Number.NEGATIVE_INFINITY;

	/** `<login>/<tenant>`: the base of every sign-in URL, and with `/v2.0` the issuer. */
	readonly authority: string;

	constructor(
		tenantId: string,
		private readonly fetchImpl: typeof fetch,
		private readonly now: () => number = Date.now,
		login: string = MICROSOFT_ENDPOINTS.login
	) {
		this.authority = `${login}/${tenantId}`;
	}

	get issuer(): string {
		return `${this.authority}/v2.0`;
	}

	async verify(token: string, options: JWTVerifyOptions) {
		try {
			return await jwtVerify(token, await this.keys(), options);
		} catch (err) {
			// Entra rolls its keys: an unknown `kid` is worth a fresh read, once per cooldown.
			if (!(err instanceof joseErrors.JWKSNoMatchingKey)) throw err;
			const fresh = await this.refreshForUnknownKid();
			if (!fresh) throw err;
			return jwtVerify(token, fresh, options);
		}
	}

	private async keys(): Promise<KeySet> {
		if (this.jwks && this.now() - this.jwks.fetchedAt < JWKS_MAX_AGE_MS) return this.jwks.set;
		return this.fetchShared();
	}

	/** Null when the last read is too recent, or a forced read fails: the old set stays. */
	private async refreshForUnknownKid(): Promise<KeySet | null> {
		if (this.inFlight) return this.inFlight.catch(() => null);
		const now = this.now();
		const last = Math.max(this.lastForcedAt, this.jwks?.fetchedAt ?? Number.NEGATIVE_INFINITY);
		if (now - last < JWKS_REFRESH_COOLDOWN_MS) return null;
		this.lastForcedAt = now;
		return this.fetchShared().catch(() => null);
	}

	private fetchShared(): Promise<KeySet> {
		this.inFlight ??= this.fetchKeys().finally(() => {
			this.inFlight = null;
		});
		return this.inFlight;
	}

	private async fetchKeys(): Promise<KeySet> {
		const res = await this.fetchImpl(`${this.authority}/discovery/v2.0/keys`);
		if (!res.ok) throw new Error(`Entra keys answered ${res.status}`);
		const set = createLocalJWKSet((await res.json()) as JSONWebKeySet);
		this.jwks = { set, fetchedAt: this.now() };
		return set;
	}
}
