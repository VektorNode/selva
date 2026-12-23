import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LocalAuthProvider } from '@selvajs/local-provider';
import {
	ProviderError,
	SYSTEM_CONTEXT as S,
	type DirectoryFailure,
	type DirectoryLink,
	type DirectoryMember,
	type DirectoryRefreshSummary,
	type IAuthProvider,
	type IDirectory,
	type LinkedDirectoryGroup,
	type NewUserDefaults,
	type RequestContext
} from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import {
	actAs,
	grantPlatformPermissions,
	seedAcme,
	seedOrg,
	seedOrgMember,
	seedUser,
	silentLog
} from '../../testing/index.js';
import { refreshFromDirectory, type SignInDeps } from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

interface Person {
	email: string;
	username?: string;
}

/**
 * A directory over the harness's local users. `people` are the directory's accounts by external
 * id, `groups` their memberships; `provisionUser` creates a passwordless local user like Entra.
 */
class FakeDirectory {
	readonly id = 'fake';
	readonly consentScopes = [];
	readonly people = new Map<string, Person>();
	readonly groups = new Map<string, { name: string; members: string[]; fail?: DirectoryFailure }>();
	readonly linked: LinkedDirectoryGroup[] = [];
	readonly links: DirectoryLink[] = [];
	token = true;
	defaults: NewUserDefaults | null | undefined = null;
	summary: DirectoryRefreshSummary | null = null;

	constructor(private readonly auth: LocalAuthProvider) {}

	private get users() {
		return this.auth.userStore!;
	}

	group(externalId: string, members: string[], opts: { linked?: boolean } = {}) {
		this.groups.set(externalId, { name: externalId, members });
		if (opts.linked !== false) {
			this.linked.push({
				externalId,
				displayName: externalId,
				nameSyncedAt: '',
				linkedAt: '',
				linkedBy: 'admin'
			});
		}
	}

	link(userId: string, externalId: string, patch: Partial<DirectoryLink> = {}) {
		this.links.push({
			userId,
			externalId,
			kind: 'member',
			managed: false,
			disabledByDirectory: false,
			...patch
		});
	}

	linkOf(userId: string) {
		return this.links.find((l) => l.userId === userId);
	}

	asDirectory(): IDirectory {
		return this as unknown as IDirectory;
	}

	async listLinkedGroups() {
		return this.linked.map((g) => ({ ...g }));
	}

	async linkGroup(_actor: string, externalId: string) {
		if (!this.token) return { ok: false, reason: 'token_required' } as const;
		const group = this.groups.get(externalId);
		if (!group) return { ok: false, reason: 'not_found' } as const;
		if (group.fail) return { ok: false, reason: group.fail } as const;
		const stored = this.linked.find((g) => g.externalId === externalId)!;
		stored.displayName = group.name;
		return { ok: true, value: { ...stored } } as const;
	}

	async listGroupMembers(_actor: string, externalId: string) {
		if (!this.token) return { ok: false, reason: 'token_required' } as const;
		const group = this.groups.get(externalId)!;
		const value: DirectoryMember[] = group.members.map((ext) => ({
			externalId: ext,
			username: this.people.get(ext)?.username
		}));
		return { ok: true, value } as const;
	}

	async findUserId(externalId: string) {
		return this.links.find((l) => l.externalId === externalId)?.userId ?? null;
	}

	async provisionUser(_actor: string, externalId: string) {
		const person = this.people.get(externalId)!;
		const user = await this.users.createUser(person.email, null);
		this.link(user.id, externalId, { kind: 'unknown' });
		return {
			ok: true,
			value: { user: (await this.auth.getUser(user.id))!, created: true }
		} as const;
	}

	async getLink(userId: string) {
		return this.linkOf(userId) ?? null;
	}

	async updateLink(userId: string, patch: Partial<DirectoryLink>) {
		const link = this.linkOf(userId);
		if (link) Object.assign(link, patch);
	}

	async listLinks() {
		return this.links.map((l) => ({ ...l }));
	}

	async followAddress(userId: string, username: string) {
		const stored = await this.users.findById(userId);
		if (!stored || stored.email === username) return 'unchanged' as const;
		try {
			await this.users.setEmail(userId, username);
			return 'changed' as const;
		} catch (err) {
			if (err instanceof ProviderError && err.statusCode === 409) return 'conflict' as const;
			throw err;
		}
	}

	async getNewUserDefaults() {
		return this.defaults;
	}
	async setNewUserDefaults(d: NewUserDefaults | null) {
		this.defaults = d;
	}
	hasDirectoryToken() {
		return this.token;
	}
	async lastRefresh() {
		return this.summary;
	}
	async setLastRefresh(s: DirectoryRefreshSummary) {
		this.summary = s;
	}
}

