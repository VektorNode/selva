import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	SYSTEM_CONTEXT as S,
	type Group,
	type GroupGrants,
	type IAuthProvider,
	type ManagedTarget,
	type ProvisionedGrant
} from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	grantPlatformPermissions,
	seedAcme,
	seedBigClient,
	seedOrgMember,
	seedProject,
	seedProjectMember,
	seedUser,
	silentLog
} from '../../testing/index.js';
import {
	applyHandEdit,
	groupGrantsFor,
	reconcileProvisionedAccess,
	type ReconcileDeps
} from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

/** IdP roles the test sets per user, mapped `Admin` → `instance_admin`. */
function withRoles(auth: IAuthProvider, roles: Map<string, string[]>): IAuthProvider {
	return Object.assign(Object.create(auth) as IAuthProvider, {
		provisioning: {
			desiredGrants: async (userId: string): Promise<ProvisionedGrant[]> =>
				(roles.get(userId) ?? []).includes('Admin')
					? [
							{
								scope: 'platform',
								permission: 'instance_admin',
								source: { kind: 'idp_role', provider: 'fake', role: 'Admin' }
							}
						]
					: [],
			usersWithRole: async () => []
		}
	});
}

function depsFor(h: HandlerHarness, extra: Partial<ReconcileDeps> = {}): ReconcileDeps {
	const { auth, data, events } = h.config;
	return {
		auth,
		orgs: data.orgs,
		projects: data.projects,
		permissions: data.permissions,
		groups: data.groups,
		provenance: data.provenance,
		events: events!,
		log: silentLog,
		...extra
	};
}

async function seedGroup(
	h: HandlerHarness,
	orgId: string,
	grants: Partial<GroupGrants>,
	members: string[],
	directory: Group['directory'] = null
): Promise<string> {
	const now = new Date().toISOString();
	const id = crypto.randomUUID();
	await h.config.data.groups!.createGroup(S, {
		id,
		orgId,
		name: `Group ${id.slice(0, 6)}`,
		directory,
		grants: { orgRole: null, projects: [], ...grants },
		createdAt: now,
		createdBy: 'system',
		updatedAt: now,
		updatedBy: 'system'
	});
	await h.config.data.groups!.setMembers(S, id, members);
	return id;
}

const projectRole = async (h: HandlerHarness, projectId: string, userId: string) =>
	(await h.config.data.projects.getProjectMember(S, projectId, userId))?.role ?? null;
const orgRole = async (h: HandlerHarness, orgId: string, userId: string) =>
	(await h.config.data.orgs.getOrgMember(S, orgId, userId))?.role ?? null;
const record = (h: HandlerHarness, userId: string, target: ManagedTarget) =>
	h.config.data.provenance!.get(S, userId, target);

