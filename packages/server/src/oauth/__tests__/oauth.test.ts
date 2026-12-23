import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import {
	apiScopesFor,
	consentChoices,
	createOAuthServer,
	GRASSHOPPER_CLIENT_ID,
	isLoopbackRedirect,
	OAuthError
} from '../index.js';

const ORIGIN = 'https://selva.test';
const SECRET = 's'.repeat(32);

function server(overrides: Partial<Parameters<typeof createOAuthServer>[0]> = {}) {
	return createOAuthServer({ origin: ORIGIN, secret: SECRET, ...overrides });
}

describe('dynamic client registration', () => {
	it('registers a client without storing it, and resolves it back', async () => {
		const oauth = server();
		const res = oauth.register({
			client_name: 'Claude',
			redirect_uris: ['https://claude.ai/api/mcp/auth_callback']
		});
		expect(res.status).toBe(201);
		const client = await oauth.resolveClient(res.body.client_id as string);
		expect(client).toEqual({
			clientId: res.body.client_id,
			name: 'Claude',
			redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
			builtIn: false,
			scopes: ['read', 'solve']
		});
	});

	it('refuses a client id this server did not sign', async () => {
		const oauth = server();
		const { body } = oauth.register({ redirect_uris: ['https://a.test/cb'] });
		const forged = (body.client_id as string).replace(/\.[^.]+$/, '.AAAA');
		await expect(oauth.resolveClient(forged)).rejects.toThrow(OAuthError);
	});

	it('refuses redirect URIs that are neither https nor loopback', async () => {
		const res = server().register({ redirect_uris: ['http://evil.test/cb'] });
		expect(res.status).toBe(400);
		expect(res.body.error).toBe('invalid_redirect_uri');
	});
});

describe('client ID metadata documents', () => {
	const URL_ID = 'https://claude.ai/oauth/claude-code-client-metadata';
	const doc = {
		client_id: URL_ID,
		client_name: 'Claude Code',
		redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback']
	};

	it('reads the document once and caches it', async () => {
		let fetched = 0;
		const oauth = server({ fetchClientMetadata: async () => (fetched++, doc) });
		const client = await oauth.resolveClient(URL_ID);
		await oauth.resolveClient(URL_ID);
		expect(client).toMatchObject({ name: 'Claude Code', redirectUris: doc.redirect_uris });
		expect(fetched).toBe(1);
	});

	it('refuses a document that names another client', async () => {
		const oauth = server({ fetchClientMetadata: async () => ({ ...doc, client_id: 'https://x' }) });
		await expect(oauth.resolveClient(URL_ID)).rejects.toThrow(/different client_id/);
	});

	it('refuses URL client ids when the host gave no fetcher', async () => {
		await expect(server().resolveClient(URL_ID)).rejects.toThrow(OAuthError);
	});
});

// ============================================================================
// The whole flow: authorize, consent, token
// ============================================================================

const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const GRANT = {
	tokenId: 't1',
	secret: 'selva_raw',
	scopes: ['read', 'solve'] as ('read' | 'solve')[],
	expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString()
};

async function authorized(oauth = server(), extra: Record<string, string> = {}) {
	const { body } = oauth.register({
		client_name: 'Claude',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback', 'http://127.0.0.1/callback']
	});
	const clientId = body.client_id as string;
	const request = await oauth.parseAuthorizeRequest(
		new URLSearchParams({
			client_id: clientId,
			redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
			response_type: 'code',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256',
			state: 'st',
			resource: `${ORIGIN}/mcp`,
			...extra
		})
	);
	return { oauth, clientId, request };
}

function tokenForm(clientId: string, code: string, overrides: Record<string, string> = {}) {
	return new URLSearchParams({
		grant_type: 'authorization_code',
		code,
		client_id: clientId,
		redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
		code_verifier: VERIFIER,
		resource: `${ORIGIN}/mcp`,
		...overrides
	});
}