async function setup() {
	tp = await freshHarness();
	const acme = await seedAcme(tp);
	await grantPlatformPermissions(tp, acme.alice.id, ['instance_admin']);
	const dir = new FakeDirectory(tp.config.auth as LocalAuthProvider);
	const ctx = (await actAs(tp, acme.alice.id)).ctx;
	return { tp, acme, dir, ctx };
}

function depsFor(h: HandlerHarness, dir: FakeDirectory): SignInDeps {
	const { data, events } = h.config;
	const auth = Object.assign(Object.create(h.config.auth) as IAuthProvider, {
		directory: dir.asDirectory()
	});
	return {
		auth,
		orgs: data.orgs,
		projects: data.projects,
		permissions: data.permissions,
		groups: data.groups,
		provenance: data.provenance,
		apiTokens: data.apiTokens,
		events: events!,
		log: silentLog,
		directory: dir.asDirectory(),
		userProfile: data.userProfile,
		tenancy: 'multi',
		bootstrap: async (user) => {
			await data.ensureUser(S, user.id);
		}
	};
}

async function refresh(h: HandlerHarness, dir: FakeDirectory, ctx: RequestContext, group?: string) {
	const outcome = await refreshFromDirectory(depsFor(h, dir), ctx, { groupExternalId: group });
	if (outcome.kind !== 'done') throw new Error(`refresh ended ${outcome.kind}`);
	return outcome;
}

const disabled = async (h: HandlerHarness, userId: string) =>
	(await h.config.auth.getUser(userId))?.disabled ?? false;

