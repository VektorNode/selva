import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { SYSTEM_CONTEXT as S } from '@selvajs/platform';
import { LocalDataProvider } from '../LocalDataProvider.js';

describe('LocalDataProvider: groups and provenance follow the org', () => {
	let dir: string;

	beforeEach(async () => {
		dir = await fs.mkdtemp(path.join(os.tmpdir(), 'selva-group-cascade-'));
	});

	afterEach(async () => {
		await fs.rm(dir, { recursive: true, force: true });
	});

	const newProvider = () =>
		LocalDataProvider.fromEnv({ DATA_PATH: dir, SELVA_AT_REST_KEY: 'a'.repeat(64) });

	async function seedOrg(data: LocalDataProvider, ownerId: string): Promise<string> {
		const now = new Date().toISOString();
		const orgId = crypto.randomUUID();
		await data.orgs.createOrg(S, {
			id: orgId,
			name: `Org ${orgId.slice(0, 6)}`,
			slug: `org-${orgId.slice(0, 6)}`,
			ownerId,
			createdBy: ownerId,
			updatedBy: ownerId,
			createdAt: now,
			updatedAt: now,
			deletedAt: null
		});
		const groupId = crypto.randomUUID();
		await data.groups.createGroup(S, {
			id: groupId,
			orgId,
			name: 'Team',
			directory: null,
			grants: { orgRole: 'member', projects: [] },
			createdAt: now,
			createdBy: ownerId,
			updatedAt: now,
			updatedBy: ownerId
		});
		await data.provenance.put(S, {
			userId: ownerId,
			target: { kind: 'org', orgId },
			baseline: 'owner',
			sources: [{ source: { kind: 'group', groupId }, role: 'member' }],
			updatedAt: now
		});
		return orgId;
	}

	it('deleteOrg removes the org’s groups and records, and leaves other orgs alone', async () => {
		const data = newProvider();
		const owner = crypto.randomUUID();
		const doomed = await seedOrg(data, owner);
		const kept = await seedOrg(data, owner);

		await data.orgs.deleteOrg(S, doomed);

		expect((await data.groups.listGroups(S, doomed)).items).toEqual([]);
		expect(await data.provenance.listForOrg(S, doomed)).toEqual([]);
		expect((await data.groups.listGroups(S, kept)).items).toHaveLength(1);
		expect(await data.provenance.listForOrg(S, kept)).toHaveLength(1);
	});

	it('writes both files under DATA_PATH', async () => {
		await seedOrg(newProvider(), crypto.randomUUID());

		const groups = JSON.parse(await fs.readFile(path.join(dir, 'groups.json'), 'utf-8'));
		const records = JSON.parse(await fs.readFile(path.join(dir, 'provenance.json'), 'utf-8'));
		expect(groups).toMatchObject({ version: 1, groups: [{ name: 'Team', members: [] }] });
		expect(records).toMatchObject({ version: 1, records: [{ baseline: 'owner' }] });
	});
});
