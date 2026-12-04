import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocalAuthUserStore } from '@selvajs/local-provider/auth';
import { EntraConfigStore, EntraLinkStore, importHeaderAllowlist } from '../migrate.js';
import { FakeEntra, TENANT, newProvider, signIn, tempDataPath } from './fake-entra.js';

let dataPath: string;

beforeEach(async () => {
	dataPath = await tempDataPath();
});

afterEach(async () => {
	await fs.rm(dataPath, { recursive: true, force: true });
});

const ALICE = {
	id: crypto.randomUUID(),
	upn: 'alice@tenant.example.test',
	email: 'alice@example.test',
	createdAt: '2025-01-01T00:00:00.000Z',
	lastLoginAt: '2025-06-01T00:00:00.000Z',
	claimedByUpn: 'Alice.Claimed@tenant.example.test'
};

async function writeAllowlist(users: unknown[]): Promise<string> {
	const file = path.join(dataPath, 'header-allowlist.json');
	await fs.writeFile(file, JSON.stringify({ users }));
	return file;
}

/** Fresh stores on every call, as each CLI run reads the files anew. */
function deps() {
	return {
		users: createLocalAuthUserStore(path.join(dataPath, 'auth-users.json')),
		links: new EntraLinkStore(path.join(dataPath, 'entra-links.json'), TENANT),
		config: new EntraConfigStore(path.join(dataPath, 'entra-config.json'))
	};
}

describe('importHeaderAllowlist', () => {
	it('keeps the id, the dates and no password, and leaves a pending match', async () => {
		const file = await writeAllowlist([ALICE]);
		const before = await fs.readFile(file, 'utf-8');
		const d = deps();

		const result = await importHeaderAllowlist(d, file);

		expect(result).toEqual({ imported: [ALICE.id], alreadyPresent: [], conflicts: [] });
		const user = await d.users.findById(ALICE.id);
		expect(user).toMatchObject({
			email: ALICE.email,
			passwordHash: null,
			createdAt: ALICE.createdAt,
			lastLoginAt: ALICE.lastLoginAt
		});
		expect((await d.links.pendingByUpn('alice.claimed@tenant.example.test'))?.userId).toBe(
			ALICE.id
		);
		expect(await d.config.lastImport()).toMatchObject({ imported: 1, conflicts: [] });
		expect(await fs.readFile(file, 'utf-8')).toBe(before);
	});

	it('reports everything as already present on a second run', async () => {
		const file = await writeAllowlist([ALICE]);
		await importHeaderAllowlist(deps(), file);

		const again = await importHeaderAllowlist(deps(), file);

		expect(again).toEqual({ imported: [], alreadyPresent: [ALICE.id], conflicts: [] });
	});

	it('lists a taken address and an entry without any name as conflicts', async () => {
		const d = deps();
		await d.users.createUser('taken@example.test', 'password-1');
		const taken = { id: crypto.randomUUID(), upn: 'taken@example.test', createdAt: '' };
		const nameless = { id: crypto.randomUUID(), upn: '', createdAt: '' };
		const file = await writeAllowlist([taken, nameless]);

		const result = await importHeaderAllowlist(d, file);

		expect(result.imported).toEqual([]);
		expect(result.conflicts).toEqual([
			{ userId: taken.id, reason: 'email_taken' },
			{ userId: nameless.id, reason: 'no_identifier' }
		]);
		expect(await d.users.findById(taken.id)).toBeNull();
		expect((await d.config.lastImport())?.conflicts).toHaveLength(2);
	});

	it('imports a disabled entry disabled', async () => {
		const bob = { id: crypto.randomUUID(), upn: 'bob@tenant.example.test', disabled: true };
		const d = deps();

		await importHeaderAllowlist(d, await writeAllowlist([bob]));

		expect((await d.users.findById(bob.id))?.disabled).toBe(true);
	});

	it('the first Entra sign-in of an imported user lands on the imported id', async () => {
		const plain = { ...ALICE, claimedByUpn: undefined };
		await importHeaderAllowlist(deps(), await writeAllowlist([plain]));

		const fake = new FakeEntra();
		const provider = newProvider(fake, dataPath);
		const account = fake.addUser({
			externalId: crypto.randomUUID(),
			displayName: 'Alice',
			username: ALICE.upn,
			acct: 0
		});

		expect((await signIn(provider, fake, account.externalId))!.user.id).toBe(ALICE.id);
	});

	it('refuses a missing allowlist', async () => {
		await expect(
			importHeaderAllowlist(deps(), path.join(dataPath, 'header-allowlist.json'))
		).rejects.toThrow(/No allowlist/);
	});
});
