import { afterEach, describe, expect, it } from 'vitest';
import { SYSTEM_CONTEXT as S, type LinkedDirectoryGroup } from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	callHandler,
	seedAcme,
	seedBigClient,
	seedOrgMember,
	seedProject,
	seedUser
} from '../../testing/index.js';
import {
	createGroup,
	deleteGroup,
	getGroup,
	listGroups,
	setGroupMembers,
	updateGroup
} from '../groups.js';
import { listProjectMembers } from '../projectMembers.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

/** Acme with an owner, an admin (Alice, from `seedAcme`) and a plain member (Bob). */
async function world() {
	tp = await freshHarness();
	const acme = await seedAcme(tp);
	const owner = await seedUser(tp, 'owner@acme.test');
	await seedOrgMember(tp, { orgId: acme.acme.id, userId: owner.id, role: 'owner' });
	return { ...acme, owner };
}

const params = (orgId: string, groupId?: string) => ({ orgId, ...(groupId ? { groupId } : {}) });

async function create(locals: unknown, orgId: string, body: unknown) {
	return callHandler(createGroup, { locals, params: params(orgId), body });
}

describe('group routes', () => {
	it('an admin who owns the project creates a group, lists it and reads it', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.alice.id);

		const res = await create(locals, w.acme.id, {
			name: 'F&E',
			grants: { orgRole: 'member', projects: [{ projectId: w.acmeOrg.id, role: 'editor' }] }
		});
		expect(res.status).toBe(201);
		const id = (res.json as { id: string }).id;

		const list = await callHandler(listGroups, { locals, params: params(w.acme.id) });
		expect(list.json).toMatchObject({
			items: [{ id, name: 'F&E', memberCount: 0, directory: null }]
		});
		const one = await callHandler(getGroup, { locals, params: params(w.acme.id, id) });
		expect(one.json).toMatchObject({ id, members: [] });
		expect(tp!.events.some((e) => e.type === 'group.created')).toBe(true);
	});

	it('a duplicate name in the org is 409', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.owner.id);
		await create(locals, w.acme.id, { name: 'Design' });
		expect((await create(locals, w.acme.id, { name: 'design' })).status).toBe(409);
	});

	it('refuses an API token', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.owner.id);
		const apiScope = {
			tokenId: 't',
			scopes: ['write:all'],
			expiresAt: new Date().toISOString()
		} as unknown as NonNullable<typeof locals.ctx.apiScope>;
		locals.ctx = { ...locals.ctx, apiScope };
		expect((await create(locals, w.acme.id, { name: 'Keys' })).status).toBe(403);
	});

	it('refuses owner in a grant', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.owner.id);
		const res = await create(locals, w.acme.id, {
			name: 'Owners',
			grants: { orgRole: 'owner', projects: [] }
		});
		expect(res.status).toBe(400);
	});

	it('an org admin may not create a group that grants admin', async () => {
		const w = await world();
		const res = await create(await actAs(tp!, w.alice.id), w.acme.id, {
			name: 'Admins',
			grants: { orgRole: 'admin', projects: [] }
		});
		expect(res.status).toBe(403);
	});

	it('an org admin removing an admin grant is 403', async () => {
		const w = await world();
		const made = await create(await actAs(tp!, w.owner.id), w.acme.id, {
			name: 'Admins',
			grants: { orgRole: 'admin', projects: [] }
		});
		const id = (made.json as { id: string }).id;

		const res = await callHandler(updateGroup, {
			locals: await actAs(tp!, w.alice.id),
			method: 'PATCH',
			params: params(w.acme.id, id),
			body: { grants: { orgRole: 'member', projects: [] } }
		});
		expect(res.status).toBe(403);
	});

	it('a grant on a private project the actor can’t manage is 403', async () => {
		const w = await world();
		// Alice owns her private project; the org owner is not on it.
		const res = await create(await actAs(tp!, w.owner.id), w.acme.id, {
			name: 'Sneaky',
			grants: { orgRole: null, projects: [{ projectId: w.alicesPrivate.id, role: 'editor' }] }
		});
		expect(res.status).toBe(403);
	});

	it('a grant on another org’s project is 422', async () => {
		const w = await world();
		const { bigClient } = await seedBigClient(tp!);
		const foreign = await seedProject(tp!, {
			orgId: bigClient.id,
			name: 'Foreign',
			slug: 'foreign',
			ownerId: w.owner.id
		});
		const res = await create(await actAs(tp!, w.owner.id), w.acme.id, {
			name: 'Abroad',
			grants: { orgRole: null, projects: [{ projectId: foreign.id, role: 'viewer' }] }
		});
		expect(res.status).toBe(422);
	});

	it('members must be org members, and get the group’s rows', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.alice.id);
		const made = await create(locals, w.acme.id, {
			name: 'Org project editors',
			grants: { orgRole: null, projects: [{ projectId: w.alicesPrivate.id, role: 'editor' }] }
		});
		const id = (made.json as { id: string }).id;
		const outsider = await seedUser(tp!, 'outsider@acme.test');

		const refused = await callHandler(setGroupMembers, {
			locals,
			method: 'PUT',
			params: params(w.acme.id, id),
			body: { userIds: [outsider.id] }
		});
		expect(refused.status).toBe(400);

		const res = await callHandler(setGroupMembers, {
			locals,
			method: 'PUT',
			params: params(w.acme.id, id),
			body: { userIds: [w.bob.id] }
		});
		expect(res.json).toEqual({ added: [w.bob.id], removed: [] });
		const row = await tp!.config.data.projects.getProjectMember(S, w.alicesPrivate.id, w.bob.id);
		expect(row?.role).toBe('editor');

		const list = await callHandler(listProjectMembers, {
			locals,
			params: { id: w.alicesPrivate.id }
		});
		const bobRow = (list.json as { items: { userId: string; managed?: unknown }[] }).items.find(
			(m) => m.userId === w.bob.id
		);
		expect(bobRow?.managed).toEqual({
			baseline: null,
			sources: [{ kind: 'group', id: `group:${id}`, label: 'Org project editors', role: 'editor' }]
		});
	});

	it('a grants change reconciles every member; deleting the group takes the rows back', async () => {
		const w = await world();
		const locals = await actAs(tp!, w.alice.id);
		const made = await create(locals, w.acme.id, { name: 'Team' });
		const id = (made.json as { id: string }).id;
		await callHandler(setGroupMembers, {
			locals,
			method: 'PUT',
			params: params(w.acme.id, id),
			body: { userIds: [w.bob.id] }
		});

		await callHandler(updateGroup, {
			locals,
			method: 'PATCH',
			params: params(w.acme.id, id),
			body: {
				grants: { orgRole: null, projects: [{ projectId: w.alicesPrivate.id, role: 'viewer' }] }
			}
		});
		expect(
			(await tp!.config.data.projects.getProjectMember(S, w.alicesPrivate.id, w.bob.id))?.role
		).toBe('viewer');

		const res = await callHandler(deleteGroup, {
			locals,
			method: 'DELETE',
			params: params(w.acme.id, id)
		});
		expect(res.status).toBe(204);
		expect(
			await tp!.config.data.projects.getProjectMember(S, w.alicesPrivate.id, w.bob.id)
		).toBeNull();
	});

	it('a group of another org reads as 404', async () => {
		const w = await world();
		const { bigClient } = await seedBigClient(tp!);
		const id = crypto.randomUUID();
		const now = new Date().toISOString();
		await tp!.config.data.groups!.createGroup(S, {
			id,
			orgId: bigClient.id,
			name: 'Theirs',
			directory: null,
			grants: { orgRole: null, projects: [] },
			createdAt: now,
			createdBy: 'system',
			updatedAt: now,
			updatedBy: 'system'
		});

		const res = await callHandler(getGroup, {
			locals: await actAs(tp!, w.owner.id),
			params: params(w.acme.id, id)
		});
		expect(res.status).toBe(404);
	});

	it('a directory link needs a group the instance linked, and its members can’t be edited', async () => {
		const w = await world();
		const linked: LinkedDirectoryGroup = {
			externalId: 'ext-1',
			displayName: 'SELVA Users',
			nameSyncedAt: '',
			linkedAt: '',
			linkedBy: ''
		};
		tp!.config.auth = Object.assign(Object.create(tp!.config.auth), {
			directory: { id: 'fake', listLinkedGroups: async () => [linked] }
		});
		const locals = await actAs(tp!, w.owner.id);

		expect(
			(await create(locals, w.acme.id, { name: 'Bad link', directory: { externalId: 'nope' } }))
				.status
		).toBe(422);
		const made = await create(locals, w.acme.id, {
			name: 'Access',
			directory: { externalId: 'ext-1' }
		});
		expect(made.status).toBe(201);
		const id = (made.json as { id: string }).id;

		const res = await callHandler(setGroupMembers, {
			locals,
			method: 'PUT',
			params: params(w.acme.id, id),
			body: { userIds: [] }
		});
		expect(res.status).toBe(409);
		expect(res.json).toMatchObject({ code: 'DIRECTORY_GROUP' });
	});
});
