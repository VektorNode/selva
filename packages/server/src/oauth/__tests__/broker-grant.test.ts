import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import {
	connectionIdFor,
	createIssuedTokenList,
	createOAuthServer,
	GRASSHOPPER_CLIENT_ID,
	type BrokerRedeemResult,
	type OAuthBroker
} from '../index.js';

const ORIGIN = 'https://selva.test';
const SECRET = 's'.repeat(32);
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

interface Redeemed {
	clientId: string;
	kind: string;
	userId: string;
	refreshToken: string;
}

/** Answers with `next` (default: a fresh pair) and records every call. */
function fakeBroker(next?: () => BrokerRedeemResult) {
	const calls: Redeemed[] = [];
	let n = 0;
	const broker: OAuthBroker = {
		async redeem(input) {
			calls.push(input);
			n++;
			return (
				next?.() ?? {
					ok: true,
					accessToken: `ms-access-${n}`,
					expiresIn: 3600,
					refreshToken: `ms-refresh-${n}`
				}
			);
		}
	};
	return { broker, calls };
}

function server(broker?: OAuthBroker, secret = SECRET, previousSecret?: string, origin = ORIGIN) {
	return createOAuthServer({ origin, secret, previousSecret, broker });
}

async function brokeredCode(oauth: ReturnType<typeof server>, clientId?: string) {
	const id = clientId ?? (oauth.register({ redirect_uris: [REDIRECT] }).body.client_id as string);
	const request = await oauth.parseAuthorizeRequest(
		new URLSearchParams({
			client_id: id,
			redirect_uri: REDIRECT,
			response_type: 'code',
			code_challenge: CHALLENGE,
			code_challenge_method: 'S256'
		})
	);
	const url = new URL(
		oauth.approve(request, { kind: 'broker', userId: 'u1', refreshToken: 'ms-refresh-0' })
	);
	return { clientId: id, request, code: url.searchParams.get('code')! };
}

function codeForm(clientId: string, code: string) {
	return new URLSearchParams({
		grant_type: 'authorization_code',
		client_id: clientId,
		redirect_uri: REDIRECT,
		code,
		code_verifier: VERIFIER
	});
}

function refreshForm(clientId: string, refreshToken: string) {
	return new URLSearchParams({
		grant_type: 'refresh_token',
		client_id: clientId,
		refresh_token: refreshToken
	});
}

describe('brokered authorization code', () => {
	it('is redeemed once for the IdP access token and an envelope, never the code’s refresh token', async () => {
		const { broker, calls } = fakeBroker();
		const oauth = server(broker);
		const { clientId, code } = await brokeredCode(oauth);

		const res = await oauth.exchange(codeForm(clientId, code));
		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			access_token: 'ms-access-1',
			token_type: 'Bearer',
			expires_in: 3600,
			scope: 'read solve write'
		});
		expect(res.body.refresh_token).toEqual(expect.any(String));
		expect(JSON.stringify(res.body)).not.toContain('ms-refresh');
		expect(calls).toEqual([{ clientId, kind: 'mcp', userId: 'u1', refreshToken: 'ms-refresh-0' }]);

		expect((await oauth.exchange(codeForm(clientId, code))).body.error).toBe('invalid_grant');
	});

	it('gives the Grasshopper client its own scopes', async () => {
		const oauth = server(fakeBroker().broker);
		const request = await oauth.parseAuthorizeRequest(
			new URLSearchParams({
				client_id: GRASSHOPPER_CLIENT_ID,
				redirect_uri: 'http://127.0.0.1:5000/callback',
				response_type: 'code',
				code_challenge: CHALLENGE,
				code_challenge_method: 'S256'
			})
		);
		const code = new URL(
			oauth.approve(request, { kind: 'broker', userId: 'u1', refreshToken: 'rt' })
		).searchParams.get('code')!;
		const res = await oauth.exchange(
			new URLSearchParams({
				grant_type: 'authorization_code',
				client_id: GRASSHOPPER_CLIENT_ID,
				redirect_uri: 'http://127.0.0.1:5000/callback',
				code,
				code_verifier: VERIFIER
			})
		);
		expect(res.body.scope).toBe('read upload create_projects');
	});

	it('is refused without a broker', async () => {
		const withBroker = server(fakeBroker().broker);
		const { clientId, code } = await brokeredCode(withBroker);
		const res = await server().exchange(codeForm(clientId, code));
		expect(res.body.error).toBe('invalid_grant');
	});

	it('answers 503 when the IdP is unavailable, and the code is spent', async () => {
		const { broker } = fakeBroker(() => ({
			ok: false,
			error: 'temporarily_unavailable',
			description: 'Try again.'
		}));
		const oauth = server(broker);
		const { clientId, code } = await brokeredCode(oauth);

		const res = await oauth.exchange(codeForm(clientId, code));
		expect(res.status).toBe(503);
		expect(res.body.error).toBe('temporarily_unavailable');
		expect((await oauth.exchange(codeForm(clientId, code))).body.error).toBe('invalid_grant');
	});
});