describe('authorize', () => {
	it('accepts a loopback redirect on any port, and nothing else unregistered', async () => {
		const { oauth, clientId } = await authorized();
		const base = {
			client_id: clientId,
			response_type: 'code',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256'
		};
		await expect(
			oauth.parseAuthorizeRequest(
				new URLSearchParams({ ...base, redirect_uri: 'http://127.0.0.1:53121/callback' })
			)
		).resolves.toMatchObject({ redirectUri: 'http://127.0.0.1:53121/callback' });
		await expect(
			oauth.parseAuthorizeRequest(
				new URLSearchParams({ ...base, redirect_uri: 'https://evil.test/cb' })
			)
		).rejects.toThrow(/not registered/);
	});

	it('requires S256 PKCE and a resource that is this server', async () => {
		await expect(authorized(server(), { code_challenge_method: 'plain' })).rejects.toThrow(/S256/);
		await expect(authorized(server(), { resource: 'https://other.test/mcp' })).rejects.toThrow(
			/not this server/
		);
	});

	it('narrows to the scopes asked for, and asks for all when none are named', async () => {
		expect((await authorized(server(), { scope: 'read' })).request.scopes).toEqual(['read']);
		expect((await authorized()).request.scopes).toEqual(['read', 'solve']);
	});

	it('grants only read when no scope asked for is one the client may have', async () => {
		expect((await authorized(server(), { scope: 'foo bar' })).request.scopes).toEqual(['read']);
	});

	it('redirects a denial with access_denied, the state and the issuer', async () => {
		const { oauth, request } = await authorized();
		const url = new URL(oauth.deny(request));
		expect(Object.fromEntries(url.searchParams)).toEqual({
			error: 'access_denied',
			state: 'st',
			iss: ORIGIN
		});
	});
});

describe('token exchange', () => {
	it('hands over the minted key once, for the right verifier', async () => {
		const { oauth, clientId, request } = await authorized();
		const redirect = new URL(oauth.approve(request, GRANT));
		expect(redirect.searchParams.get('state')).toBe('st');
		expect(redirect.searchParams.get('iss')).toBe(ORIGIN);
		const code = redirect.searchParams.get('code')!;
		expect(code).not.toContain('selva_raw');

		const res = await oauth.exchange(tokenForm(clientId, code));
		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			access_token: 'selva_raw',
			token_type: 'Bearer',
			scope: 'read solve'
		});
		expect(res.body.expires_in).toBeGreaterThan(29 * 86_400);

		const again = await oauth.exchange(tokenForm(clientId, code));
		expect(again.body.error).toBe('invalid_grant');
	});

	it('refuses a wrong verifier, client or redirect URI', async () => {
		const { oauth, clientId, request } = await authorized();
		const code = new URL(oauth.approve(request, GRANT)).searchParams.get('code')!;
		const wrong: Record<string, string>[] = [
			{ code_verifier: 'w'.repeat(64) },
			{ client_id: 'dcr_other' },
			{ redirect_uri: 'http://127.0.0.1/callback' }
		];
		for (const bad of wrong) {
			expect((await oauth.exchange(tokenForm(clientId, code, bad))).body.error).toBe(
				'invalid_grant'
			);
		}
		// None of those spent the code.
		expect((await oauth.exchange(tokenForm(clientId, code))).status).toBe(200);
	});

	it('refuses an expired code', async () => {
		let t = Date.now();
		const oauth = server({ now: () => t });
		const { clientId, request } = await authorized(oauth);
		const code = new URL(oauth.approve(request, GRANT)).searchParams.get('code')!;
		t += 61_000;
		expect((await oauth.exchange(tokenForm(clientId, code))).body.error).toBe('invalid_grant');
	});

	it('refuses a code from another instance', async () => {
		const { oauth, clientId, request } = await authorized();
		const code = new URL(oauth.approve(request, GRANT)).searchParams.get('code')!;
		const other = createOAuthServer({ origin: ORIGIN, secret: 'o'.repeat(32) });
		expect((await other.exchange(tokenForm(clientId, code))).body.error).toBe('invalid_grant');
	});

	it('names an unsupported grant type', async () => {
		const res = await server().exchange(new URLSearchParams({ grant_type: 'refresh_token' }));
		expect(res.body.error).toBe('unsupported_grant_type');
	});
});

