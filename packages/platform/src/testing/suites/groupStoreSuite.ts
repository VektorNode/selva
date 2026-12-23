/**
 * Adapter conformance suite for IGroupStore. Every case writes as `SYSTEM_CONTEXT`: the store
 * is written only after a route gate has passed.
 */

import { describe, it, expect } from 'vitest';
import type { IGroupStore } from '../../groups/interface.js';
import type { Group } from '../../groups/types.js';
import { SYSTEM_CONTEXT as S } from '../../context.js';
import { ERASED_ACTOR_ID } from '../../data/interface.js';
import { makeExpectDenied, makeUuid } from './helpers.js';

export interface GroupStoreConformanceOptions {
	name: string;
	createStore: () => Promise<IGroupStore> | IGroupStore;
	/** Denials assert the `ProviderError` status (409 for a duplicate name), not just a rejection. */
	strictDenials?: boolean;
}

function group(overrides: Partial<Group> = {}): Group {
	const now = new Date().toISOString();
	const actor = makeUuid();
	return {
		id: makeUuid(),
		orgId: makeUuid(),
		name: `Group ${makeUuid().slice(0, 8)}`,
		directory: null,
		grants: { orgRole: 'member', projects: [] },
		createdAt: now,
		createdBy: actor,
		updatedAt: now,
		updatedBy: actor,
		...overrides
	};
}

const sorted = (ids: readonly string[]): string[] => [...ids].sort();

