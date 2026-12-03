import * as fs from 'node:fs/promises';
import { afterEach, beforeEach } from 'vitest';
import { SignJWT } from 'jose';
import { runBearerAuthConformance } from '@selvajs/platform/testing';
import { CLOCK_SKEW_SECONDS } from '../oidc.js';
import {
	CLIENT,
	FakeEntra,
	REDIRECT,
	apiTokenClaims,
	newProvider,
	signApiToken,
	signIn,
	tempDataPath
} from './fake-entra.js';

let dataPath: string;

beforeEach(async () => {
	dataPath = await tempDataPath();
});

afterEach(async () => {
	await fs.rm(dataPath, { recursive: true, force: true });
});

const SCOPE = { mcp: 'Selva.Mcp', grasshopper: 'Selva.Grasshopper' } as const;
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

runBearerAuthConformance({
	name: 'EntraBearerAuth',
	createFixture: () => {
		const fake = new FakeEntra();
		const provider = newProvider(fake, dataPath);
		return {
			bearer: provider.bearer,
			redirectUri: REDIRECT,
			kindScope: { mcp: `${CLIENT}/Selva.Mcp`, grasshopper: `${CLIENT}/Selva.Grasshopper` },
			directoryScope: 'https://graph.microsoft.com/User.Read',
			clockSkewSeconds: CLOCK_SKEW_SECONDS,
			async seedLinkedUser() {
				const oid = crypto.randomUUID();
				fake.addUser({
					externalId: oid,
					displayName: 'Member',
					username: `m-${oid.slice(0, 6)}@tenant.example.test`,
					acct: 0
				});
				const result = await signIn(provider, fake, oid);
				if (!result) throw new Error('fake sign-in failed');
				return { userId: result.user.id, subject: oid };
			},
			unlinkedSubject: () => crypto.randomUUID(),
			token(subject, opts = {}) {
				const scp = [...(opts.kinds ?? ['mcp']).map((k) => SCOPE[k]), ...(opts.extraScopes ?? [])];
				const claims = apiTokenClaims(subject, scp.join(' '), opts.roles ?? undefined);
				return signApiToken(claims, { expiresIn: opts.expiresIn });
			},
			async invalidTokens(subject) {
				const good = apiTokenClaims(subject, 'Selva.Mcp');
				const now = Math.floor(Date.now() / 1000);
				const sign = (patch: Record<string, unknown>) => signApiToken({ ...good, ...patch });
				return {
					hs256: await new SignJWT(good)
						.setProtectedHeader({ alg: 'HS256', kid: 'fake-key' })
						.setExpirationTime(now + 3600)
						.sign(new TextEncoder().encode('a-shared-secret-of-sufficient-length')),
					alg_none: `${b64({ alg: 'none', kid: 'fake-key' })}.${b64({ ...good, exp: now + 3600 })}.x`,
					nonce_header: await signApiToken(good, { header: { nonce: 'graph-nonce' } }),
					bad_signature: await signApiToken(good, { key: 'other' }),
					other_issuer: await sign({ iss: 'https://login.microsoftonline.com/other/v2.0' }),
					other_tenant: await sign({ tid: 'other-tenant' }),
					version_1: await sign({ ver: '1.0' }),
					other_audience: await sign({ aud: 'another-app' }),
					other_azp: await sign({ azp: 'another-app' }),
					public_client: await sign({ azpacr: '0' }),
					no_scp: await sign({ scp: undefined }),
					graph_only: await sign({ scp: 'User.Read GroupMember.ReadBasic.All' })
				};
			},
			idp: {
				code: (subject) => fake.issueApiCode(subject),
				refreshToken: (subject) => fake.issueRefreshToken(subject),
				failNext: (...statuses) => fake.failTokenCalls.push(...statuses),
				refuseNext: () => {
					fake.refuseNextApiToken = true;
				},
				omitRefreshToken: () => {
					fake.omitRefreshToken = true;
				},
				scopeOnly: (scope) => {
					fake.apiScp = scope;
				},
				failDirectoryToken: () => {
					fake.failGraphToken = true;
				},
				tokenRequests: () => fake.tokenRequests.length
			},
			async groupReadReady(userId) {
				return (await provider.directory.memberOf(userId, ['any-group'])).ok;
			}
		};
	}
});