describe('reconcileProvisionedAccess: the overlap table', () => {
	it('no row, group grants viewer → viewer, baseline null', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		const g = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'viewer' }] },
			[bob.id]
		);

		await reconcileProvisionedAccess(depsFor(tp), bob.id);

		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('viewer');
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };
		expect(await record(tp, bob.id, target)).toMatchObject({
			baseline: null,
			sources: [{ source: { kind: 'group', groupId: g }, role: 'viewer' }]
		});
		expect(tp.events.some((e) => e.type === 'provisioned_access.changed')).toBe(true);
	});

	it('viewer by hand, group grants editor → editor, baseline viewer; group goes → viewer, no record', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		await seedProjectMember(tp, { projectId: acmeOrg.id, userId: bob.id, role: 'viewer' });
		const g = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'editor' }] },
			[bob.id]
		);
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };

		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('editor');
		expect((await record(tp, bob.id, target))?.baseline).toBe('viewer');

		await tp.config.data.groups!.setMembers(S, g, []);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('viewer');
		expect(await record(tp, bob.id, target)).toBeNull();
	});

	it('two groups, the higher one goes → the other’s role', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		const a = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'editor' }] },
			[bob.id]
		);
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'viewer' }] }, [
			bob.id
		]);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('editor');

		await tp.config.data.groups!.deleteGroup(S, a);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('viewer');
	});

	it('a hand edit sets the baseline and writes the effective role', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'viewer' }] }, [
			bob.id
		]);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };

		expect(
			await applyHandEdit(depsFor(tp), bob.id, { kind: 'set_role', target, role: 'editor' })
		).toEqual({ kind: 'applied', effective: 'editor' });
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('editor');
		expect((await record(tp, bob.id, target))?.baseline).toBe('editor');
	});

	it('a hand edit below the group’s role keeps the group’s role and records the baseline', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'editor' }] }, [
			bob.id
		]);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };

		expect(
			await applyHandEdit(depsFor(tp), bob.id, { kind: 'set_role', target, role: 'viewer' })
		).toEqual({ kind: 'applied', effective: 'editor' });
		expect(await projectRole(tp, acmeOrg.id, bob.id)).toBe('editor');
		expect((await record(tp, bob.id, target))?.baseline).toBe('viewer');
	});

	it('removing a managed row by hand is refused with its sources', async () => {
		tp = await freshHarness();
		const { acme, bob, acmeOrg } = await seedAcme(tp);
		const g = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'viewer' }] },
			[bob.id]
		);
		await reconcileProvisionedAccess(depsFor(tp), bob.id);
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };

		expect(await applyHandEdit(depsFor(tp), bob.id, { kind: 'remove', target })).toEqual({
			kind: 'managed',
			sources: [{ source: { kind: 'group', groupId: g }, role: 'viewer' }]
		});
	});

	it('a hand owner stays owner under a group grant', async () => {
		tp = await freshHarness();
		const { acme, alice, acmeOrg } = await seedAcme(tp);
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'editor' }] }, [
			alice.id
		]);

		await reconcileProvisionedAccess(depsFor(tp), alice.id);

		expect(await projectRole(tp, acmeOrg.id, alice.id)).toBe('owner');
		const target = { kind: 'project' as const, projectId: acmeOrg.id, orgId: acme.id };
		expect((await record(tp, alice.id, target))?.baseline).toBe('owner');
	});

	it('the implied org row stays as a hand row while a hand project row exists in the org', async () => {
		tp = await freshHarness();
		const { acme, alice, acmeOrg, acmePublic } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		const g = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'viewer' }] },
			[carol.id]
		);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);
		expect(await orgRole(tp, acme.id, carol.id)).toBe('member');
		await seedProjectMember(tp, { projectId: acmePublic.id, userId: carol.id, role: 'viewer' });
		void alice;

		const removeOrgMember = vi.spyOn(tp.config.data.orgs, 'removeOrgMember');
		await tp.config.data.groups!.deleteGroup(S, g);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);

		expect(removeOrgMember).not.toHaveBeenCalled();
		expect(await orgRole(tp, acme.id, carol.id)).toBe('member');
		expect(await projectRole(tp, acmePublic.id, carol.id)).toBe('viewer');
		expect(await projectRole(tp, acmeOrg.id, carol.id)).toBeNull();
		expect(await record(tp, carol.id, { kind: 'org', orgId: acme.id })).toBeNull();
	});

	it('an org removal drops the user from the org’s manual groups', async () => {
		tp = await freshHarness();
		const { acme } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		const access = await seedGroup(tp, acme.id, { orgRole: 'member' }, [carol.id], {
			provider: 'fake',
			externalId: 'x'
		});
		const manual = await seedGroup(tp, acme.id, {}, [carol.id]);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);
		expect(await orgRole(tp, acme.id, carol.id)).toBe('member');

		await tp.config.data.groups!.setMembers(S, access, []);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);

		expect(await orgRole(tp, acme.id, carol.id)).toBeNull();
		expect(await tp.config.data.groups!.listMembers(S, manual)).toEqual([]);
	});

	it('a project grant to another org’s project is ignored and logged', async () => {
		tp = await freshHarness();
		const { acme } = await seedAcme(tp);
		const { bigClient, carol: bcOwner } = await seedBigClient(tp);
		const bcProject = await seedProject(tp, {
			orgId: bigClient.id,
			name: 'BC Project',
			slug: 'bc-project',
			ownerId: bcOwner.id
		});
		const carol = await seedUser(tp, 'carol2@acme.test');
		await seedGroup(tp, acme.id, { projects: [{ projectId: bcProject.id, role: 'editor' }] }, [
			carol.id
		]);
		const warn = vi.fn();

		await reconcileProvisionedAccess(depsFor(tp, { log: { ...silentLog, warn } }), carol.id);

		expect(await projectRole(tp, bcProject.id, carol.id)).toBeNull();
		expect(warn).toHaveBeenCalledWith(
			'Group grant to a project in another org ignored',
			expect.objectContaining({ projectId: bcProject.id })
		);
	});

	it('writes nothing without a provenance store', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'viewer' }] }, [
			carol.id
		]);

		expect(
			await reconcileProvisionedAccess(depsFor(tp, { provenance: undefined }), carol.id)
		).toEqual({
			changes: [],
			heldBack: []
		});
		expect(await orgRole(tp, acme.id, carol.id)).toBeNull();
	});

	it('two reconciles of one user in parallel end like two in a row', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmeOrg.id, role: 'editor' }] }, [
			carol.id
		]);

		await Promise.all([
			reconcileProvisionedAccess(depsFor(tp), carol.id),
			reconcileProvisionedAccess(depsFor(tp), carol.id)
		]);

		expect(await projectRole(tp, acmeOrg.id, carol.id)).toBe('editor');
		expect(await orgRole(tp, acme.id, carol.id)).toBe('member');
		const added = tp.events.filter(
			(e) => e.type === 'project_member.added' && e.userId === carol.id
		);
		expect(added).toHaveLength(1);
	});

	it('groupGrantsFor implies org member for a project grant', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		const g = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'viewer' }] },
			[carol.id]
		);

		expect(await groupGrantsFor(depsFor(tp), carol.id)).toEqual([
			{
				scope: 'project',
				orgId: acme.id,
				projectId: acmeOrg.id,
				role: 'viewer',
				source: { kind: 'group', groupId: g }
			},
			{ scope: 'org', orgId: acme.id, role: 'member', source: { kind: 'group', groupId: g } }
		]);
	});
});