describe('discovery', () => {
	it('advertises what Claude needs to pick CIMD and PKCE', async () => {
		const meta = server().authorizationServerMetadata();
		expect(meta).toMatchObject({
			issuer: ORIGIN,
			client_id_metadata_document_supported: true,
			token_endpoint_auth_methods_supported: ['none'],
			code_challenge_methods_supported: ['S256'],
			authorization_response_iss_parameter_supported: true
		});
		// No MCP client can be granted upload, so the MCP resource doesn't offer it.
		expect(server().protectedResourceMetadata()).toEqual({
			resource: `${ORIGIN}/mcp`,
			authorization_servers: [ORIGIN],
			scopes_supported: ['read', 'solve'],
			bearer_methods_supported: ['header']
		});
	});

	it('tells the plugin it can take uploads', async () => {
		expect(server().authorizationServerMetadata().scopes_supported).toContain('upload');
	});
});

describe('review fixes', () => {
	it('always grants read alongside solve, so a solve-only request still mints', async () => {
		expect((await authorized(server(), { scope: 'solve' })).request.scopes).toEqual([
			'read',
			'solve'
		]);
	});

	it('remembers a failed metadata fetch for a while instead of refetching', async () => {
		let fetched = 0;
		const oauth = server({
			fetchClientMetadata: async () => {
				fetched++;
				throw new Error('down');
			}
		});
		const id = 'https://down.test/client';
		await expect(oauth.resolveClient(id)).rejects.toThrow(OAuthError);
		await expect(oauth.resolveClient(id)).rejects.toThrow(OAuthError);
		expect(fetched).toBe(1);
	});

	it('binds a code to the origin that issued it', async () => {
		const { oauth, clientId, request } = await authorized();
		const code = new URL(oauth.approve(request, GRANT)).searchParams.get('code')!;
		const elsewhere = createOAuthServer({ origin: 'https://other.test', secret: SECRET });
		expect((await elsewhere.exchange(tokenForm(clientId, code))).body.error).toBe('invalid_grant');
	});

	it('refuses a replay across server instances that share the redeemed set', async () => {
		const redeemedCodes = new Map<string, number>();
		const first = server({ redeemedCodes });
		const { clientId, request } = await authorized(first);
		const code = new URL(first.approve(request, GRANT)).searchParams.get('code')!;
		expect((await first.exchange(tokenForm(clientId, code))).status).toBe(200);
		const rebuilt = server({ redeemedCodes });
		expect((await rebuilt.exchange(tokenForm(clientId, code))).body.error).toBe('invalid_grant');
	});

	it('knows a loopback redirect when it sees one', async () => {
		expect(isLoopbackRedirect('http://127.0.0.1:5555/cb')).toBe(true);
		expect(isLoopbackRedirect('https://claude.ai/api/mcp/auth_callback')).toBe(false);
	});
});

// ============================================================================
// The built-in Grasshopper client and the per-client scope allowlist
// ============================================================================

