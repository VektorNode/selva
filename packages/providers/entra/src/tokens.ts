/** A sign-in's Graph token answers one `memberOf`, in the request that signed the user in. */
const SIGN_IN_TOKEN_MS = 2 * 60 * 1000;
/** Without `expires_in`, assume less than Entra's usual hour. */
const DEFAULT_DIRECTORY_TOKEN_S = 50 * 60;

interface Held {
	token: string;
	until: number;
}

/**
 * Graph access tokens, per Selva user, in process memory only: never on disk, gone on restart.
 * Every Graph token carries all consented scopes, so who may search or refresh is Selva's
 * permission check, not the token's.
 */
export class TokenStash {
	private readonly signIn = new Map<string, Held>();
	private readonly directory = new Map<string, Held>();

	constructor(private readonly now: () => number = Date.now) {}

	putSignIn(userId: string, token: string): void {
		this.signIn.set(userId, { token, until: this.now() + SIGN_IN_TOKEN_MS });
	}

	/** Hands the sign-in token out once. */
	takeSignIn(userId: string): string | null {
		const held = this.signIn.get(userId);
		this.signIn.delete(userId);
		return held && held.until > this.now() ? held.token : null;
	}

	putDirectory(userId: string, token: string, expiresInSeconds?: number): void {
		const seconds = expiresInSeconds ?? DEFAULT_DIRECTORY_TOKEN_S;
		this.directory.set(userId, { token, until: this.now() + seconds * 1000 });
	}

	directoryToken(userId: string): string | null {
		const held = this.directory.get(userId);
		if (!held) return null;
		if (held.until > this.now()) return held.token;
		this.directory.delete(userId);
		return null;
	}

	hasDirectoryToken(userId: string): boolean {
		return this.directoryToken(userId) !== null;
	}

	dropUser(userId: string): void {
		this.signIn.delete(userId);
		this.directory.delete(userId);
	}
}
