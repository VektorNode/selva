import { afterEach, describe, it, expect, vi } from 'vitest';
import type {
	BearerClientKind,
	BearerFailure,
	BearerResult,
	IBearerAuth,
	VerifiedBearer
} from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import { grantPlatformPermissions, seedOrg, seedUser } from '../../testing/index.js';
import { createIssuedTokenList, type IssuedTokenList } from '../../oauth/index.js';
import { resolveProviderBearer } from '../provider-bearer.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

/** Tokens are `jwt.<name>`; `tokens` says what each verifies to. */
function fakeBearer(tokens: Map<string, BearerResult<VerifiedBearer, BearerFailure>>) {
	const verify = vi.fn(
		async (token: string) => tokens.get(token) ?? { ok: false as const, reason: 'invalid' as const }
	);
	const bearer = {
		id: 'entra',
		claims: (t: string) => t.startsWith('jwt.'),
		verify
	} as unknown as IBearerAuth;
	return { bearer, verify };
}

async function setup() {
	tp = await freshHarness();
	const user = await seedUser(tp, 'mcp-user@selva.test');
	const org = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: user.id });
	await grantPlatformPermissions(tp, user.id, ['use_mcp']);
	const tokens = new Map<string, BearerResult<VerifiedBearer, BearerFailure>>();
	const issued = createIssuedTokenList();
	const { bearer, verify } = fakeBearer(tokens);

	/** A verified token, noted in the list as `noted` (or not at all with null). */
	function token(
		name: string,
		opts: {
			kinds?: BearerClientKind[];
			noted?: BearerClientKind | null;
			userId?: string;
			notedFor?: string;
		} = {}
	) {
		const bearerValue: VerifiedBearer = {
			userId: opts.userId ?? user.id,
			kinds: opts.kinds ?? ['mcp'],
			tokenId: `entra:${name}`,
			expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
			roles: []
		};
		tokens.set(`jwt.${name}`, { ok: true, value: bearerValue });
		const noted = opts.noted === undefined ? (opts.kinds?.[0] ?? 'mcp') : opts.noted;
		if (noted) {
			issued.remember(bearerValue.tokenId, {
				kind: noted,
				clientId: 'dcr_x',
				userId: opts.notedFor ?? bearerValue.userId,
				connectionId: '11111111-2222-5333-8444-555555555555',
				expiresAt: Date.now() + 3_600_000
			});
		}
		return `jwt.${name}`;
	}

	const resolve = (
		raw: string | null,
		kinds: BearerClientKind[] = ['mcp', 'grasshopper'],
		list: IssuedTokenList = issued
	) =>
		resolveProviderBearer(
			new Request('https://selva.test/api/v1/me', {
				headers: raw ? { Authorization: `Bearer ${raw}` } : {}
			}),
			{ bearer, issued: list, auth: tp!.config.auth, data: tp!.config.data },
			{ kinds }
		);

	return { tp, user, org, token, tokens, resolve, verify, issued };
}

describe('resolveProviderBearer', () => {
	it('answers none for a missing header and for a Selva key', async () => {
		const s = await setup();
		expect(await s.resolve(null)).toEqual({ kind: 'none' });
		expect(await s.resolve('selva_abc')).toEqual({ kind: 'none' });
	});

	it('refuses on a path that takes no provider token, before verifying', async () => {
		const s = await setup();
		const result = await s.resolve(s.token('a'), []);
		expect(result).toMatchObject({ kind: 'rejected', status: 403 });
		expect(s.verify).not.toHaveBeenCalled();
	});

	it('refuses an MCP token where only Grasshopper is taken, even if it carries both scopes', async () => {
		const s = await setup();
		const raw = s.token('a', { kinds: ['mcp', 'grasshopper'], noted: 'mcp' });
		expect(await s.resolve(raw, ['grasshopper'])).toMatchObject({
			status: 403,
			challenge: 'insufficient_scope'
		});
	});

	it('refuses a token noted as Grasshopper whose scope is only MCP', async () => {
		const s = await setup();
		const raw = s.token('a', { kinds: ['mcp'], noted: 'grasshopper' });
		expect(await s.resolve(raw)).toMatchObject({ status: 401, challenge: 'invalid_token' });
	});

	it('refuses a token the list doesn’t know (a restart), or one noted for another user', async () => {
		const s = await setup();
		expect(await s.resolve(s.token('a', { noted: null }))).toMatchObject({ status: 401 });
		expect(await s.resolve(s.token('b', { notedFor: 'someone-else' }))).toMatchObject({
			status: 401
		});
		expect(await s.resolve(s.token('c'), ['mcp'], createIssuedTokenList())).toMatchObject({
			status: 401,
			challenge: 'invalid_token'
		});
	});

	it('answers 401 to an invalid token and to a disabled user', async () => {
		const s = await setup();
		expect(await s.resolve('jwt.unknown')).toMatchObject({ status: 401 });
		await s.tp.config.auth.disableUser(s.user.id);
		expect(await s.resolve(s.token('a'))).toMatchObject({ status: 401 });
	});

	it('refuses without the option, and stops at once when it is withdrawn', async () => {
		const s = await setup();
		const raw = s.token('a');
		expect((await s.resolve(raw)).kind).toBe('ok');
		await grantPlatformPermissions(s.tp, s.user.id, []);
		expect(await s.resolve(raw)).toMatchObject({ status: 403, code: 'BEARER_NOT_ALLOWED' });
	});

	it('refuses a user in no org', async () => {
		const s = await setup();
		const loner = await seedUser(s.tp, 'loner@selva.test');
		await grantPlatformPermissions(s.tp, loner.id, ['use_mcp']);
		const raw = s.token('a', { userId: loner.id });
		expect(await s.resolve(raw)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
	});

	it('narrows to the kind’s scopes in the first org, without platform permissions', async () => {
		const s = await setup();
		const result = await s.resolve(s.token('a'));
		expect(result.kind).toBe('ok');
		if (result.kind !== 'ok') return;
		expect(result.ctx.actingOrgId).toBe(s.org.id);
		expect(result.ctx.platformPermissions).toEqual([]);
		expect(result.ctx.apiScope).toMatchObject({
			tokenId: '11111111-2222-5333-8444-555555555555',
			source: 'provider'
		});
		expect(result.ctx.apiScope?.scopes.map((sc) => sc.action)).toEqual(['read', 'solve', 'write']);
	});

	it('stays rejected with a valid session cookie on the request', async () => {
		const s = await setup();
		const result = await resolveProviderBearer(
			new Request('https://selva.test/api/v1/me', {
				headers: { Authorization: 'Bearer jwt.unknown', Cookie: 'admin_session=valid' }
			}),
			{
				bearer: fakeBearer(s.tokens).bearer,
				issued: s.issued,
				auth: s.tp.config.auth,
				data: s.tp.config.data
			},
			{ kinds: ['mcp'] }
		);
		expect(result).toMatchObject({ kind: 'rejected', status: 401 });
	});
});
