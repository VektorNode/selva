import { describe, it, expect, afterEach, vi } from 'vitest';
import type { BearerClientKind, IBearerAuth, VerifiedBearer } from '@selvajs/platform';
import {
	freshProviders,
	seedAcme,
	grantPlatformPermissions,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { getBootHealth } from '#lib/server/bootHealth.server.js';
import { issuedTokenList } from '#lib/server/oauth/server.js';
import { handle } from '../hooks.server';
import { hookEvent, mintApiKey, reached } from './hook-requests';

// The hook skips its CSRF check under the dev server, which is what vitest runs as.
vi.mock('$app/env', async (importOriginal) => ({
	...(await importOriginal<typeof import('$app/env')>()),
	dev: false
}));

let tp: TestProviders | null = null;

afterEach(async () => {
	// The first request kicks the boot health check; let it finish before its providers go.
	await getBootHealth();
	await tp?.cleanup();
	tp = null;
});

let uti = 0;

/** An auth provider with `bearer`: tokens are `ms.<n>`, verified from a map. */
async function seeded() {
	tp = await freshProviders();
	const cast = await seedAcme(tp);
	await grantPlatformPermissions(tp, cast.alice.id, ['use_mcp', 'use_grasshopper']);
	const verified = new Map<string, VerifiedBearer>();
	const bearer = {
		id: 'entra',
		claims: (t: string) => t.startsWith('ms.'),
		verify: async (t: string) => {
			const value = verified.get(t);
			return value ? { ok: true, value } : { ok: false, reason: 'invalid' };
		}
	} as unknown as IBearerAuth;
	Object.assign(tp.config.auth, { bearer });

	/** A token Microsoft would issue, noted as Selva's broker notes it unless `noted` is null. */
	function token(kind: BearerClientKind, noted: BearerClientKind | null = kind) {
		const raw = `ms.${++uti}`;
		const value: VerifiedBearer = {
			userId: cast.alice.id,
			kinds: [kind],
			tokenId: `entra:${uti}`,
			expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
			roles: []
		};
		verified.set(raw, value);
		if (noted) {
			issuedTokenList().remember(value.tokenId, {
				kind: noted,
				clientId: 'dcr_x',
				userId: cast.alice.id,
				connectionId: '11111111-2222-5333-8444-555555555555',
				expiresAt: Date.now() + 3_600_000
			});
		}
		return raw;
	}
	return { ...cast, token };
}

function withBearer(
	path: string,
	raw: string,
	init: { method?: string; headers?: Record<string, string>; body?: BodyInit } = {}
) {
	return hookEvent(path, {
		...init,
		headers: { authorization: `Bearer ${raw}`, ...init.headers }
	});
}

describe('a provider token in the hook', () => {
	it('on /api/v1 narrows the context to the kind’s scopes', async () => {
		const { token, acme } = await seeded();
		const resolve = reached();
		const event = withBearer('/api/v1/projects', token('mcp'));

		const res = await handle({ event, resolve });

		expect(res.status).toBe(200);
		expect(event.locals.ctx?.actingOrgId).toBe(acme.id);
		expect(event.locals.ctx?.apiScope).toMatchObject({ source: 'provider' });
		expect(event.locals.ctx?.platformPermissions).toEqual([]);
	});

	it('is refused outside /api/v1 and /mcp', async () => {
		const { token } = await seeded();
		const resolve = reached();
		const res = await handle({ event: withBearer('/library', token('mcp')), resolve });
		expect(res.status).toBe(403);
		expect(resolve).not.toHaveBeenCalled();
	});

	it('a Grasshopper token on /mcp gets insufficient_scope with the resource metadata', async () => {
		const { token } = await seeded();
		const res = await handle({
			event: withBearer('/mcp', token('grasshopper'), { method: 'POST' }),
			resolve: reached()
		});
		expect(res.status).toBe(403);
		const challenge = res.headers.get('www-authenticate') ?? '';
		expect(challenge).toContain('error="insufficient_scope"');
		expect(challenge).toContain('resource_metadata=');
	});

	it('an invalid token on /mcp gets 401 with the resource metadata', async () => {
		await seeded();
		const res = await handle({
			event: withBearer('/mcp', 'ms.unknown', { method: 'POST' }),
			resolve: reached()
		});
		expect(res.status).toBe(401);
		const challenge = res.headers.get('www-authenticate') ?? '';
		expect(challenge).toContain('error="invalid_token"');
		expect(challenge).toContain('resource_metadata=');
	});

	it('a valid MCP token on /mcp reaches the route', async () => {
		const { token } = await seeded();
		const resolve = reached();
		await handle({ event: withBearer('/mcp', token('mcp'), { method: 'POST' }), resolve });
		expect(resolve).toHaveBeenCalled();
	});

	it('a token the list doesn’t know (a restart) gets 401; a renewed one passes', async () => {
		const { token } = await seeded();
		const forgotten = await handle({
			event: withBearer('/api/v1/projects', token('mcp', null)),
			resolve: reached()
		});
		expect(forgotten.status).toBe(401);
		expect(forgotten.headers.get('www-authenticate')).toBe('Bearer error="invalid_token"');

		const renewed = await handle({
			event: withBearer('/api/v1/projects', token('mcp')),
			resolve: reached()
		});
		expect(renewed.status).toBe(200);
	});

	it('a selva_ key is refused with 403 while the provider issues tokens', async () => {
		const { alice, acme } = await seeded();
		const { raw } = await mintApiKey(tp!, alice.id, acme.id);
		const resolve = reached();
		const res = await handle({ event: withBearer('/api/v1/projects', raw), resolve });
		expect(res.status).toBe(403);
		expect(((await res.json()) as { code: string }).code).toBe('API_TOKEN_HOLDER_REFUSED');
		expect(resolve).not.toHaveBeenCalled();
	});
});

describe('the cross-site check with a provider token', () => {
	const multipart = { 'content-type': 'multipart/form-data; boundary=x' };

	it('lets a multipart upload with no Origin through, and still refuses another bearer', async () => {
		const { token } = await seeded();
		const upload = await handle({
			event: withBearer('/api/v1/definitions', token('grasshopper'), {
				method: 'POST',
				headers: multipart,
				body: '--x--'
			}),
			resolve: reached()
		});
		expect(upload.status).toBe(200);

		const other = await handle({
			event: withBearer('/api/v1/definitions', 'eyJ.other.token', {
				method: 'POST',
				headers: multipart,
				body: '--x--'
			}),
			resolve: reached()
		});
		expect(other.status).toBe(403);
		expect(await other.text()).toContain('Cross-site');
	});
});
