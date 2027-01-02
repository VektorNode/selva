import { describe, it, expect, afterEach } from 'vitest';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import {
	freshProviders,
	seedAcme,
	seedProject,
	actAs,
	call,
	grantPlatformPermissions,
	type TestProviders
} from '#lib/server/__tests__/fixtures.js';
import { PATCH } from '../[id]/+server.js';

let tp: TestProviders | null = null;

afterEach(async () => {
	await tp?.cleanup();
	tp = null;
});

describe('PATCH /api/admin/projects/{id}', () => {
	it('clears the description with null, and renames with a new slug', async () => {
		tp = await freshProviders({ flags: { ENABLE_PLATFORM_PROJECTS: true } });
		const { alice, acme } = await seedAcme(tp);
		await grantPlatformPermissions(tp, alice.id, ['instance_admin']);
		const project = await seedProject(tp, {
			orgId: acme.id,
			name: 'Platform tools',
			slug: 'platform-tools',
			ownerId: alice.id,
			visibility: 'platform'
		});
		const { projects } = tp.config.data;
		await projects.updateProject(SYSTEM_CONTEXT, project.id, { description: 'Shared tools' });
		const locals = await actAs(tp, alice.id);
		const patch = (body: unknown) =>
			call(PATCH, { locals, params: { id: project.id }, method: 'PATCH', body });

		expect((await patch({ name: 'Site tools' })).status).toBe(204);
		expect(await projects.getProject(SYSTEM_CONTEXT, project.id)).toMatchObject({
			name: 'Site tools',
			slug: 'site-tools',
			description: 'Shared tools'
		});

		expect((await patch({ description: null })).status).toBe(204);
		const cleared = await projects.getProject(SYSTEM_CONTEXT, project.id);
		expect(cleared?.description).toBeUndefined();
	});
});
