/**
 * Adapter conformance suite for IDirectory. The adapter supplies a fake directory (for Entra:
 * canned Graph responses behind its `fetch` seam) and drives it through the fixture below; the
 * suite only talks to `IDirectory` and the fixture.
 */

import { describe, it, expect } from 'vitest';
import type { IDirectory } from '../../auth/index.js';
import { makeUuid } from './helpers.js';

export interface FakeDirectoryUser {
	externalId: string;
	displayName: string;
	/** Sign-in name. A guest's carries `#EXT#`. */
	username: string;
	mail?: string;
}

export interface FakeDirectoryGroup {
	externalId: string;
	displayName: string;
	mail?: string;
	hiddenMembership?: boolean;
	/** External ids of the users directly in the group. */
	members: string[];
	/** External ids of groups nested in this one; their users are not direct members. */
	nestedGroups?: string[];
}

export interface DirectoryFixture {
	directory: IDirectory;
	addUser(user: FakeDirectoryUser): void;
	addGroup(group: FakeDirectoryGroup): void;
	renameGroup(externalId: string, displayName: string): void;
	/** Every member read of this group fails from now on. */
	failMemberRead(externalId: string): void;
	/** Gives `actorId` a directory token, as the admin's directory round trip does. */
	grantDirectoryToken(actorId: string): Promise<void>;
	/**
	 * Signs the directory user in and returns their Selva user id. Leaves the sign-in's token
	 * for one `memberOf` call.
	 */
	signIn(externalId: string): Promise<string>;
	/** A Selva user the directory may act for. */
	seedActor(): Promise<string>;
	/**
	 * A Selva user waiting for their first sign-in under `username`, as an import leaves them.
	 * Absent when the provider has no such entries; the case then skips.
	 */
	seedPending?(username: string): Promise<string>;
	/** The auth provider's `deleteUser`. */
	deleteUser(userId: string): Promise<void>;
	/** Everything the provider has written to disk, as text. */
	storedText(): Promise<string>;
}

export interface DirectoryConformanceOptions {
	name: string;
	createFixture: () => Promise<DirectoryFixture> | DirectoryFixture;
}

function fakeUser(overrides: Partial<FakeDirectoryUser> = {}): FakeDirectoryUser {
	const id = makeUuid();
	return {
		externalId: id,
		displayName: `User ${id.slice(0, 8)}`,
		username: `user-${id.slice(0, 8)}@tenant.example.test`,
		...overrides
	};
}

