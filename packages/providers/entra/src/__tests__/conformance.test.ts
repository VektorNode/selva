import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterEach, beforeEach, describe } from 'vitest';
import {
	runAuthProviderConformance,
	runDirectoryConformance,
	runEnableUserConformance,
	runOAuthAuthConformance,
	runProvisioningConformance
} from '@selvajs/platform/testing';
import type { EntraAuthProvider } from '../EntraAuthProvider.js';
import { DIRECTORY_SCOPES, FakeEntra, newProvider, signIn, tempDataPath } from './fake-entra.js';

const ADMIN_EMAIL = 'password-admin@example.test';
const ADMIN_PASSWORD = 'password-admin-password';

let dataPath: string;

beforeEach(async () => {
	dataPath = await tempDataPath();
});

afterEach(async () => {
	await fs.rm(dataPath, { recursive: true, force: true });
});

/** A member account in the fake tenant, signed in once so Selva knows them. */
async function seedMember(provider: EntraAuthProvider, fake: FakeEntra): Promise<string> {
	const oid = crypto.randomUUID();
	fake.addUser({
		externalId: oid,
		displayName: `Member ${oid.slice(0, 6)}`,
		username: `member-${oid.slice(0, 6)}@tenant.example.test`,
		acct: 0
	});
	const result = await signIn(provider, fake, oid);
	if (!result) throw new Error('fake sign-in failed');
	return result.user.id;
}

runAuthProviderConformance({
	name: 'EntraAuthProvider (password side)',
	createProvider: async () => {
		const provider = newProvider(new FakeEntra(), dataPath);
		const existing = await provider.passwordAuth.verifyLogin(ADMIN_EMAIL, ADMIN_PASSWORD);
		if (existing.kind !== 'success') {
			await provider.passwordAuth.createUserWithPassword(ADMIN_EMAIL, ADMIN_PASSWORD);
		}
		return { provider, adminEmail: ADMIN_EMAIL, adminPassword: ADMIN_PASSWORD };
	},
	userManagement: true,
	disabledSessionWindowMs: 0
});

runEnableUserConformance({
	name: 'EntraAuthProvider',
	createProvider: () => ({ provider: newProvider(new FakeEntra(), dataPath) }),
	createUser: async (provider) => {
		const email = `enable-${crypto.randomUUID()}@example.test`;
		const user = await provider.passwordAuth!.createUserWithPassword(email, 'pass12345678');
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

runOAuthAuthConformance({
	name: 'EntraAuthProvider',
	createAdapter: () => ({ oauth: newProvider(new FakeEntra(), dataPath).oauth })
});

describe('EntraAuthProvider directory and provisioning', () => {
	runDirectoryConformance({
		name: 'EntraDirectory',
		createFixture: () => {
			const fake = new FakeEntra();
			const provider = newProvider(fake, dataPath);
			const actorOid = new Map<string, string>();
			return {
				directory: provider.directory,
				addUser: (user) => fake.addUser({ ...user, acct: 0 }),
				addGroup: (group) => fake.addGroup(group),
				renameGroup: (externalId, displayName) => {
					fake.groups.get(externalId)!.displayName = displayName;
				},
				failMemberRead: (externalId) => fake.failingMemberReads.add(externalId),
				seedActor: async () => {
					const userId = await seedMember(provider, fake);
					actorOid.set(userId, (await provider.linkStore.byUserId(userId))!.oid);
					return userId;
				},
				grantDirectoryToken: async (actorId) => {
					await signIn(provider, fake, actorOid.get(actorId)!, { extraScopes: DIRECTORY_SCOPES });
				},
				signIn: async (externalId) => {
					const result = await signIn(provider, fake, externalId);
					if (!result) throw new Error('fake sign-in failed');
					return result.user.id;
				},
				seedPending: async (username) => {
					const user = await provider.userStore.importUser({
						id: crypto.randomUUID(),
						email: username,
						createdAt: new Date().toISOString()
					});
					await provider.linkStore.addPending({
						userId: user.id,
						upn: username,
						createdAt: new Date().toISOString()
					});
					return user.id;
				},
				deleteUser: async (userId) => {
					await provider.deleteUser(userId);
				},
				storedText: async () => {
					const names = await fs.readdir(dataPath);
					const texts = await Promise.all(
						names.map((n) => fs.readFile(path.join(dataPath, n), 'utf-8'))
					);
					return texts.join('\n');
				}
			};
		}
	});

	runProvisioningConformance({
		name: 'EntraProvisioning',
		providerId: 'entra',
		defaultMappings: [
			{ appRole: 'Selva.Admin', permission: 'instance_admin' },
			{ appRole: 'Selva.McpUser', permission: 'use_mcp' },
			{ appRole: 'Selva.GrasshopperUser', permission: 'use_grasshopper' }
		],
		createFixture: () => {
			const fake = new FakeEntra();
			const provider = newProvider(fake, dataPath);
			return {
				provisioning: provider.provisioning,
				seedUser: () => seedMember(provider, fake),
				setRoles: (userId, roles) => provider.linkStore.update(userId, { roles: [...roles] }),
				setRoleMappings: (mappings) => provider.configStore.setRoleMappings(mappings)
			};
		}
	});
});
