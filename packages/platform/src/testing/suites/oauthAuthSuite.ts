/**
 * Adapter conformance suite for IOAuthAuth and ISessionRefresh.
 *
 * Covers what can be checked in process: provider listing, the authorize URL an `'oidc'`
 * adapter builds, and the refusal of bad credentials. A real code exchange needs a browser at
 * the IdP, or a fake one the adapter's own tests stand up.
 */

import { describe, it, expect } from 'vitest';
import type { IOAuthAuth, ISessionRefresh } from '../../auth/index.js';

export interface OAuthAuthConformanceOptions {
	name: string;
	/** `sessionRefresh` is absent for providers with no refresh session; its case then skips. */
	createAdapter: () =>
		| Promise<{ oauth: IOAuthAuth; sessionRefresh?: ISessionRefresh }>
		| { oauth: IOAuthAuth; sessionRefresh?: ISessionRefresh };
}

type OAuthProviderId = Parameters<IOAuthAuth['getOAuthAuthorizationUrl']>[0];

export function runOAuthAuthConformance(opts: OAuthAuthConformanceOptions): void {
	const { name, createAdapter } = opts;

	describe(`IOAuthAuth conformance: ${name}`, () => {
		it('listProviders names providers in lowercase', async () => {
			const { oauth } = await createAdapter();
			for (const provider of oauth.listProviders()) {
				expect(provider).toBe(provider.toLowerCase());
			}
		});

		it('exchangeOAuthCode returns null for a code nobody issued', async () => {
			const { oauth } = await createAdapter();
			expect(await oauth.exchangeOAuthCode('not-a-real-code')).toBeNull();
		});

		it('refreshSession returns null for a token nobody issued', async (testCtx) => {
			const { sessionRefresh } = await createAdapter();
			if (!sessionRefresh) return testCtx.skip();
			expect(await sessionRefresh.refreshSession('not-a-real-token')).toBeNull();
		});

		it('an oidc adapter puts state, nonce, PKCE and the exact redirect URI in the URL', async (testCtx) => {
			const { oauth } = await createAdapter();
			if (oauth.flow !== 'oidc') return testCtx.skip();
			const provider = oauth.listProviders()[0] as OAuthProviderId;
			const redirectUri = 'https://selva.example.test/auth/oauth/callback';

			const url = new URL(
				await oauth.getOAuthAuthorizationUrl(provider, '/library', {
					state: 'signin.state-value',
					nonce: 'nonce-value',
					codeChallenge: 'challenge-value',
					redirectUri
				})
			);

			expect(url.searchParams.get('state')).toBe('signin.state-value');
			expect(url.searchParams.get('nonce')).toBe('nonce-value');
			expect(url.searchParams.get('code_challenge')).toBe('challenge-value');
			expect(url.searchParams.get('code_challenge_method')).toBe('S256');
			expect(url.searchParams.get('redirect_uri')).toBe(redirectUri);
		});

		it('an oidc adapter refuses a code without its verifier and nonce', async (testCtx) => {
			const { oauth } = await createAdapter();
			if (oauth.flow !== 'oidc') return testCtx.skip();
			expect(await oauth.exchangeOAuthCode('a-code-the-idp-would-accept')).toBeNull();
		});
	});
}