export function runGroupStoreConformance(opts: GroupStoreConformanceOptions): void {
	const { name, createStore, strictDenials = false } = opts;
	const expectDenied = makeExpectDenied(strictDenials);

	describe(`IGroupStore conformance: ${name}`, () => {
		it('createGroup + getGroup round-trips the group', async () => {
			const store = await createStore();
			const g = group({
				directory: { provider: 'entra', externalId: makeUuid() },
				grants: { orgRole: 'admin', projects: [{ projectId: makeUuid(), role: 'editor' }] }
			});
			await store.createGroup(S, g);
			expect(await store.getGroup(S, g.id)).toEqual(g);
		});

		it('getGroup returns null for an unknown id', async () => {
			const store = await createStore();
			expect(await store.getGroup(S, makeUuid())).toBeNull();
		});

		it('listGroups returns the org’s groups only', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const a = group({ orgId });
			const b = group({ orgId });
			await store.createGroup(S, a);
			await store.createGroup(S, b);
			await store.createGroup(S, group());

			const page = await store.listGroups(S, orgId);
			expect(sorted(page.items.map((g) => g.id))).toEqual(sorted([a.id, b.id]));
		});

		it('a duplicate name in one org is refused, in any case', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			await store.createGroup(S, group({ orgId, name: 'F&E' }));
			await expectDenied(store.createGroup(S, group({ orgId, name: 'f&e' })), 409);
		});

		it('the same name in two orgs is fine', async () => {
			const store = await createStore();
			await store.createGroup(S, group({ name: 'Design' }));
			await expect(store.createGroup(S, group({ name: 'Design' }))).resolves.toBeUndefined();
		});

		it('updateGroup changes the given fields and stamps the updater', async () => {
			const store = await createStore();
			const g = group();
			await store.createGroup(S, g);
			const editor = makeUuid();
			const grants = {
				orgRole: null,
				projects: [{ projectId: makeUuid(), role: 'viewer' as const }]
			};

			await store.updateGroup(S, g.id, { name: 'Renamed', grants, updatedBy: editor });

			const got = await store.getGroup(S, g.id);
			expect(got?.name).toBe('Renamed');
			expect(got?.grants).toEqual(grants);
			expect(got?.directory).toBeNull();
			expect(got?.updatedBy).toBe(editor);
			expect(got?.createdBy).toBe(g.createdBy);
		});

		it('a rename onto another group’s name in the org is refused', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			await store.createGroup(S, group({ orgId, name: 'Taken' }));
			const g = group({ orgId });
			await store.createGroup(S, g);
			await expectDenied(store.updateGroup(S, g.id, { name: 'TAKEN', updatedBy: makeUuid() }), 409);
		});

		it('deleteGroup removes the group and its members', async () => {
			const store = await createStore();
			const g = group();
			const user = makeUuid();
			await store.createGroup(S, g);
			await store.setMembers(S, g.id, [user]);

			await store.deleteGroup(S, g.id);

			expect(await store.getGroup(S, g.id)).toBeNull();
			expect(await store.listGroupsForUser(S, user)).toEqual([]);
		});

		it('setMembers returns the exact difference, and nothing on a repeat', async () => {
			const store = await createStore();
			const g = group();
			await store.createGroup(S, g);
			const [a, b, c] = [makeUuid(), makeUuid(), makeUuid()];

			const first = await store.setMembers(S, g.id, [a, b]);
			expect(sorted(first.added)).toEqual(sorted([a, b]));
			expect(first.removed).toEqual([]);

			const second = await store.setMembers(S, g.id, [b, c]);
			expect(second).toEqual({ added: [c], removed: [a] });
			expect(sorted(await store.listMembers(S, g.id))).toEqual(sorted([b, c]));

			expect(await store.setMembers(S, g.id, [c, b])).toEqual({ added: [], removed: [] });
		});

		it('listGroupsForUser returns every group the user is in, across orgs', async () => {
			const store = await createStore();
			const user = makeUuid();
			const a = group();
			const b = group();
			const other = group();
			for (const g of [a, b, other]) await store.createGroup(S, g);
			await store.setMembers(S, a.id, [user]);
			await store.setMembers(S, b.id, [user, makeUuid()]);
			await store.setMembers(S, other.id, [makeUuid()]);

			const got = await store.listGroupsForUser(S, user);
			expect(sorted(got.map((g) => g.id))).toEqual(sorted([a.id, b.id]));
		});

		it('listGroupsByDirectory matches provider and external id', async () => {
			const store = await createStore();
			const externalId = makeUuid();
			const a = group({ directory: { provider: 'entra', externalId } });
			const b = group({ directory: { provider: 'entra', externalId } });
			await store.createGroup(S, a);
			await store.createGroup(S, b);
			await store.createGroup(S, group({ directory: { provider: 'okta', externalId } }));
			await store.createGroup(S, group());

			const got = await store.listGroupsByDirectory(S, 'entra', externalId);
			expect(sorted(got.map((g) => g.id))).toEqual(sorted([a.id, b.id]));
		});

		it('removeProjectGrants drops grants naming the project and returns those groups', async () => {
			const store = await createStore();
			const projectId = makeUuid();
			const keep = { projectId: makeUuid(), role: 'viewer' as const };
			const a = group({
				grants: { orgRole: 'member', projects: [{ projectId, role: 'editor' }, keep] }
			});
			const b = group({ grants: { orgRole: null, projects: [keep] } });
			await store.createGroup(S, a);
			await store.createGroup(S, b);

			expect(await store.removeProjectGrants(S, projectId)).toEqual([a.id]);
			expect((await store.getGroup(S, a.id))?.grants).toEqual({
				orgRole: 'member',
				projects: [keep]
			});
			expect((await store.getGroup(S, b.id))?.grants.projects).toEqual([keep]);
		});

		it('removeUserFromOrgManualGroups leaves directory groups and other orgs alone', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const user = makeUuid();
			const manual = group({ orgId });
			const linked = group({ orgId, directory: { provider: 'entra', externalId: makeUuid() } });
			const elsewhere = group();
			for (const g of [manual, linked, elsewhere]) {
				await store.createGroup(S, g);
				await store.setMembers(S, g.id, [user]);
			}

			await store.removeUserFromOrgManualGroups(S, orgId, user);

			const got = await store.listGroupsForUser(S, user);
			expect(sorted(got.map((g) => g.id))).toEqual(sorted([linked.id, elsewhere.id]));
		});

		it('deleteForOrg removes the org’s groups only', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const doomed = group({ orgId });
			const kept = group();
			await store.createGroup(S, doomed);
			await store.createGroup(S, kept);

			await store.deleteForOrg(S, orgId);

			expect(await store.getGroup(S, doomed.id)).toBeNull();
			expect(await store.getGroup(S, kept.id)).not.toBeNull();
		});

		it('eraseUser drops them from every group and from createdBy/updatedBy', async () => {
			const store = await createStore();
			const leaver = makeUuid();
			const colleague = makeUuid();
			const g = group({ createdBy: leaver, updatedBy: leaver });
			await store.createGroup(S, g);
			await store.setMembers(S, g.id, [leaver, colleague]);

			await store.eraseUser(S, leaver);

			expect(await store.listMembers(S, g.id)).toEqual([colleague]);
			const got = await store.getGroup(S, g.id);
			expect(got?.createdBy).toBe(ERASED_ACTOR_ID);
			expect(got?.updatedBy).toBe(ERASED_ACTOR_ID);
		});
	});
}
