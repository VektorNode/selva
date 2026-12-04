/**
 * Adapter conformance suite for IBearerAuth: the tokens an auth provider's IdP issues for MCP
 * clients and the Grasshopper plugin, and the broker's code and refresh redemptions.
 *
 * The fixture owns everything IdP-specific: how to sign a token, which tokens are malformed in
 * which way, and the fake IdP's switches.
 */

import { describe, it, expect } from 'vitest';
import type { BearerClientKind, IBearerAuth } from '../../auth/index.js';

export interface BearerAuthFixture {
	bearer: IBearerAuth;
	/** The one redirect URI the provider was configured with. */
	redirectUri: string;
	/** The scope string each kind asks for, as it appears in the authorize URL. */
	kindScope: Record<BearerClientKind, string>;
	/** The directory scope the authorize URL adds, so the refresh token covers it too. */
	directoryScope: string;
	/** A user the provider links to `subject`, the IdP's identity for them. */
	seedLinkedUser(): Promise<{ userId: string; subject: string }>;
	/** An identity no Selva user is linked to. */
	unlinkedSubject(): string;
	/** A token for `subject` as the IdP issues it to Selva. */
	token(
		subject: string,
		opts?: {
			kinds?: readonly BearerClientKind[];
			/** Seconds until expiry; negative for an expired token. */
			expiresIn?: number;
			/** `null`: no roles claim at all. */
			roles?: string[] | null;
			/** Further scope entries beside the Selva ones. */
			extraScopes?: string[];
		}
	): Promise<string>;
	/** Tokens for `subject` that must verify as `invalid`, keyed by what is wrong with them. */
	invalidTokens(subject: string): Promise<Record<string, string>>;
	/** The skew the provider allows on `exp`, in seconds. */
	clockSkewSeconds: number;
	/** What the IdP answers to the broker. */
	idp: {
		code(subject: string): string;
		refreshToken(subject: string): string;
		/** The next token requests answer these statuses before answering properly. */
		failNext(...statuses: number[]): void;
		/** The next code or refresh redemption is refused. */
		refuseNext(): void;
		/** Answers carry no refresh token. */
		omitRefreshToken(): void;
		/** Tokens carry only this scope entry instead of the requested one. */
		scopeOnly(scope: string): void;
		/** The second, directory redemption fails. */
		failDirectoryToken(): void;
		/** Token endpoint requests so far. */
		tokenRequests(): number;
	};
	/** Whether a group read for the user can run now. Consumes the token it finds. */
	groupReadReady(userId: string): Promise<boolean>;
}

export interface BearerAuthConformanceOptions {
	name: string;
	createFixture: () => Promise<BearerAuthFixture> | BearerAuthFixture;
}

