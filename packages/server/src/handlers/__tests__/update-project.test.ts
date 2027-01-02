import { describe, it, expect, afterEach } from 'vitest';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	callHandler,
	seedAcme,
	seedProject,
	seedProjectMember
} from '../../testing/index.js';
import { updateProject } from '../projects.js';

let h: HandlerHarness | null = null;

afterEach(async () => {
	await h?.cleanup();
	h = null;
});

async function patchProject(body: unknown) {
	h = await freshHarness();
	const { alice, acme } = await seedAcme(h);
	const project = await seedProject(h, {
		orgId: acme.id,
		name: 'Shelves',
		slug: 'shelves',
		ownerId: alice.id
	});
	await seedProjectMember(h, { projectId: project.id, userId: alice.id, role: 'owner' });
	await h.config.data.projects.updateProject(SYSTEM_CONTEXT, project.id, {
		description: 'For the workshop'
	});
	const res = await callHandler(updateProject, {
		locals: await actAs(h, alice.id),
		params: { id: project.id },
		method: 'PATCH',
		body
	});
	expect(res.status).toBe(204);
	return h.config.data.projects.getProject(SYSTEM_CONTEXT, project.id);
}

describe('PATCH /projects/{id}', () => {
	it('clears the description with null', async () => {
		const project = await patchProject({ description: null });
		expect(project?.description).toBeUndefined();
	});

	it('leaves out what the body does not name', async () => {
		const project = await patchProject({ visibility: 'org' });
		expect(project).toMatchObject({
			name: 'Shelves',
			slug: 'shelves',
			description: 'For the workshop',
			visibility: 'org'
		});
	});

	it('derives the slug again from a new name', async () => {
		expect(await patchProject({ name: 'Wall Shelves' })).toMatchObject({
			name: 'Wall Shelves',
			slug: 'wall-shelves'
		});
	});

	it('keeps the slug when the new name has no letters to build one from', async () => {
		expect(await patchProject({ name: '棚' })).toMatchObject({ name: '棚', slug: 'shelves' });
	});
});
