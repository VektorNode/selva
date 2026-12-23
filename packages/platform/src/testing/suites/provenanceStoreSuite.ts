/**
 * Adapter conformance suite for IProvenanceStore. Every case runs as `SYSTEM_CONTEXT`: the
 * reconcile is the only writer.
 */

import { describe, it, expect } from 'vitest';
import type { IProvenanceStore } from '../../provenance/interface.js';
import type { ManagedTarget, ProvenanceRecord } from '../../provenance/types.js';
import { SYSTEM_CONTEXT as S } from '../../context.js';
import { makeUuid } from './helpers.js';

export interface ProvenanceStoreConformanceOptions {
	name: string;
	createStore: () => Promise<IProvenanceStore> | IProvenanceStore;
}

function record(
	userId: string,
	target: ManagedTarget,
	overrides: Partial<ProvenanceRecord> = {}
): ProvenanceRecord {
	return {
		userId,
		target,
		baseline: null,
		sources: [{ source: { kind: 'group', groupId: makeUuid() }, role: 'member' }],
		updatedAt: new Date().toISOString(),
		...overrides
	};
}

const sorted = (ids: readonly string[]): string[] => [...ids].sort();

export function runProvenanceStoreConformance(opts: ProvenanceStoreConformanceOptions): void {
	const { name, createStore } = opts;

	describe(`IProvenanceStore conformance: ${name}`, () => {
		it('put + get round-trips a record', async () => {
			const store = await createStore();
			const r = record(
				makeUuid(),
				{ kind: 'project', projectId: makeUuid(), orgId: makeUuid() },
				{
					baseline: 'viewer',
					sources: [{ source: { kind: 'group', groupId: makeUuid() }, role: 'editor' }]
				}
			);
			await store.put(S, r);
			expect(await store.get(S, r.userId, r.target)).toEqual(r);
		});

		it('put upserts by user and target', async () => {
			const store = await createStore();
			const userId = makeUuid();
			const target: ManagedTarget = { kind: 'org', orgId: makeUuid() };
			await store.put(S, record(userId, target, { baseline: null }));
			await store.put(S, record(userId, target, { baseline: 'admin' }));

			expect(await store.listForUser(S, userId)).toHaveLength(1);
			expect((await store.get(S, userId, target))?.baseline).toBe('admin');
		});

		it('targets of different kinds never collide', async () => {
			const store = await createStore();
			const userId = makeUuid();
			const id = makeUuid();
			await store.put(S, record(userId, { kind: 'org', orgId: id }));
			await store.put(S, record(userId, { kind: 'project', projectId: id, orgId: id }));
			await store.put(
				S,
				record(
					userId,
					{ kind: 'platform', permission: 'instance_admin' },
					{
						sources: [{ source: { kind: 'idp_role', provider: 'entra', role: 'Selva.Admin' } }],
						pendingRemoval: true
					}
				)
			);

			expect(await store.listForUser(S, userId)).toHaveLength(3);
			const platform = await store.get(S, userId, {
				kind: 'platform',
				permission: 'instance_admin'
			});
			expect(platform?.pendingRemoval).toBe(true);
		});

		it('get returns null for a target without a record', async () => {
			const store = await createStore();
			expect(await store.get(S, makeUuid(), { kind: 'org', orgId: makeUuid() })).toBeNull();
		});

		it('delete removes one record', async () => {
			const store = await createStore();
			const userId = makeUuid();
			const a: ManagedTarget = { kind: 'org', orgId: makeUuid() };
			const b: ManagedTarget = { kind: 'org', orgId: makeUuid() };
			await store.put(S, record(userId, a));
			await store.put(S, record(userId, b));

			await store.delete(S, userId, a);

			expect(await store.get(S, userId, a)).toBeNull();
			expect(await store.get(S, userId, b)).not.toBeNull();
		});

		it('listForOrg returns the org’s org and project targets only', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const u1 = makeUuid();
			const u2 = makeUuid();
			await store.put(S, record(u1, { kind: 'org', orgId }));
			await store.put(S, record(u2, { kind: 'project', projectId: makeUuid(), orgId }));
			await store.put(S, record(u1, { kind: 'org', orgId: makeUuid() }));
			await store.put(S, record(u1, { kind: 'platform', permission: 'instance_admin' }));

			const got = await store.listForOrg(S, orgId);
			expect(got).toHaveLength(2);
			expect(sorted(got.map((r) => r.userId))).toEqual(sorted([u1, u2]));
		});

		it('listForProject returns the project’s targets only', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const projectId = makeUuid();
			const userId = makeUuid();
			await store.put(S, record(userId, { kind: 'project', projectId, orgId }));
			await store.put(S, record(userId, { kind: 'project', projectId: makeUuid(), orgId }));
			await store.put(S, record(userId, { kind: 'org', orgId }));

			const got = await store.listForProject(S, projectId);
			expect(got).toHaveLength(1);
			expect(got[0].target).toEqual({ kind: 'project', projectId, orgId });
		});

		it('usersWithSource lists users whose records name the source, once each', async () => {
			const store = await createStore();
			const groupId = makeUuid();
			const source = { kind: 'group' as const, groupId };
			const [a, b, c] = [makeUuid(), makeUuid(), makeUuid()];
			const orgId = makeUuid();
			await store.put(
				S,
				record(a, { kind: 'org', orgId }, { sources: [{ source, role: 'member' }] })
			);
			await store.put(
				S,
				record(
					a,
					{ kind: 'project', projectId: makeUuid(), orgId },
					{
						sources: [{ source, role: 'viewer' }]
					}
				)
			);
			await store.put(
				S,
				record(b, { kind: 'org', orgId }, { sources: [{ source, role: 'admin' }] })
			);
			await store.put(S, record(c, { kind: 'org', orgId }));

			expect(sorted(await store.usersWithSource(S, source))).toEqual(sorted([a, b]));
			expect(
				await store.usersWithSource(S, { kind: 'idp_role', provider: 'entra', role: 'Selva.Admin' })
			).toEqual([]);
		});

		it('deleteForProject removes the project’s records only', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const projectId = makeUuid();
			const userId = makeUuid();
			await store.put(S, record(userId, { kind: 'project', projectId, orgId }));
			await store.put(S, record(userId, { kind: 'org', orgId }));

			await store.deleteForProject(S, projectId);

			expect(await store.listForProject(S, projectId)).toEqual([]);
			expect(await store.listForUser(S, userId)).toHaveLength(1);
		});

		it('deleteForOrg removes org and project records of the org, and keeps platform ones', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const userId = makeUuid();
			await store.put(S, record(userId, { kind: 'org', orgId }));
			await store.put(S, record(userId, { kind: 'project', projectId: makeUuid(), orgId }));
			await store.put(S, record(userId, { kind: 'org', orgId: makeUuid() }));
			await store.put(S, record(userId, { kind: 'platform', permission: 'manage_compute' }));

			await store.deleteForOrg(S, orgId);

			expect(await store.listForOrg(S, orgId)).toEqual([]);
			expect(await store.listForUser(S, userId)).toHaveLength(2);
		});

		it('eraseUser removes every record of the user and nobody else’s', async () => {
			const store = await createStore();
			const orgId = makeUuid();
			const leaver = makeUuid();
			const colleague = makeUuid();
			await store.put(S, record(leaver, { kind: 'org', orgId }));
			await store.put(S, record(leaver, { kind: 'platform', permission: 'instance_admin' }));
			await store.put(S, record(colleague, { kind: 'org', orgId }));

			await store.eraseUser(S, leaver);

			expect(await store.listForUser(S, leaver)).toEqual([]);
			expect(await store.listForUser(S, colleague)).toHaveLength(1);
		});
	});
}