describe('the built-in Grasshopper client', () => {
	const ask = (oauth: ReturnType<typeof server>, extra: Record<string, string>) =>
		oauth.parseAuthorizeRequest(
			new URLSearchParams({
				client_id: GRASSHOPPER_CLIENT_ID,
				redirect_uri: 'http://127.0.0.1:53121/callback',
				response_type: 'code',
				code_challenge: CHALLENGE,
				code_challenge_method: 'S256',
				state: 'st',
				scope: 'upload',
				resource: ORIGIN,
				...extra
			})
		);

	it('resolves without registration and says it is built in', async () => {
		const client = await server().resolveClient(GRASSHOPPER_CLIENT_ID);
		expect(client).toMatchObject({ name: 'Selva for Grasshopper', builtIn: true });
	});

	it('grants exactly upload when that is what it asks for', async () => {
		const request = await ask(server(), {});
		expect(request.scopes).toEqual(['upload']);
		expect(apiScopesFor(request.scopes)).toEqual(['upload:all']);
		expect(consentChoices(request.scopes)).toEqual([{ access: 'upload', scopes: ['upload'] }]);
	});

	it('grants project creation alongside upload when it asks, offered as one choice', async () => {
		const request = await ask(server(), { scope: 'read upload create_projects' });
		expect(request.scopes).toEqual(['read', 'upload', 'create_projects']);
		expect(apiScopesFor(request.scopes)).toEqual(['read:all', 'upload:all', 'create_projects:all']);
		expect(consentChoices(request.scopes)).toEqual([
			{ access: 'upload', scopes: ['read', 'upload', 'create_projects'] }
		]);
	});

	it('accepts any port on 127.0.0.1/callback', async () => {
		for (const port of ['1', '53121', '65535']) {
			await expect(
				ask(server(), { redirect_uri: `http://127.0.0.1:${port}/callback` })
			).resolves.toMatchObject({ redirectUri: `http://127.0.0.1:${port}/callback` });
		}
	});

	it.each([
		'https://evil.test/callback',
		'http://evil.test/callback',
		'http://localhost:53121/callback',
		'http://[::1]:53121/callback',
		'http://127.0.0.1:53121/other',
		'http://127.0.0.1:53121/callback/',
		'http://127.0.0.1:53121/callback?x=1',
		'http://127.0.0.1:53121/callback#x',
		'http://user@127.0.0.1:53121/callback',
		'https://127.0.0.1:53121/callback',
		'http://127.0.0.1.evil.test/callback'
	])('refuses the redirect %s', async (redirect) => {
		await expect(ask(server(), { redirect_uri: redirect })).rejects.toThrow(/not registered/);
	});

	it('runs the whole flow and hands over the key with scope "upload"', async () => {
		const oauth = server();
		const request = await ask(oauth, {});
		const code = new URL(oauth.approve(request, { ...GRANT, scopes: ['upload'] })).searchParams.get(
			'code'
		)!;
		const res = await oauth.exchange(
			new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				client_id: GRASSHOPPER_CLIENT_ID,
				redirect_uri: 'http://127.0.0.1:53121/callback',
				code_verifier: VERIFIER,
				resource: ORIGIN
			})
		);
		expect(res.body).toMatchObject({
			access_token: 'selva_raw',
			token_type: 'Bearer',
			scope: 'upload'
		});
	});
});

describe('registered clients and upload', () => {
	it('drops upload for a DCR client: it gets read and solve at most', async () => {
		expect((await authorized(server(), { scope: 'upload' })).request.scopes).toEqual(['read']);
		expect((await authorized(server(), { scope: 'read upload' })).request.scopes).toEqual(['read']);
		expect((await authorized(server(), { scope: 'read solve upload' })).request.scopes).toEqual([
			'read',
			'solve'
		]);
	});

	it('drops create_projects for a DCR client', async () => {
		expect((await authorized(server(), { scope: 'read create_projects' })).request.scopes).toEqual([
			'read'
		]);
	});

	it('drops upload for a CIMD client too', async () => {
		const URL_ID = 'https://client.test/metadata';
		const oauth = server({
			fetchClientMetadata: async () => ({
				client_id: URL_ID,
				client_name: 'Selva for Grasshopper',
				redirect_uris: ['http://127.0.0.1/callback']
			})
		});
		const request = await oauth.parseAuthorizeRequest(
			new URLSearchParams({
				client_id: URL_ID,
				redirect_uri: 'http://127.0.0.1:5000/callback',
				response_type: 'code',
				code_challenge: CHALLENGE,
				code_challenge_method: 'S256',
				scope: 'upload'
			})
		);
		expect(request.client.builtIn).toBe(false);
		expect(request.scopes).not.toContain('upload');
	});

	it('offers read, or read and solve, at consent', async () => {
		expect(consentChoices(['read', 'solve'])).toEqual([
			{ access: 'read', scopes: ['read'] },
			{ access: 'solve', scopes: ['read', 'solve'] }
		]);
		expect(consentChoices(['read'])).toEqual([{ access: 'read', scopes: ['read'] }]);
	});
});

