import { afterEach, describe, expect, it } from 'vitest';
import { SYSTEM_CONTEXT as S, type GroupGrants } from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	callHandler,
	seedAcme,
	seedOrgMember,
	seedUser,
	silentLog
} from '../../testing/index.js';
import {
	addProjectMember,
	reclaimProject,
	removeOrgMember,
	removeProjectMember,
	updateOrgMember,
	updateProjectMemberRole
} from '../../handlers/index.js';
import { reconcileProvisionedAccess, type ReconcileDeps } from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

function depsFor(h: HandlerHarness): ReconcileDeps {
	const { auth, data, events } = h.config;
	return {
		auth,
		orgs: data.orgs,
		projects: data.projects,
		permissions: data.permissions,
		groups: data.groups,
		provenance: data.provenance,
		events: events!,
		log: silentLog
	};
}

async function seedGroup(
	h: HandlerHarness,
	orgId: string,
	name: string,
	grants: Partial<GroupGrants>,
	members: string[]
): Promise<string> {
	const now = new Date().toISOString();
	const id = crypto.randomUUID();
	await h.config.data.groups!.createGroup(S, {
		id,
		orgId,
		name,
		directory: null,
		grants: { orgRole: null, projects: [], ...grants },
		createdAt: now,
		createdBy: 'system',
		updatedAt: now,
		updatedBy: 'system'
	});
	await h.config.data.groups!.setMembers(S, id, members);
	await Promise.all(members.map((m) => reconcileProvisionedAccess(depsFor(h), m)));
	return id;
}

/** Acme with an owner who acts, and Carol, whom group F&E puts on the org project as editor. */
async function managedWorld() {
	tp = await freshHarness();
	const acme = await seedAcme(tp);
	const owner = await seedUser(tp, 'owner@acme.test');
	await seedOrgMember(tp, { orgId: acme.acme.id, userId: owner.id, role: 'owner' });
	const carol = await seedUser(tp, 'carol@acme.test');
	const groupId = await seedGroup(
		tp,
		acme.acme.id,
		'F&E',
		{ projects: [{ projectId: acme.acmeOrg.id, role: 'editor' }] },
		[carol.id]
	);
	return { ...acme, owner, carol, groupId };
}

const projectRole = async (h: HandlerHarness, projectId: string, userId: string) =>
	(await h.config.data.projects.getProjectMember(S, projectId, userId))?.role ?? null;

describe('hand edits of managed rows through the handlers', () => {
	it('removing a managed project row is 409 MANAGED_MEMBERSHIP naming the group', async () => {
		const w = await managedWorld();

		const res = await callHandler(removeProjectMember, {
			locals: await actAs(tp!, w.alice.id),
			method: 'DELETE',
			params: { id: w.acmeOrg.id, userId: w.carol.id }
		});

		expect(res.status).toBe(409);
		expect(res.json).toMatchObject({
			code: 'MANAGED_MEMBERSHIP',
			message: 'Granted by group F&E. Change the group to remove it.',
			details: { sources: `group:${w.groupId}` }
		});
		expect(await projectRole(tp!, w.acmeOrg.id, w.carol.id)).toBe('editor');
	});

	it('removing a managed org row is 409 MANAGED_MEMBERSHIP', async () => {
		const w = await managedWorld();

		const res = await callHandler(removeOrgMember, {
			locals: await actAs(tp!, w.owner.id),
			method: 'DELETE',
			params: { orgId: w.acme.id, userId: w.carol.id }
		});

		expect(res.status).toBe(409);
		expect(res.json).toMatchObject({ code: 'MANAGED_MEMBERSHIP' });
	});

	it('a role change below the group’s role answers 200 with the role the row keeps', async () => {
		const w = await managedWorld();

		const res = await callHandler(updateProjectMemberRole, {
			locals: await actAs(tp!, w.alice.id),
			method: 'PATCH',
			params: { id: w.acmeOrg.id, userId: w.carol.id },
			body: { role: 'viewer' }
		});

		expect(res.status).toBe(200);
		expect(res.json).toEqual({ role: 'editor' });
		const record = await tp!.config.data.provenance!.get(S, w.carol.id, {
			kind: 'project',
			projectId: w.acmeOrg.id,
			orgId: w.acme.id
		});
		expect(record?.baseline).toBe('viewer');
	});

	it('an add on a managed row is a role change that answers with the effective role', async () => {
		const w = await managedWorld();

		const res = await callHandler(addProjectMember, {
			locals: await actAs(tp!, w.alice.id),
			params: { id: w.acmeOrg.id },
			body: { userId: w.carol.id, role: 'viewer' }
		});

		expect(res.status).toBe(201);
		expect(res.json).toMatchObject({ role: 'editor' });
	});

	it('an org role change on a managed row sets the baseline', async () => {
		const w = await managedWorld();

		const res = await callHandler(updateOrgMember, {
			locals: await actAs(tp!, w.owner.id),
			method: 'PATCH',
			params: { orgId: w.acme.id, userId: w.carol.id },
			body: { role: 'admin' }
		});

		expect(res.status).toBe(204);
		expect((await tp!.config.data.orgs.getOrgMember(S, w.acme.id, w.carol.id))?.role).toBe('admin');
		const record = await tp!.config.data.provenance!.get(S, w.carol.id, {
			kind: 'org',
			orgId: w.acme.id
		});
		expect(record?.baseline).toBe('admin');
	});

	it('reclaim on a managed row makes the actor owner', async () => {
		tp = await freshHarness();
		const { acme, alicesPrivate } = await seedAcme(tp);
		const dana = await seedUser(tp, 'dana@acme.test');
		await seedOrgMember(tp, { orgId: acme.id, userId: dana.id, role: 'admin' });
		await seedGroup(
			tp,
			acme.id,
			'Viewers',
			{ projects: [{ projectId: alicesPrivate.id, role: 'viewer' }] },
			[dana.id]
		);

		const res = await callHandler(reclaimProject, {
			locals: await actAs(tp, dana.id),
			params: { id: alicesPrivate.id },
			body: {}
		});

		expect(res.status).toBe(201);
		expect(await projectRole(tp, alicesPrivate.id, dana.id)).toBe('owner');
	});

	it('removing an unmanaged org member drops them from the org’s manual groups', async () => {
		tp = await freshHarness();
		const { acme, alice, bob } = await seedAcme(tp);
		await seedOrgMember(tp, { orgId: acme.id, userId: alice.id, role: 'owner' });
		const manual = await seedGroup(tp, acme.id, 'Manual', {}, [bob.id]);

		const res = await callHandler(removeOrgMember, {
			locals: await actAs(tp, alice.id),
			method: 'DELETE',
			params: { orgId: acme.id, userId: bob.id }
		});

		expect(res.status).toBe(204);
		expect(await tp.config.data.groups!.listMembers(S, manual)).toEqual([]);
	});
});