describe('refresh_token grant', () => {
	async function envelope(oauth: ReturnType<typeof server>) {
		const { clientId, code } = await brokeredCode(oauth);
		const res = await oauth.exchange(codeForm(clientId, code));
		return { clientId, refreshToken: res.body.refresh_token as string };
	}

	it('rotates: the new envelope differs and carries the IdP’s new refresh token', async () => {
		const { broker, calls } = fakeBroker();
		const oauth = server(broker);
		const { clientId, refreshToken } = await envelope(oauth);

		const first = await oauth.exchange(refreshForm(clientId, refreshToken));
		expect(first.status).toBe(200);
		expect(first.body.access_token).toBe('ms-access-2');
		expect(first.body.refresh_token).not.toBe(refreshToken);
		expect(calls[1]).toMatchObject({ userId: 'u1', refreshToken: 'ms-refresh-1' });

		await oauth.exchange(refreshForm(clientId, first.body.refresh_token as string));
		expect(calls[2].refreshToken).toBe('ms-refresh-2');
	});

	it('refuses an envelope from another client, another origin or with a changed byte', async () => {
		const now = Date.now();
		const oauth = createOAuthServer({
			origin: ORIGIN,
			secret: SECRET,
			broker: fakeBroker().broker,
			now: () => now
		});
		const { clientId, refreshToken } = await envelope(oauth);
		const other = oauth.register({ client_name: 'Other client', redirect_uris: [REDIRECT] }).body
			.client_id as string;

		expect(other).not.toBe(clientId);
		expect((await oauth.exchange(refreshForm(other, refreshToken))).body.error).toBe(
			'invalid_grant'
		);
		const elsewhere = server(fakeBroker().broker, SECRET, undefined, 'https://other.test');
		expect((await elsewhere.exchange(refreshForm(clientId, refreshToken))).body.error).toBe(
			'invalid_grant'
		);
		const tampered =
			refreshToken.slice(0, 20) + (refreshToken[20] === 'A' ? 'B' : 'A') + refreshToken.slice(21);
		expect((await oauth.exchange(refreshForm(clientId, tampered))).body.error).toBe(
			'invalid_grant'
		);
	});

	it('opens an envelope sealed with the previous secret', async () => {
		const old = server(fakeBroker().broker, 'o'.repeat(32));
		const { clientId, refreshToken } = await envelope(old);
		const rotated = server(fakeBroker().broker, SECRET, 'o'.repeat(32));
		const res = await rotated.exchange(refreshForm(clientId, refreshToken));
		expect(res.status).toBe(200);
	});

	it('maps the broker’s answers: invalid_grant 400, temporarily_unavailable 503', async () => {
		let answer: BrokerRedeemResult | undefined;
		const { broker } = fakeBroker(() => answer!);
		const oauth = server(broker);
		answer = { ok: true, accessToken: 'a', expiresIn: 1, refreshToken: 'r' };
		const { clientId, refreshToken } = await envelope(oauth);

		answer = { ok: false, error: 'invalid_grant', description: 'Sign in again.' };
		expect((await oauth.exchange(refreshForm(clientId, refreshToken))).status).toBe(400);
		answer = { ok: false, error: 'temporarily_unavailable', description: 'Later.' };
		expect((await oauth.exchange(refreshForm(clientId, refreshToken))).status).toBe(503);
	});

	it('stays unsupported without a broker', async () => {
		const res = await server().exchange(refreshForm('x', 'y'));
		expect(res.body.error).toBe('unsupported_grant_type');
	});
});

describe('discovery and deny', () => {
	it('says refresh works and keys are off only with a broker', () => {
		const brokered = server(fakeBroker().broker).authorizationServerMetadata();
		expect(brokered.grant_types_supported).toEqual(['authorization_code', 'refresh_token']);
		expect(brokered).toMatchObject({ selva_api_keys_supported: false });
		expect(brokered.scopes_supported).toContain('upload');

		const plain = server().authorizationServerMetadata();
		expect(plain.grant_types_supported).toEqual(['authorization_code']);
		expect('selva_api_keys_supported' in plain).toBe(false);
	});

	it('puts a description on a denial when given one', async () => {
		const oauth = server(fakeBroker().broker);
		const { request } = await brokeredCode(oauth);
		const url = new URL(oauth.deny(request, 'Your account may not connect this app.'));
		expect(url.searchParams.get('error')).toBe('access_denied');
		expect(url.searchParams.get('error_description')).toBe(
			'Your account may not connect this app.'
		);
		expect(new URL(oauth.deny(request)).searchParams.has('error_description')).toBe(false);
	});
});

describe('issued-token list', () => {
	const entry = (expiresAt: number) => ({
		kind: 'mcp' as const,
		clientId: 'c',
		userId: 'u',
		connectionId: 'x',
		expiresAt
	});

	it('answers what it noted until the token expires', () => {
		let t = 1_000;
		const list = createIssuedTokenList({ now: () => t });
		list.remember('entra:a', entry(2_000));
		expect(list.lookup('entra:a')?.kind).toBe('mcp');
		expect(list.lookup('entra:b')).toBeNull();
		t = 2_000;
		expect(list.lookup('entra:a')).toBeNull();
	});

	it('drops the oldest at its limit', () => {
		const list = createIssuedTokenList({ max: 2, now: () => 0 });
		list.remember('a', entry(10));
		list.remember('b', entry(10));
		list.remember('c', entry(10));
		expect(list.lookup('a')).toBeNull();
		expect(list.lookup('c')).not.toBeNull();
	});

	it('connectionIdFor is a UUID, equal for equal inputs', () => {
		const id = connectionIdFor('entra', 'u1', 'c1');
		expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		expect(connectionIdFor('entra', 'u1', 'c1')).toBe(id);
		expect(connectionIdFor('entra', 'u1', 'c2')).not.toBe(id);
	});
});
