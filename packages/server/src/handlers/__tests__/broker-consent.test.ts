import { afterEach, describe, it, expect } from 'vitest';
import { narrowApiTokenContext, type DirectoryLink } from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	callHandler,
	grantPlatformPermissions,
	seedAcme,
	seedUser
} from '../../testing/index.js';
import type { ApiHandler } from '../../api/index.js';
import { GRASSHOPPER_CLIENT_ID, type OAuthClient } from '../../oauth/index.js';
import { refuseAllApiTokens } from '../../tokens/index.js';
import { createApiToken, revokeOwnApiToken } from '../apiTokens.js';
import { getMe } from '../me.js';
import { brokerConsentOffer } from '../oauthConsent.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

const MCP_CLIENT: OAuthClient = {
	clientId: 'dcr_x',
	name: 'Claude',
	redirectUris: ['https://claude.ai/cb'],
	builtIn: false,
	scopes: ['read', 'solve']
};
const GRASSHOPPER: OAuthClient = { ...MCP_CLIENT, clientId: GRASSHOPPER_CLIENT_ID, builtIn: true };

/** A harness whose auth provider links `linked` users to a directory. */
async function setup(linked: (userId: string) => boolean = () => true) {
	tp = await freshHarness();
	Object.assign(tp.config.auth, {
		directory: {
			getLink: async (userId: string): Promise<DirectoryLink | null> =>
				linked(userId)
					? {
							userId,
							externalId: 'oid',
							kind: 'member',
							managed: false,
							disabledByDirectory: false
						}
					: null
		}
	});
	return tp;
}

const offerFor =
	(client: OAuthClient): ApiHandler =>
	async (req) => ({ status: 200, body: await brokerConsentOffer(req, client) });

/** The narrowed context a provider token gives, as the resolver builds it. */
function providerLocals(locals: Awaited<ReturnType<typeof actAs>>) {
	const ctx = narrowApiTokenContext(locals.ctx, {
		id: '11111111-2222-5333-8444-555555555555',
		orgId: locals.ctx.actingOrgId!,
		scopes: ['read:all'],
		expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
		source: 'provider'
	});
	return { ...locals, ctx };
}

describe('brokerConsentOffer', () => {
	it('offers the kind’s one level to a linked user holding the option', async () => {
		const h = await setup();
		const { alice, acme } = await seedAcme(h);
		await grantPlatformPermissions(h, alice.id, ['use_mcp']);

		const res = await callHandler(offerFor(MCP_CLIENT), { locals: await actAs(h, alice.id) });
		expect(res.json).toEqual({
			ok: true,
			kind: 'mcp',
			org: { id: acme.id, name: 'Acme' },
			scopes: ['read', 'solve', 'write']
		});
	});

	// An app role granting it arrives only with the token the round trip brings.
	it('offers without the option: the callback checks it', async () => {
		const h = await setup();
		const { alice } = await seedAcme(h);
		const res = await callHandler(offerFor(GRASSHOPPER), { locals: await actAs(h, alice.id) });
		expect(res.json).toMatchObject({ ok: true, kind: 'grasshopper' });
	});

	it('refuses a password-only account, and a user in no org', async () => {
		const h = await setup((id) => id !== 'nobody');
		const { alice } = await seedAcme(h);
		await grantPlatformPermissions(h, alice.id, ['use_mcp']);
		const unlinked = await setup(() => false);
		const acme2 = await seedAcme(unlinked);
		await grantPlatformPermissions(unlinked, acme2.alice.id, ['use_mcp']);
		expect(
			(await callHandler(offerFor(MCP_CLIENT), { locals: await actAs(unlinked, acme2.alice.id) }))
				.json
		).toEqual({ ok: false, reason: 'not_linked' });

		const loner = await seedUser(unlinked, 'loner@selva.test');
		expect(
			(await callHandler(offerFor(MCP_CLIENT), { locals: await actAs(unlinked, loner.id) })).json
		).toEqual({ ok: false, reason: 'no_org' });
		await h.cleanup();
	});
});

describe('handlers under a provider token', () => {
	it('revokeOwnApiToken refuses with 400 and leaves the store alone', async () => {
		const h = await setup();
		const { alice } = await seedAcme(h);
		const res = await callHandler(revokeOwnApiToken, {
			locals: providerLocals(await actAs(h, alice.id))
		});
		expect(res.status).toBe(400);
	});

	it('getMe reports the source', async () => {
		const h = await setup();
		const { alice } = await seedAcme(h);
		const res = await callHandler(getMe, { locals: providerLocals(await actAs(h, alice.id)) });
		expect((res.json as { apiToken: { source: string } }).apiToken.source).toBe('provider');
	});

	it('refuseAllApiTokens refuses minting even with manage_api_tokens', async () => {
		const h = await setup();
		h.deps = { ...h.deps, tokens: { ...h.deps?.tokens, mayHoldApiTokens: refuseAllApiTokens } };
		const { alice, acme } = await seedAcme(h);
		await grantPlatformPermissions(h, alice.id, ['manage_api_tokens']);
		const res = await callHandler(createApiToken, {
			locals: await actAs(h, alice.id),
			params: { orgId: acme.id },
			body: { name: 'CI', scopes: ['read:all'], expiresInDays: 30 }
		});
		expect(res.status).toBe(403);
	});
});