export function runBearerAuthConformance(opts: BearerAuthConformanceOptions): void {
	const { name, createFixture } = opts;

	describe(`IBearerAuth conformance: ${name}`, () => {
		describe('claims', () => {
			it('refuses a Selva key, a two-segment string and an oversized one', async () => {
				const { bearer } = await createFixture();
				expect(bearer.claims('selva_abc.def.ghi')).toBe(false);
				expect(bearer.claims('abc.def')).toBe(false);
				expect(bearer.claims(`${'a'.repeat(9000)}.b.c`)).toBe(false);
			});

			it('accepts a token shaped like the IdP’s', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();
				expect(f.bearer.claims(await f.token(subject))).toBe(true);
			});
		});

		describe('verify', () => {
			it('refuses every malformed token as invalid', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();
				for (const [what, token] of Object.entries(await f.invalidTokens(subject))) {
					const result = await f.bearer.verify(token);
					expect(result, what).toEqual({ ok: false, reason: 'invalid' });
				}
			});

			it('returns the kind a token carries, both if it carries both', async () => {
				const f = await createFixture();
				const { userId, subject } = await f.seedLinkedUser();

				const mcp = await f.bearer.verify(await f.token(subject, { kinds: ['mcp'] }));
				expect(mcp.ok && mcp.value).toMatchObject({ userId, kinds: ['mcp'] });

				const both = await f.bearer.verify(
					await f.token(subject, {
						kinds: ['mcp', 'grasshopper'],
						extraScopes: [f.directoryScope]
					})
				);
				expect(both.ok && [...both.value.kinds].sort()).toEqual(['grasshopper', 'mcp']);
			});

			it('names the provider in the token id and reads the roles', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();

				const withRoles = await f.bearer.verify(await f.token(subject, { roles: ['R1'] }));
				expect(withRoles.ok && withRoles.value.roles).toEqual(['R1']);
				expect(withRoles.ok && withRoles.value.tokenId.startsWith(`${f.bearer.id}:`)).toBe(true);

				const without = await f.bearer.verify(await f.token(subject, { roles: null }));
				expect(without.ok && without.value.roles).toEqual([]);
			});

			it('accepts within the clock skew and refuses past it as expired', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();

				const inSkew = await f.token(subject, { expiresIn: -(f.clockSkewSeconds - 60) });
				expect((await f.bearer.verify(inSkew)).ok).toBe(true);

				const past = await f.token(subject, { expiresIn: -(f.clockSkewSeconds + 600) });
				expect(await f.bearer.verify(past)).toEqual({ ok: false, reason: 'expired' });
			});

			it('answers unlinked for an identity no user is linked to', async () => {
				const f = await createFixture();
				const token = await f.token(f.unlinkedSubject());
				expect(await f.bearer.verify(token)).toEqual({ ok: false, reason: 'unlinked' });
			});
		});

		describe('authorizationUrl', () => {
			it('asks for offline access, the kind’s scope and the directory, with PKCE', async () => {
				const f = await createFixture();
				const url = new URL(
					f.bearer.authorizationUrl({
						kind: 'grasshopper',
						state: 'state-1',
						codeChallenge: 'challenge-1',
						redirectUri: f.redirectUri
					})
				);
				const scope = url.searchParams.get('scope')?.split(' ') ?? [];
				expect(scope).toEqual(
					expect.arrayContaining(['offline_access', f.kindScope.grasshopper, f.directoryScope])
				);
				expect(scope).not.toContain(f.kindScope.mcp);
				expect(url.searchParams.get('state')).toBe('state-1');
				expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
				expect(url.searchParams.get('code_challenge_method')).toBe('S256');
				expect(url.searchParams.get('redirect_uri')).toBe(f.redirectUri);
			});

			it('throws for a redirect URI it wasn’t configured with', async () => {
				const f = await createFixture();
				expect(() =>
					f.bearer.authorizationUrl({
						kind: 'mcp',
						state: 's',
						codeChallenge: 'c',
						redirectUri: 'https://evil.example/auth/oauth/callback'
					})
				).toThrow();
			});
		});

		describe('redeemCode and refresh', () => {
			it('redeem a code and a refresh token for verified tokens of the kind', async () => {
				const f = await createFixture();
				const { userId, subject } = await f.seedLinkedUser();

				const redeemed = await f.bearer.redeemCode(f.idp.code(subject), {
					kind: 'mcp',
					codeVerifier: 'verifier',
					redirectUri: f.redirectUri
				});
				expect(redeemed.ok && redeemed.value.bearer).toMatchObject({ userId, kinds: ['mcp'] });
				if (!redeemed.ok) return;

				const refreshed = await f.bearer.refresh(redeemed.value.refreshToken, 'mcp');
				expect(refreshed.ok && refreshed.value.bearer.userId).toBe(userId);
				expect(refreshed.ok && refreshed.value.refreshToken).not.toBe(redeemed.value.refreshToken);
			});

			it('answers refused when the IdP refuses, and unavailable after two 503s', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();

				f.idp.refuseNext();
				expect(await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp')).toEqual({
					ok: false,
					reason: 'refused'
				});

				f.idp.failNext(503, 503);
				expect(await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp')).toEqual({
					ok: false,
					reason: 'unavailable'
				});
			});

			it('retries one 503 and then succeeds', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();
				f.idp.failNext(503);
				expect((await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp')).ok).toBe(true);
			});

			it('answers refused without a refresh token, invalid without the kind’s scope', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();

				f.idp.omitRefreshToken();
				expect(await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp')).toEqual({
					ok: false,
					reason: 'refused'
				});

				const g = await createFixture();
				const other = await g.seedLinkedUser();
				g.idp.scopeOnly(g.kindScope.mcp.split('/').pop()!);
				expect(await g.bearer.refresh(g.idp.refreshToken(other.subject), 'grasshopper')).toEqual({
					ok: false,
					reason: 'invalid'
				});
			});

			it('refresh with forDirectory leaves one group read; without it, none', async () => {
				const f = await createFixture();
				const { userId, subject } = await f.seedLinkedUser();
				// Seeding may have left a token of its own (a browser sign-in does).
				await f.groupReadReady(userId);

				const before = f.idp.tokenRequests();
				const plain = await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp');
				expect(plain.ok).toBe(true);
				expect(f.idp.tokenRequests() - before).toBe(1);
				expect(await f.groupReadReady(userId)).toBe(false);

				const first = f.idp.tokenRequests();
				const withGroups = await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp', {
					forDirectory: true
				});
				expect(withGroups.ok).toBe(true);
				expect(f.idp.tokenRequests() - first).toBe(2);
				expect(await f.groupReadReady(userId)).toBe(true);
				expect(await f.groupReadReady(userId)).toBe(false);

				f.idp.failDirectoryToken();
				const kept = await f.bearer.refresh(f.idp.refreshToken(subject), 'mcp', {
					forDirectory: true
				});
				expect(kept.ok).toBe(true);
				expect(await f.groupReadReady(userId)).toBe(false);
			});

			it('redeemCode never makes the directory redemption', async () => {
				const f = await createFixture();
				const { subject } = await f.seedLinkedUser();
				const before = f.idp.tokenRequests();
				await f.bearer.redeemCode(f.idp.code(subject), {
					kind: 'grasshopper',
					codeVerifier: 'verifier',
					redirectUri: f.redirectUri
				});
				expect(f.idp.tokenRequests() - before).toBe(1);
			});
		});
	});
}
