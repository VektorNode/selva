/**
 * The detail page lists every org and project a user reaches. Private projects
 * the viewing admin is not a member of are counted, never named: instance
 * admins get no content access (permissions.md §2).
 */

import { describe, it, expect, afterEach } from 'vitest';
import type { UserAccess } from '@selvajs/server/organizations';
import {
	freshProviders,
	seedUser,
	seedOrg,
	seedOrgMember,
	seedProject,
	seedProjectMember,
	actAs,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { load } from '../+page.server.js';
import { load as listLoad, type UserRow } from '../../+page.server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

async function runLoad(locals: unknown, id: string): Promise<{ access: UserAccess }> {
	return (await load({ locals, params: { id } } as unknown as Parameters<typeof load>[0])) as {
		access: UserAccess;
	};
}

describe('/admin/users/[id] access', () => {
	it('lists every org the user is in, not just the acting one', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'admin@acme.test', ['instance_admin']);
		const alice = await seedUser(tp, 'alice@acme.test');
		const acme = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: admin.id });
		const big = await seedOrg(tp, { name: 'BigClient', slug: 'big', ownerId: admin.id });
		await seedOrgMember(tp, { orgId: acme.id, userId: admin.id, role: 'owner' });
		await seedOrgMember(tp, { orgId: acme.id, userId: alice.id, role: 'admin' });
		await seedOrgMember(tp, { orgId: big.id, userId: alice.id, role: 'member' });

		const { access } = await runLoad(await actAs(tp, admin.id), alice.id);

		expect(access.orgs.map((o) => [o.org.name, o.role])).toEqual([
			['Acme', 'admin'],
			['BigClient', 'member']
		]);
	});

	it('names shared projects and counts private ones the viewer cannot see', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'admin@acme.test', ['instance_admin']);
		const alice = await seedUser(tp, 'alice@acme.test');
		const acme = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: admin.id });
		await seedOrgMember(tp, { orgId: acme.id, userId: admin.id, role: 'owner' });
		await seedOrgMember(tp, { orgId: acme.id, userId: alice.id, role: 'member' });

		await seedProject(tp, {
			orgId: acme.id,
			name: 'Shared',
			slug: 'shared',
			ownerId: alice.id,
			visibility: 'org'
		});
		await seedProject(tp, {
			orgId: acme.id,
			name: 'Secret R&D',
			slug: 'secret',
			ownerId: alice.id
		});
		const both = await seedProject(tp, {
			orgId: acme.id,
			name: 'Joint',
			slug: 'joint',
			ownerId: admin.id
		});
		await seedProjectMember(tp, { projectId: both.id, userId: alice.id, role: 'viewer' });

		const { access } = await runLoad(await actAs(tp, admin.id), alice.id);
		const [org] = access.orgs;

		expect(org.projects.map((p) => [p.name, p.role])).toEqual([
			['Joint', 'viewer'],
			['Shared', 'owner']
		]);
		expect(org.hiddenPrivateProjects).toBe(1);
		expect(JSON.stringify(access)).not.toContain('Secret R&D');
	});
});

describe('/admin/users list projects', () => {
	it('names shared projects per user and counts private ones the viewer cannot see', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'admin@acme.test', ['instance_admin']);
		const alice = await seedUser(tp, 'alice@acme.test');
		const acme = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: admin.id });
		await seedOrgMember(tp, { orgId: acme.id, userId: admin.id, role: 'owner' });
		await seedOrgMember(tp, { orgId: acme.id, userId: alice.id, role: 'member' });
		await seedProject(tp, {
			orgId: acme.id,
			name: 'Shared',
			slug: 'shared',
			ownerId: alice.id,
			visibility: 'org'
		});
		await seedProject(tp, {
			orgId: acme.id,
			name: 'Secret R&D',
			slug: 'secret',
			ownerId: alice.id
		});

		const { users } = (await listLoad({
			locals: await actAs(tp, admin.id)
		} as unknown as Parameters<typeof listLoad>[0])) as { users: UserRow[] };
		const row = users.find((u) => u.id === alice.id)!;

		expect(row.projects.projects.map((p) => p.name)).toEqual(['Shared']);
		expect(row.projects.hiddenPrivateProjects).toBe(1);
	});
});

describe('/admin/users/[id] addable projects', () => {
	it('never offers a private project the viewer is not in', async () => {
		tp = await freshProviders();
		const admin = await seedUser(tp, 'admin@acme.test', ['instance_admin']);
		const alice = await seedUser(tp, 'alice@acme.test');
		const bob = await seedUser(tp, 'bob@acme.test');
		const acme = await seedOrg(tp, { name: 'Acme', slug: 'acme', ownerId: admin.id });
		for (const u of [admin, alice, bob]) {
			await seedOrgMember(tp, { orgId: acme.id, userId: u.id, role: 'member' });
		}
		await seedProject(tp, { orgId: acme.id, name: 'Mine', slug: 'mine', ownerId: admin.id });
		await seedProject(tp, { orgId: acme.id, name: 'Bobs secret', slug: 'bob', ownerId: bob.id });

		const { access } = await runLoad(await actAs(tp, admin.id), alice.id);

		expect(access.orgs[0].otherProjects.map((p) => [p.name, p.viewerIsOwner])).toEqual([
			['Mine', true]
		]);
		expect(JSON.stringify(access)).not.toContain('Bobs secret');
	});
});
