import { afterEach, describe, expect, it } from 'vitest';
import { SYSTEM_CONTEXT, definitionPaths, orgPaths } from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import { deleteOrgWithBlobs, deleteProjectWithBlobs } from '../delete-with-blobs.js';
import { seedAcme, seedDefinition, seedUser, silentLog } from '../../testing/index.js';
import { reconcileProvisionedAccess, type ReconcileDeps } from '../../provisioning/index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

const stores = (h: HandlerHarness) => ({
	orgs: h.config.data.orgs,
	projects: h.config.data.projects,
	definitions: h.config.data.definitions,
	storage: h.config.storage
});

async function seedBlob(
	h: HandlerHarness,
	projectId: string,
	ownerId: string,
	status?: 'archived' | 'pending'
): Promise<string> {
	const { record } = await seedDefinition(h, { projectId, ownerId, displayName: 'D' });
	if (status) await h.config.data.definitions.update(SYSTEM_CONTEXT, record.guid, { status });
	const path = definitionPaths.version(record.guid, 1, 'gh');
	await h.config.storage.put(path, new Uint8Array([1]));
	return path;
}

describe('deleteProjectWithBlobs', () => {
	it('wipes the blobs of every definition in the project and no other', async () => {
		tp = await freshHarness();
		const { alice, alicesPrivate, acmeOrg } = await seedAcme(tp);
		const doomed = await seedBlob(tp, alicesPrivate.id, alice.id);
		const kept = await seedBlob(tp, acmeOrg.id, alice.id);

		await deleteProjectWithBlobs(stores(tp), SYSTEM_CONTEXT, alicesPrivate.id);

		expect(await tp.config.storage.get(doomed)).toBeNull();
		expect(await tp.config.storage.get(kept)).not.toBeNull();
	});

	// Both are hidden from a default listing, so a lookup without the flags would skip them.
	it('wipes the blobs of archived and pending definitions too', async () => {
		tp = await freshHarness();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const archived = await seedBlob(tp, alicesPrivate.id, alice.id, 'archived');
		const pending = await seedBlob(tp, alicesPrivate.id, alice.id, 'pending');

		await deleteProjectWithBlobs(stores(tp), SYSTEM_CONTEXT, alicesPrivate.id);

		expect(await tp.config.storage.get(archived)).toBeNull();
		expect(await tp.config.storage.get(pending)).toBeNull();
	});

	it('leaves blobs alone when the delete is refused', async () => {
		tp = await freshHarness();
		const { alice, alicesPrivate } = await seedAcme(tp);
		const path = await seedBlob(tp, alicesPrivate.id, alice.id);
		const failing = {
			...stores(tp),
			projects: {
				...tp.config.data.projects,
				deleteProject: async () => {
					throw new Error('refused');
				}
			}
		};

		await expect(deleteProjectWithBlobs(failing, SYSTEM_CONTEXT, alicesPrivate.id)).rejects.toThrow(
			'refused'
		);

		expect(await tp.config.storage.get(path)).not.toBeNull();
	});
});

describe('deleteOrgWithBlobs', () => {
	it('wipes branding and every project blob', async () => {
		tp = await freshHarness();
		const { acme, alice, alicesPrivate } = await seedAcme(tp);
		const definition = await seedBlob(tp, alicesPrivate.id, alice.id);
		const logo = orgPaths.asset(acme.id, 'logo');
		await tp.config.storage.put(logo, new Uint8Array([1]), 'text/plain');

		await deleteOrgWithBlobs(stores(tp), SYSTEM_CONTEXT, acme.id);

		expect(await tp.config.storage.get(logo)).toBeNull();
		expect(await tp.config.storage.get(definition)).toBeNull();
	});
});

describe('deleteProjectWithBlobs: group grants and provenance', () => {
	it('drops the project’s records and group grants, then the implied org row', async () => {
		tp = await freshHarness();
		const { acme, alicesPrivate } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		const { auth, data, events } = tp.config;
		const provisioning: ReconcileDeps = {
			auth,
			orgs: data.orgs,
			projects: data.projects,
			permissions: data.permissions,
			groups: data.groups,
			provenance: data.provenance,
			events: events!,
			log: silentLog
		};
		const now = new Date().toISOString();
		const groupId = crypto.randomUUID();
		await data.groups!.createGroup(SYSTEM_CONTEXT, {
			id: groupId,
			orgId: acme.id,
			name: 'Team',
			directory: null,
			grants: { orgRole: null, projects: [{ projectId: alicesPrivate.id, role: 'viewer' }] },
			createdAt: now,
			createdBy: 'system',
			updatedAt: now,
			updatedBy: 'system'
		});
		await data.groups!.setMembers(SYSTEM_CONTEXT, groupId, [carol.id]);
		await reconcileProvisionedAccess(provisioning, carol.id);
		expect(await data.orgs.getOrgMember(SYSTEM_CONTEXT, acme.id, carol.id)).not.toBeNull();

		await deleteProjectWithBlobs({ ...stores(tp), provisioning }, SYSTEM_CONTEXT, alicesPrivate.id);

		expect((await data.groups!.getGroup(SYSTEM_CONTEXT, groupId))?.grants.projects).toEqual([]);
		expect(await data.provenance!.listForProject(SYSTEM_CONTEXT, alicesPrivate.id)).toEqual([]);
		expect(await data.orgs.getOrgMember(SYSTEM_CONTEXT, acme.id, carol.id)).toBeNull();
	});
});