describe('refreshFromDirectory', () => {
	it('creates missing users with the defaults and marks everyone seen as managed', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.defaults = { orgId: acme.acme.id, projectId: acme.acmeOrg.id, projectRole: 'viewer' };
		dir.people.set('ext-new', { email: 'new@acme.test' });
		dir.link(acme.bob.id, 'ext-bob');
		dir.group('g1', ['ext-new', 'ext-bob']);

		const result = await refresh(tp, dir, ctx);

		expect(result.created).toHaveLength(1);
		const created = result.created[0];
		expect(
			(await tp.config.data.projects.getProjectMember(S, acme.acmeOrg.id, created))?.role
		).toBe('viewer');
		expect(dir.linkOf(acme.bob.id)?.managed).toBe(true);
		expect(dir.linkOf(created)?.managed).toBe(true);
		expect(tp.events.some((e) => e.type === 'user.created' && e.userId === created)).toBe(true);
		expect(dir.summary).toMatchObject({ scope: 'all', created: 1, by: acme.alice.id });
	});

	it('a full refresh disables a managed user in no group; a never-managed direct assignee stays', async () => {
		const { tp, acme, dir, ctx } = await setup();
		const direct = await seedUser(tp, 'direct@acme.test');
		dir.link(acme.bob.id, 'ext-bob', { managed: true });
		dir.link(direct.id, 'ext-direct');
		dir.group('g1', []);

		const result = await refresh(tp, dir, ctx);

		expect(result.disabled).toEqual([acme.bob.id]);
		expect(await disabled(tp, acme.bob.id)).toBe(true);
		expect(dir.linkOf(acme.bob.id)?.disabledByDirectory).toBe(true);
		expect(await disabled(tp, direct.id)).toBe(false);
	});

	it('a one-group refresh disables nobody', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob', { managed: true });
		dir.group('g1', []);
		dir.group('g2', ['ext-bob']);

		const result = await refresh(tp, dir, ctx, 'g1');

		expect(result.scope).toBe('group');
		expect(result.disabled).toEqual([]);
		expect(await disabled(tp, acme.bob.id)).toBe(false);
	});

	it('a refresh with a failed group disables nobody', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob', { managed: true });
		dir.group('g1', []);
		dir.group('g2', ['ext-bob']);
		dir.groups.get('g2')!.fail = 'unavailable';

		const result = await refresh(tp, dir, ctx);

		expect(result.failedGroups).toEqual([{ externalId: 'g2', reason: 'unavailable' }]);
		expect(await disabled(tp, acme.bob.id)).toBe(false);
	});

	it('a full refresh with no linked group disables nobody', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob', { managed: true });

		await refresh(tp, dir, ctx);

		expect(await disabled(tp, acme.bob.id)).toBe(false);
	});

	it('ends with token_required before any write', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.token = false;
		dir.people.set('ext-new', { email: 'new@acme.test' });
		dir.link(acme.bob.id, 'ext-bob', { managed: true });
		dir.group('g1', ['ext-new']);

		const outcome = await refreshFromDirectory(depsFor(tp, dir), ctx);

		expect(outcome).toEqual({ kind: 'token_required' });
		expect(dir.summary).toBeNull();
		expect(await disabled(tp, acme.bob.id)).toBe(false);
		expect(dir.links).toHaveLength(1);
	});

	it('holds back the last instance admin and a sole owner', async () => {
		const { tp, acme, dir, ctx } = await setup();
		// Alice is the only instance admin; Carol is the only owner of her org.
		dir.link(acme.alice.id, 'ext-alice', { managed: true });
		const carol = await seedUser(tp, 'carol@solo.test');
		const org = await seedOrg(tp, { name: 'Solo', slug: 'solo', ownerId: carol.id });
		await seedOrgMember(tp, { orgId: org.id, userId: carol.id, role: 'owner' });
		dir.link(carol.id, 'ext-carol', { managed: true });
		dir.group('g1', []);

		const result = await refresh(tp, dir, ctx);

		expect(result.heldBack).toEqual(
			expect.arrayContaining([
				{ userId: acme.alice.id, reason: 'last_admin' },
				{ userId: carol.id, reason: 'sole_owner' }
			])
		);
		expect(await disabled(tp, acme.alice.id)).toBe(false);
		expect(await disabled(tp, carol.id)).toBe(false);
	});

	it('re-enables a user the directory disabled once they are back in a group', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob', { managed: true, disabledByDirectory: true });
		await tp.config.auth.disableUser(acme.bob.id);
		dir.group('g1', ['ext-bob']);

		const result = await refresh(tp, dir, ctx);

		expect(result.enabled).toEqual([acme.bob.id]);
		expect(await disabled(tp, acme.bob.id)).toBe(false);
	});

	it('disables again a managed user in no group after an admin enabled them', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob', { managed: true });
		dir.group('g1', []);
		await refresh(tp, dir, ctx);
		await tp.config.auth.enableUser!(acme.bob.id);
		dir.linkOf(acme.bob.id)!.disabledByDirectory = false;

		const result = await refresh(tp, dir, ctx);

		expect(result.disabled).toEqual([acme.bob.id]);
	});

	it('copies a renamed member’s new address', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob');
		dir.people.set('ext-bob', { email: 'bob@acme.test', username: 'robert@acme.test' });
		dir.group('g1', ['ext-bob']);

		await refresh(tp, dir, ctx);

		expect((await tp.config.auth.getUser(acme.bob.id))?.email).toBe('robert@acme.test');
	});

	it.each([
		['the freed address first', ['ext-bob', 'ext-dana']],
		['the taker first', ['ext-dana', 'ext-bob']]
	])('settles a reused address whichever is read first (%s)', async (_label, order) => {
		const { tp, acme, dir, ctx } = await setup();
		const dana = await seedUser(tp, 'dana@acme.test');
		// Bob gives up bob@ and Dana takes it.
		dir.link(acme.bob.id, 'ext-bob');
		dir.link(dana.id, 'ext-dana');
		dir.people.set('ext-bob', { email: '', username: 'robert@acme.test' });
		dir.people.set('ext-dana', { email: '', username: 'bob@acme.test' });
		dir.group('g1', order);

		const result = await refresh(tp, dir, ctx);

		expect(result.addressConflicts).toEqual([]);
		expect((await tp.config.auth.getUser(acme.bob.id))?.email).toBe('robert@acme.test');
		expect((await tp.config.auth.getUser(dana.id))?.email).toBe('bob@acme.test');
	});

	it('reports a real conflict and changes nothing', async () => {
		const { tp, acme, dir, ctx } = await setup();
		dir.link(acme.bob.id, 'ext-bob');
		dir.people.set('ext-bob', { email: '', username: 'alice@acme.test' });
		dir.group('g1', ['ext-bob']);

		const result = await refresh(tp, dir, ctx);

		expect(result.addressConflicts).toEqual([acme.bob.id]);
		expect((await tp.config.auth.getUser(acme.bob.id))?.email).toBe('bob@acme.test');
		expect(dir.summary?.addressConflicts).toBe(1);
	});

	it('keeps the Selva group that follows a directory group in line with it', async () => {
		const { tp, acme, dir, ctx } = await setup();
		const now = new Date().toISOString();
		const groupId = crypto.randomUUID();
		await tp.config.data.groups!.createGroup(S, {
			id: groupId,
			orgId: acme.acme.id,
			name: 'Synced',
			directory: { provider: 'fake', externalId: 'g1' },
			grants: { orgRole: null, projects: [] },
			createdAt: now,
			createdBy: 'system',
			updatedAt: now,
			updatedBy: 'system'
		});
		await tp.config.data.groups!.setMembers(S, groupId, [acme.alice.id]);
		dir.link(acme.bob.id, 'ext-bob');
		dir.link(acme.alice.id, 'ext-alice');
		dir.group('g1', ['ext-bob']);

		await refresh(tp, dir, ctx);

		expect(await tp.config.data.groups!.listMembers(S, groupId)).toEqual([acme.bob.id]);
	});

	it('refuses a second refresh while one runs', async () => {
		const { tp, dir, ctx } = await setup();
		dir.group('g1', []);
		const deps = depsFor(tp, dir);
		const first = refreshFromDirectory(deps, ctx);
		const second = await refreshFromDirectory(deps, ctx);
		expect(second).toEqual({ kind: 'busy' });
		expect((await first).kind).toBe('done');
	});
});