export function runDirectoryConformance(opts: DirectoryConformanceOptions): void {
	const { name, createFixture } = opts;

	async function withActor(): Promise<{ fixture: DirectoryFixture; actorId: string }> {
		const fixture = await createFixture();
		const actorId = await fixture.seedActor();
		await fixture.grantDirectoryToken(actorId);
		return { fixture, actorId };
	}

	describe(`IDirectory conformance: ${name}`, () => {
		it('searchUsers without a directory token is token_required', async () => {
			const fixture = await createFixture();
			const actorId = await fixture.seedActor();
			expect(await fixture.directory.searchUsers(actorId, 'user')).toEqual({
				ok: false,
				reason: 'token_required'
			});
		});

		it('searchGroups without a directory token is token_required', async () => {
			const fixture = await createFixture();
			const actorId = await fixture.seedActor();
			expect(await fixture.directory.searchGroups(actorId, 'gr')).toEqual({
				ok: false,
				reason: 'token_required'
			});
		});

		it('searchGroups with an empty query lists every group by name, mail and hidden flag', async () => {
			const { fixture, actorId } = await withActor();
			const b = { externalId: makeUuid(), displayName: 'Beta', mail: 'beta@x.test', members: [] };
			const a = {
				externalId: makeUuid(),
				displayName: 'Alpha',
				hiddenMembership: true,
				members: []
			};
			fixture.addGroup(b);
			fixture.addGroup(a);
			const result = await fixture.directory.searchGroups(actorId, '');
			expect(result).toEqual({
				ok: true,
				value: {
					items: [
						{ externalId: a.externalId, displayName: 'Alpha', hiddenMembership: true },
						{
							externalId: b.externalId,
							displayName: 'Beta',
							email: 'beta@x.test',
							hiddenMembership: false
						}
					],
					total: 2
				}
			});
		});

		it('searchUsers pages through more than one page, in name order', async () => {
			const { fixture, actorId } = await withActor();
			for (let i = 0; i < 101; i++) {
				fixture.addUser(fakeUser({ displayName: `Person ${String(i).padStart(3, '0')}` }));
			}
			const first = await fixture.directory.searchUsers(actorId, 'Person');
			if (!first.ok) throw new Error(first.reason);
			expect(first.value.items).toHaveLength(100);
			expect(first.value.items[0].displayName).toBe('Person 000');
			expect(first.value.next).toBeDefined();

			const second = await fixture.directory.searchUsers(actorId, 'Person', first.value.next);
			if (!second.ok) throw new Error(second.reason);
			expect(second.value.items.map((u) => u.displayName)).toEqual(['Person 100']);
			expect(second.value.next).toBeUndefined();
		});

		it('searchUsers names the Selva user of someone already added', async () => {
			const { fixture, actorId } = await withActor();
			const added = fakeUser({ displayName: 'Added Person' });
			const other = fakeUser({ displayName: 'Other Person' });
			fixture.addUser(added);
			fixture.addUser(other);
			const provisioned = await fixture.directory.provisionUser(actorId, added.externalId);
			if (!provisioned.ok) throw new Error(provisioned.reason);

			const result = await fixture.directory.searchUsers(actorId, 'person');
			if (!result.ok) throw new Error(result.reason);
			const byId = new Map(result.value.items.map((u) => [u.externalId, u]));
			expect(byId.get(added.externalId)?.linkedUserId).toBe(provisioned.value.user.id);
			expect(byId.get(other.externalId)?.linkedUserId).toBeUndefined();
		});

		it('refuses a page cursor that points anywhere else', async () => {
			const { fixture, actorId } = await withActor();
			await expect(
				fixture.directory.searchUsers(actorId, '', 'https://attacker.example.test/users?x=1')
			).rejects.toThrow();
			await expect(
				fixture.directory.searchGroups(actorId, '', 'https://attacker.example.test/groups?x=1')
			).rejects.toThrow();
		});

		it('listGroupMembers returns direct users only, each with its sign-in name', async () => {
			const { fixture, actorId } = await withActor();
			const direct = fakeUser();
			const nested = fakeUser();
			const inner = { externalId: makeUuid(), displayName: 'Inner', members: [nested.externalId] };
			const outer = {
				externalId: makeUuid(),
				displayName: 'Outer',
				members: [direct.externalId],
				nestedGroups: [inner.externalId]
			};
			fixture.addUser(direct);
			fixture.addUser(nested);
			fixture.addGroup(inner);
			fixture.addGroup(outer);

			const result = await fixture.directory.listGroupMembers(actorId, outer.externalId);

			expect(result).toEqual({
				ok: true,
				value: [{ externalId: direct.externalId, username: direct.username }]
			});
		});

		it('provisionUser creates one user for one external id, with an unknown kind', async () => {
			const { fixture, actorId } = await withActor();
			const member = fakeUser();
			fixture.addUser(member);

			const first = await fixture.directory.provisionUser(actorId, member.externalId);
			const second = await fixture.directory.provisionUser(actorId, member.externalId);

			if (!first.ok || !second.ok) throw new Error('provisionUser failed');
			expect(first.value.created).toBe(true);
			expect(second.value.created).toBe(false);
			expect(second.value.user.id).toBe(first.value.user.id);
			expect(first.value.user.email?.toLowerCase()).toBe(member.username.toLowerCase());
			const link = await fixture.directory.getLink(first.value.user.id);
			expect(link?.kind).toBe('unknown');
			expect(await fixture.directory.findUserId(member.externalId)).toBe(first.value.user.id);
		});

		it('provisionUser gives a guest their mail address, not the #EXT# name', async () => {
			const { fixture, actorId } = await withActor();
			const guest = fakeUser({
				username: 'guest_partner.example#EXT#@tenant.example.test',
				mail: 'guest@partner.example'
			});
			fixture.addUser(guest);

			const result = await fixture.directory.provisionUser(actorId, guest.externalId);

			if (!result.ok) throw new Error('provisionUser failed');
			expect(result.value.user.email).toBe('guest@partner.example');
		});

		it('updateLink round-trips managed and disabledByDirectory', async () => {
			const { fixture, actorId } = await withActor();
			const member = fakeUser();
			fixture.addUser(member);
			const result = await fixture.directory.provisionUser(actorId, member.externalId);
			if (!result.ok) throw new Error('provisionUser failed');
			const userId = result.value.user.id;

			await fixture.directory.updateLink(userId, { managed: true, disabledByDirectory: true });
			expect(await fixture.directory.getLink(userId)).toMatchObject({
				managed: true,
				disabledByDirectory: true
			});

			await fixture.directory.updateLink(userId, { disabledByDirectory: false });
			expect(await fixture.directory.getLink(userId)).toMatchObject({
				managed: true,
				disabledByDirectory: false
			});
		});

		it('memberOf answers once per sign-in, then wants a new token', async () => {
			const fixture = await createFixture();
			const member = fakeUser();
			const group = { externalId: makeUuid(), displayName: 'G', members: [member.externalId] };
			const other = { externalId: makeUuid(), displayName: 'H', members: [] };
			fixture.addUser(member);
			fixture.addGroup(group);
			fixture.addGroup(other);
			const userId = await fixture.signIn(member.externalId);
			const ids = [group.externalId, other.externalId];

			expect(await fixture.directory.memberOf(userId, ids)).toEqual({
				ok: true,
				value: [group.externalId]
			});
			expect(await fixture.directory.memberOf(userId, ids)).toEqual({
				ok: false,
				reason: 'token_required'
			});
		});

		it('linkGroup stores the directory’s name', async () => {
			const { fixture, actorId } = await withActor();
			const group = { externalId: makeUuid(), displayName: 'SELVA Users', members: [] };
			fixture.addGroup(group);

			const result = await fixture.directory.linkGroup(actorId, group.externalId);

			expect(result).toMatchObject({
				ok: true,
				value: { externalId: group.externalId, displayName: 'SELVA Users', linkedBy: actorId }
			});
			expect(await fixture.directory.listLinkedGroups()).toMatchObject([
				{ externalId: group.externalId, displayName: 'SELVA Users' }
			]);
		});

		it('linking again after a rename in the directory overwrites the name', async () => {
			const { fixture, actorId } = await withActor();
			const group = { externalId: makeUuid(), displayName: 'Old name', members: [] };
			fixture.addGroup(group);
			const first = await fixture.directory.linkGroup(actorId, group.externalId);
			if (!first.ok) throw new Error('linkGroup failed');

			fixture.renameGroup(group.externalId, 'New name');
			await fixture.directory.linkGroup(actorId, group.externalId);

			const linked = await fixture.directory.listLinkedGroups();
			expect(linked).toHaveLength(1);
			expect(linked[0]).toMatchObject({
				displayName: 'New name',
				linkedAt: first.value.linkedAt,
				linkedBy: actorId
			});
		});

		it('linkGroup refuses a group whose members can’t be read, and stores nothing', async () => {
			const { fixture, actorId } = await withActor();
			const group = { externalId: makeUuid(), displayName: 'Unreadable', members: [] };
			fixture.addGroup(group);
			fixture.failMemberRead(group.externalId);

			const result = await fixture.directory.linkGroup(actorId, group.externalId);

			expect(result.ok).toBe(false);
			expect(await fixture.directory.listLinkedGroups()).toEqual([]);
		});

		it('linkGroup refuses a hidden-membership group as forbidden, and stores nothing', async () => {
			const { fixture, actorId } = await withActor();
			const group = {
				externalId: makeUuid(),
				displayName: 'Hidden',
				members: [],
				hiddenMembership: true
			};
			fixture.addGroup(group);

			expect(await fixture.directory.linkGroup(actorId, group.externalId)).toEqual({
				ok: false,
				reason: 'forbidden'
			});
			expect(await fixture.directory.listLinkedGroups()).toEqual([]);
		});

		it('unlinkGroup removes the link', async () => {
			const { fixture, actorId } = await withActor();
			const group = { externalId: makeUuid(), displayName: 'Gone soon', members: [] };
			fixture.addGroup(group);
			await fixture.directory.linkGroup(actorId, group.externalId);

			await fixture.directory.unlinkGroup(group.externalId);

			expect(await fixture.directory.listLinkedGroups()).toEqual([]);
		});

		it('deleteUser leaves no link, pending entry, id or sign-in name behind', async (testCtx) => {
			const fixture = await createFixture();
			if (!fixture.seedPending) return testCtx.skip();
			const linked = fakeUser();
			fixture.addUser(linked);
			const linkedId = await fixture.signIn(linked.externalId);
			const pendingName = `pending-${makeUuid().slice(0, 8)}@tenant.example.test`;
			const pendingId = await fixture.seedPending(pendingName);

			await fixture.deleteUser(linkedId);
			await fixture.deleteUser(pendingId);

			expect(await fixture.directory.findUserId(linked.externalId)).toBeNull();
			expect(await fixture.directory.getLink(linkedId)).toBeNull();
			const text = (await fixture.storedText()).toLowerCase();
			for (const gone of [linkedId, pendingId, linked.username, pendingName, linked.externalId]) {
				expect(text).not.toContain(gone.toLowerCase());
			}
		});
	});
}