describe('reconcileProvisionedAccess: platform permissions and disabled users', () => {
	it('an instance_admin held by hand is never recorded', async () => {
		tp = await freshHarness();
		const { alice } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const roles = new Map([[alice.id, ['Admin']]]);

		await reconcileProvisionedAccess(
			depsFor(tp, { auth: withRoles(tp.config.auth, roles) }),
			alice.id
		);

		expect(
			await record(tp, alice.id, { kind: 'platform', permission: 'instance_admin' })
		).toBeNull();
		roles.set(alice.id, []);
		await reconcileProvisionedAccess(
			depsFor(tp, { auth: withRoles(tp.config.auth, roles) }),
			alice.id
		);
		expect(await tp.config.data.permissions.getFor(S, alice.id)).toEqual(['instance_admin']);
	});

	it('the last admin keeps a role-sourced grant as pending, which goes once a second admin exists', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		const roles = new Map([[alice.id, ['Admin']]]);
		const auth = withRoles(tp.config.auth, roles);
		await reconcileProvisionedAccess(depsFor(tp, { auth }), alice.id);
		expect(await tp.config.data.permissions.getFor(S, alice.id)).toEqual(['instance_admin']);

		roles.set(alice.id, []);
		const result = await reconcileProvisionedAccess(depsFor(tp, { auth }), alice.id);
		expect(result.heldBack).toMatchObject([{ reason: 'last_admin' }]);
		expect(
			await record(tp, alice.id, { kind: 'platform', permission: 'instance_admin' })
		).toMatchObject({
			sources: [],
			pendingRemoval: true
		});

		roles.set(bob.id, ['Admin']);
		await reconcileProvisionedAccess(depsFor(tp, { auth }), bob.id);

		expect(await tp.config.data.permissions.getFor(S, bob.id)).toEqual(['instance_admin']);
		expect(await tp.config.data.permissions.getFor(S, alice.id)).toEqual([]);
		expect(
			await record(tp, alice.id, { kind: 'platform', permission: 'instance_admin' })
		).toBeNull();
	});

	it('without a provisioning capability, an IdP-role record and its permission stay', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const roles = new Map([[bob.id, ['Admin']]]);
		await reconcileProvisionedAccess(
			depsFor(tp, { auth: withRoles(tp.config.auth, roles) }),
			bob.id
		);

		await reconcileProvisionedAccess(depsFor(tp), bob.id);

		expect(await tp.config.data.permissions.getFor(S, bob.id)).toEqual(['instance_admin']);
		expect(
			await record(tp, bob.id, { kind: 'platform', permission: 'instance_admin' })
		).not.toBeNull();
	});

	it('a disabled user gets no increases but loses what went; enabling applies the rest', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg, acmePublic } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		const keep = await seedGroup(
			tp,
			acme.id,
			{ projects: [{ projectId: acmeOrg.id, role: 'viewer' }] },
			[carol.id]
		);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);
		await tp.config.auth.disableUser(carol.id);

		const gone = keep;
		await seedGroup(tp, acme.id, { projects: [{ projectId: acmePublic.id, role: 'editor' }] }, [
			carol.id
		]);
		await tp.config.data.groups!.setMembers(S, gone, []);
		const result = await reconcileProvisionedAccess(depsFor(tp), carol.id);

		expect(await projectRole(tp, acmeOrg.id, carol.id)).toBeNull();
		expect(await projectRole(tp, acmePublic.id, carol.id)).toBeNull();
		expect(result.heldBack.map((h) => h.reason)).toContain('user_disabled');

		await tp.config.auth.enableUser!(carol.id);
		await reconcileProvisionedAccess(depsFor(tp), carol.id);
		expect(await projectRole(tp, acmePublic.id, carol.id)).toBe('editor');
	});

	it('never grants instance_admin to a disabled user', async () => {
		tp = await freshHarness();
		const { alice, bob } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		await tp.config.auth.disableUser(bob.id);
		const roles = new Map([[bob.id, ['Admin']]]);

		await reconcileProvisionedAccess(
			depsFor(tp, { auth: withRoles(tp.config.auth, roles) }),
			bob.id
		);

		expect(await tp.config.data.permissions.getFor(S, bob.id)).toEqual([]);
	});
});

describe('serialized hand edits', () => {
	it('a reclaim racing a reconcile of the same project ends as one of the two orders', async () => {
		tp = await freshHarness();
		const { acme, alicesPrivate } = await seedAcme(tp);
		const carol = await seedUser(tp, 'carol@acme.test');
		await seedOrgMember(tp, { orgId: acme.id, userId: carol.id, role: 'admin' });
		await seedGroup(tp, acme.id, { projects: [{ projectId: alicesPrivate.id, role: 'viewer' }] }, [
			carol.id
		]);
		const target = { kind: 'project' as const, projectId: alicesPrivate.id, orgId: acme.id };

		await Promise.all([
			reconcileProvisionedAccess(depsFor(tp), carol.id),
			(async () => {
				const outcome = await applyHandEdit(depsFor(tp), carol.id, {
					kind: 'set_role',
					target,
					role: 'owner'
				});
				if (outcome.kind === 'unmanaged') {
					await seedProjectMember(tp!, {
						projectId: alicesPrivate.id,
						userId: carol.id,
						role: 'owner'
					});
				}
			})()
		]);

		expect(await projectRole(tp, alicesPrivate.id, carol.id)).toBe('owner');
	});
});
