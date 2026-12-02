import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import { runEnableUserConformance } from '@selvajs/platform/testing';
import { LocalAuthProvider } from '../LocalAuthProvider.js';
import { LocalDataProvider } from '../../data/LocalDataProvider.js';

const TEST_SECRET = 'test-hmac-secret-for-enable-user';

describe('LocalAuthProvider: enableUser, importUser, setEmail', () => {
	let dir: string;

	beforeEach(async () => {
		dir = await fs.mkdtemp(path.join(os.tmpdir(), 'selva-enable-user-'));
	});

	afterEach(async () => {
		await fs.rm(dir, { recursive: true, force: true });
	});

	const newProvider = () =>
		new LocalAuthProvider({
			hmacSecret: TEST_SECRET,
			usersFilePath: path.join(dir, 'auth-users.json')
		});

	let data: LocalDataProvider;

	runEnableUserConformance({
		name: 'LocalAuthProvider',
		createProvider: () => {
			data = LocalDataProvider.fromEnv({ DATA_PATH: dir, SELVA_AT_REST_KEY: 'a'.repeat(64) });
			return { provider: newProvider(), permissions: data.permissions };
		},
		createUser: async (provider) => {
			const email = `enable-${crypto.randomUUID()}@example.com`;
			const user = await provider.passwordAuth!.createUserWithPassword(email, 'pass12345678');
			// The permission store writes into the user's data row, as the hook seeds it.
			await data.ensureUser(SYSTEM_CONTEXT, user.id);
			return {
				userId: user.id,
				signIn: async () => {
					const result = await provider.passwordAuth!.verifyLogin(email, 'pass12345678');
					if (result.kind !== 'success') return false;
					return (await provider.verifyToken(result.sessionToken))?.id === user.id;
				}
			};
		}
	});

	it('importUser keeps the id, the timestamps and the disabled flag, with no password', async () => {
		const users = newProvider().userStore!;
		const id = crypto.randomUUID();

		await users.importUser({
			id,
			email: 'imported@example.com',
			createdAt: '2025-01-02T03:04:05.000Z',
			lastLoginAt: '2026-11-30T08:00:00.000Z',
			disabled: true
		});

		expect(await users.findById(id)).toEqual({
			id,
			email: 'imported@example.com',
			passwordHash: null,
			createdAt: '2025-01-02T03:04:05.000Z',
			lastLoginAt: '2026-11-30T08:00:00.000Z',
			disabled: true
		});
	});

	it('importUser refuses an existing id or address and changes nothing', async () => {
		const users = newProvider().userStore!;
		const existing = await users.createUser('taken@example.com', null);

		await expect(
			users.importUser({
				id: existing.id,
				email: 'other@example.com',
				createdAt: existing.createdAt
			})
		).rejects.toMatchObject({ statusCode: 409 });
		await expect(
			users.importUser({
				id: crypto.randomUUID(),
				email: 'TAKEN@example.com',
				createdAt: existing.createdAt
			})
		).rejects.toMatchObject({ statusCode: 409 });
		expect(await users.listUsers()).toHaveLength(1);
	});

	it('setEmail changes the address unless another user holds it', async () => {
		const users = newProvider().userStore!;
		const a = await users.createUser('a@example.com', null);
		await users.createUser('b@example.com', null);

		await users.setEmail(a.id, 'a.renamed@example.com');
		expect((await users.findById(a.id))?.email).toBe('a.renamed@example.com');

		await expect(users.setEmail(a.id, 'B@example.com')).rejects.toMatchObject({ statusCode: 409 });
		expect((await users.findById(a.id))?.email).toBe('a.renamed@example.com');
		await expect(users.setEmail(crypto.randomUUID(), 'x@example.com')).rejects.toMatchObject({
			statusCode: 404
		});
	});
});
