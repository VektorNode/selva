/** Which client a token was issued for. Decides the option and the API scopes. */
export type BearerClientKind = 'mcp' | 'grasshopper';

export interface VerifiedBearer {
	userId: string;
	/**
	 * The kinds whose scope the token carries: one, or both if the IdP puts every consented
	 * scope into a token. Which kind the token is for comes from the server's issued-token list;
	 * this is the second lock.
	 */
	kinds: readonly BearerClientKind[];
	/** `<provider>:<the token's own id>`. Names no person; changes with every token. */
	tokenId: string;
	/** ISO time the token expires. */
	expiresAt: string;
	/** App roles the token carries. `[]` when the claim is missing. */
	roles: string[];
}

export type BearerFailure =
	/** Not a token of this provider's shape, bad signature, wrong issuer, audience or scope. */
	| 'invalid'
	| 'expired'
	/** Valid token, but its identity links to no Selva user. */
	| 'unlinked';

export type BrokerFailure =
	| BearerFailure
	/** The IdP refused the code or refresh token: revoked, user disabled or unassigned there. */
	| 'refused'
	/** Network error or 5xx at the IdP. Never a reason to forget a sign-in. */
	| 'unavailable';

export interface BrokeredTokens {
	accessToken: string;
	/** Seconds, as the IdP said. */
	expiresIn: number;
	refreshToken: string;
	/** The access token, already verified. */
	bearer: VerifiedBearer;
}

export type BearerResult<T, F> = { ok: true; value: T } | { ok: false; reason: F };

/**
 * Bearer tokens the auth provider's IdP issues for API clients (MCP, the Grasshopper plugin).
 * A provider with this capability verifies them itself, and Selva API keys are off.
 */
export interface IBearerAuth {
	/** Stable id, used as the `tokenId` prefix and in logs: `'entra'`. */
	readonly id: string;

	/**
	 * Cheap shape test with no I/O: is this bearer one of mine? Tells a provider token from a
	 * `selva_` key before any verification.
	 */
	claims(token: string): boolean;

	verify(token: string): Promise<BearerResult<VerifiedBearer, BearerFailure>>;

	/** The IdP's authorize URL for the broker round trip. Throws for an unlisted redirect URI. */
	authorizationUrl(request: {
		kind: BearerClientKind;
		state: string;
		codeChallenge: string;
		redirectUri: string;
	}): string;

	redeemCode(
		code: string,
		exchange: { kind: BearerClientKind; codeVerifier: string; redirectUri: string }
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>>;

	/**
	 * With `forDirectory`, also leaves a token for one `directory.memberOf(userId)` call. The
	 * caller decides whether that group read is due.
	 */
	refresh(
		refreshToken: string,
		kind: BearerClientKind,
		opts?: { forDirectory?: boolean }
	): Promise<BearerResult<BrokeredTokens, BrokerFailure>>;
}
