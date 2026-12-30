/**
 * Finding 11 — `/team/projects` named every private project in the org.
 *
 * The page gates on `manage_projects`, which §11 explicitly says an admin may
 * hand to a plain org `member`. That permission means "may administer
 * projects", not "may see every project" — but the loader read a raw
 * `listProjects`, which the local provider does not filter by context. So a
 * member holding it saw the exact row §11 says must not appear, with a live
 * Delete button beside it.
 *
 * The tests act as Bob (plain member + `manage_projects`) precisely because
 * Alice would pass either way — she owns the private project.
 */

import { describe, it, expect, afterEach } from 'vitest';
import {
	freshProviders,
	seedAcme,
	seedOrg,
	seedOrgMember,
	seedProject,
	seedProjectMember,
	actAs,
	grantPlatformPermissions,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { load, type ProjectRow } from '../+page.server.js';
import { load as loadAdminList } from '../../../admin/projects/+page.server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

// `PageServerLoad` widens its return, so name the shape the page actually gets.
type LoadResult = { projects: ProjectRow[]; canCreate: boolean; canCreatePlatform: boolean };

async function runLoad(locals: unknown): Promise<LoadResult> {
	return (await load({ locals } as Parameters<typeof load>[0])) as LoadResult;
}

/** Bob as §11 describes him: role `member`, granted `manage_projects`. */
async function bobWithManageProjects(fixture: Awaited<ReturnType<typeof seedAcme>>) {
	await seedOrgMember(tp!, {
		orgId: fixture.acme.id,
		userId: fixture.bob.id,
		role: 'member',
		permissions: ['manage_projects']
	});
	return actAs(tp!, fixture.bob.id);
}

describe('/team/projects visibility', () => {
	it('hides a private project the caller is not a member of', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);

		const locals = await bobWithManageProjects(fixture);
		const { projects } = await runLoad(locals);

		const names = projects.map((p) => p.name);
		expect(names).not.toContain(fixture.alicesPrivate.name);
		// The org and public projects are his to administer — the gate still works.
		expect(names).toEqual(expect.arrayContaining([fixture.acmeOrg.name, fixture.acmePublic.name]));
	});

	it('shows a private project once the caller is a member of it', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);
		await seedProjectMember(tp, {
			projectId: fixture.alicesPrivate.id,
			userId: fixture.bob.id,
			role: 'editor'
		});

		const locals = await bobWithManageProjects(fixture);
		const { projects } = await runLoad(locals);

		expect(projects.map((p) => p.name)).toContain(fixture.alicesPrivate.name);
	});

	it('still shows the owner their own private project', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);

		const locals = await actAs(tp, fixture.alice.id);
		const { projects } = await runLoad(locals);

		expect(projects.map((p) => p.name)).toContain(fixture.alicesPrivate.name);
	});

	it('counts members of a project the caller can view', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);
		await seedProjectMember(tp, {
			projectId: fixture.acmeOrg.id,
			userId: fixture.bob.id,
			role: 'editor'
		});

		const locals = await bobWithManageProjects(fixture);
		const { projects } = await runLoad(locals);

		// Alice (owner) + Bob. The count runs as SYSTEM_CONTEXT deliberately —
		// visibility was already decided before the project was nameable.
		const row = projects.find((p) => p.id === fixture.acmeOrg.id);
		expect(row?.memberCount).toBe(2);
	});

	it('refuses a member without manage_projects', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);

		const locals = await actAs(tp, fixture.bob.id);
		await expect(runLoad(locals)).rejects.toMatchObject({ status: 303 });
	});

	it('does not leak other orgs’ projects into the acting org', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);

		const locals = await bobWithManageProjects(fixture);
		const { projects } = await runLoad(locals);

		expect(projects.every((p) => p.orgId === fixture.acme.id)).toBe(true);
	});
});

describe('/team/projects rows the caller may delete', () => {
	it('marks only projects the caller owns', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);

		const { projects } = await runLoad(await bobWithManageProjects(fixture));

		expect(projects.find((p) => p.id === fixture.acmeOrg.id)?.canManage).toBe(false);
	});

	it('marks every row for an instance admin', async () => {
		tp = await freshProviders();
		const fixture = await seedAcme(tp);
		await grantPlatformPermissions(tp, fixture.bob.id, ['instance_admin']);

		const { projects } = await runLoad(await actAs(tp, fixture.bob.id));

		expect(projects.length).toBeGreaterThan(0);
		expect(projects.every((p) => p.canManage)).toBe(true);
	});
});

describe('platform projects', () => {
	async function seedPlatform(tenancy: 'single' | 'multi', flagOn = true) {
		tp = await freshProviders({ tenancy, flags: { ENABLE_PLATFORM_PROJECTS: flagOn } });
		const { alice, acme } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const project = await seedProject(tp, {
			orgId: acme.id,
			name: 'Shared tools',
			slug: 'shared-tools',
			ownerId: alice.id,
			visibility: 'platform'
		});
		return { project, alice, locals: await actAs(tp, alice.id) };
	}
	const adminList = (locals: unknown) =>
		loadAdminList({ locals } as Parameters<typeof loadAdminList>[0]);

	it('are listed and created here on a single-org instance', async () => {
		const { project, locals } = await seedPlatform('single');
		const result = await runLoad(locals);

		expect(result.projects.map((p) => p.id)).toContain(project.id);
		expect(result.canCreatePlatform).toBe(true);
		await expect(adminList(locals)).rejects.toMatchObject({
			status: 303,
			location: '/team/projects'
		});
	});

	it('stay on the admin page, across every org, on a multi-org instance', async () => {
		const { project, alice, locals } = await seedPlatform('multi');
		const zeta = await seedOrg(tp!, { name: 'Zeta', slug: 'zeta', ownerId: alice.id });
		const elsewhere = await seedProject(tp!, {
			orgId: zeta.id,
			name: 'Zeta tools',
			slug: 'shared-tools',
			ownerId: alice.id,
			visibility: 'platform'
		});

		const result = await runLoad(locals);
		expect(result.projects.map((p) => p.visibility)).not.toContain('platform');
		expect(result.canCreatePlatform).toBe(false);

		const admin = (await adminList(locals)) as { projects: { id: string }[] };
		expect(admin.projects.map((p) => p.id).sort()).toEqual([project.id, elsewhere.id].sort());
	});

	it('disappear with the flag off', async () => {
		const { project, locals } = await seedPlatform('single', false);
		const result = await runLoad(locals);

		expect(result.projects.map((p) => p.id)).not.toContain(project.id);
		expect(result.canCreatePlatform).toBe(false);
	});
});