describe('registered-client scopes chosen by the host', () => {
	const withWrite = () => server({ registeredClientScopes: ['read', 'solve', 'write'] });

	it('defaults to read and solve: write is never granted unless the host opts in', async () => {
		expect((await authorized(server(), { scope: 'read write' })).request.scopes).toEqual(['read']);
	});

	it('grants write to a registered client when the host allows it, with read alongside', async () => {
		expect((await authorized(withWrite(), { scope: 'write' })).request.scopes).toEqual([
			'read',
			'write'
		]);
		expect((await authorized(withWrite())).request.scopes).toEqual(['read', 'solve', 'write']);
	});

	it('gives a CIMD client the host list too', async () => {
		const URL_ID = 'https://client.test/metadata';
		const oauth = server({
			registeredClientScopes: ['read', 'write'],
			fetchClientMetadata: async () => ({
				client_id: URL_ID,
				redirect_uris: ['https://client.test/cb']
			})
		});
		expect((await oauth.resolveClient(URL_ID)).scopes).toEqual(['read', 'write']);
	});

	it('refuses a host list naming a scope outside the allowlist, such as upload', async () => {
		for (const scope of ['upload', 'create_projects', 'admin']) {
			expect(() => server({ registeredClientScopes: ['read', scope] as never })).toThrow(scope);
		}
	});

	it('refuses a host list without read, which would leave every consent page empty', async () => {
		expect(() => server({ registeredClientScopes: [] })).toThrow('read');
		expect(() => server({ registeredClientScopes: ['solve', 'write'] })).toThrow('read');
	});

	it('de-duplicates the host list and puts it in canonical order', async () => {
		const oauth = server({ registeredClientScopes: ['write', 'read', 'write'] });
		expect(oauth.registeredScopes).toEqual(['read', 'write']);
		expect((await authorized(oauth)).request.scopes).toEqual(['read', 'write']);
	});

	it('advertises the host list wherever a client reads it', async () => {
		const oauth = withWrite();
		expect(oauth.registeredScopes).toEqual(['read', 'solve', 'write']);
		expect(oauth.protectedResourceMetadata().scopes_supported).toEqual(['read', 'solve', 'write']);
		expect(oauth.authorizationServerMetadata().scopes_supported).toEqual([
			'read',
			'solve',
			'write',
			'upload',
			'create_projects'
		]);
	});

	it('never advertises write when no client can be granted it', async () => {
		expect(server().authorizationServerMetadata().scopes_supported).not.toContain('write');
	});

	it('maps write to write:all', async () => {
		expect(apiScopesFor(['read', 'write'])).toEqual(['read:all', 'write:all']);
	});

	it('offers write with and without solve, read first and all asked for last', async () => {
		expect(consentChoices(['read', 'solve', 'write'])).toEqual([
			{ access: 'read', scopes: ['read'] },
			{ access: 'solve', scopes: ['read', 'solve'] },
			{ access: 'write', scopes: ['read', 'write'] },
			{ access: 'write_and_solve', scopes: ['read', 'solve', 'write'] }
		]);
		expect(consentChoices(['read', 'write'])).toEqual([
			{ access: 'read', scopes: ['read'] },
			{ access: 'write', scopes: ['read', 'write'] }
		]);
	});

	it('offers nothing for a request that may be granted nothing', async () => {
		expect(consentChoices([])).toEqual([]);
	});
});
