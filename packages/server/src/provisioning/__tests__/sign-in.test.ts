import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	SYSTEM_CONTEXT as S,
	type AuthUser,
	type DirectoryLink,
	type DirectoryResult,
	type IAuthProvider,
	type IDirectory,
	type NewUserDefaults
} from '@selvajs/platform';
import { freshHarness, type HandlerHarness } from '../../__tests__/local-harness.js';
import { seedAcme, seedOrg, seedProject, seedUser, silentLog } from '../../testing/index.js';
import { completeOidcSignIn, type SignInDeps } from '../index.js';

let tp: HandlerHarness | null = null;

afterEach(async () => {
	vi.restoreAllMocks();
	if (tp) {
		await tp.cleanup();
		tp = null;
	}
});

const ENTRA_GROUP = 'entra-group-1';

interface FakeDirectory extends IDirectory {
	links: DirectoryLink[];
	answers: DirectoryResult<string[]>[];
	memberOfCalls: number;
	defaults: NewUserDefaults | null | undefined;
}

/** Just what the sign-in reads: linked groups, one `memberOf` answer per sign-in, links, defaults. */
function fakeDirectory(linkedGroups: string[] = [ENTRA_GROUP]): FakeDirectory {
	const dir = {
		id: 'fake',
		consentScopes: [],
		links: [] as DirectoryLink[],
		answers: [] as DirectoryResult<string[]>[],
		memberOfCalls: 0,
		defaults: undefined as NewUserDefaults | null | undefined,
		listLinkedGroups: async () =>
			linkedGroups.map((externalId) => ({
				externalId,
				displayName: externalId,
				nameSyncedAt: '',
				linkedAt: '',
				linkedBy: 'admin'
			})),
		memberOf: async (_userId: string, ids: readonly string[]) => {
			dir.memberOfCalls++;
			const answer = dir.answers.shift() ?? { ok: true, value: [] };
			return answer.ok ? { ok: true, value: answer.value.filter((g) => ids.includes(g)) } : answer;
		},
		getLink: async (userId: string) => dir.links.find((l) => l.userId === userId) ?? null,
		updateLink: async (userId: string, patch: Partial<DirectoryLink>) => {
			const link = dir.links.find((l) => l.userId === userId);
			if (link) Object.assign(link, patch);
		},
		getNewUserDefaults: async () => dir.defaults,
		setNewUserDefaults: async (d: NewUserDefaults | null) => {
			dir.defaults = d;
		}
	};
	return dir as unknown as FakeDirectory;
}

function withDirectory(auth: IAuthProvider, directory: IDirectory): IAuthProvider {
	return Object.assign(Object.create(auth) as IAuthProvider, { directory });
}

function depsFor(
	h: HandlerHarness,
	directory: IDirectory | undefined,
	extra: Partial<SignInDeps> = {}
): SignInDeps & { bootstrapped: AuthUser[] } {
	const { data, events } = h.config;
	const auth = directory ? withDirectory(h.config.auth, directory) : h.config.auth;
	const bootstrapped: AuthUser[] = [];
	return {
		auth,
		orgs: data.orgs,
		projects: data.projects,
		permissions: data.permissions,
		groups: data.groups,
		provenance: data.provenance,
		events: events!,
		log: silentLog,
		directory,
		userProfile: data.userProfile,
		tenancy: 'single',
		bootstrap: async (user) => {
			bootstrapped.push(user);
			await data.ensureUser(S, user.id);
		},
		bootstrapped,
		...extra
	};
}

async function signIn(
	deps: SignInDeps,
	userId: string,
	opts: { created?: boolean; emailVerified?: boolean; displayName?: string } = {}
) {
	const user = (await deps.auth.getUser(userId))!;
	return completeOidcSignIn(
		deps,
		{
			user: opts.displayName ? { ...user, metadata: { displayName: opts.displayName } } : user,
			sessionToken: 'session',
			created: opts.created,
			emailVerified: opts.emailVerified
		},
		{ setupProven: false }
	);
}

function link(userId: string, patch: Partial<DirectoryLink> = {}): DirectoryLink {
	return {
		userId,
		externalId: crypto.randomUUID(),
		kind: 'member',
		managed: false,
		disabledByDirectory: false,
		...patch
	};
}

async function seedDirectoryGroup(h: HandlerHarness, orgId: string, projectId: string) {
	const now = new Date().toISOString();
	const id = crypto.randomUUID();
	await h.config.data.groups!.createGroup(S, {
		id,
		orgId,
		name: 'Synced',
		directory: { provider: 'fake', externalId: ENTRA_GROUP },
		grants: { orgRole: null, projects: [{ projectId, role: 'editor' }] },
		createdAt: now,
		createdBy: 'system',
		updatedAt: now,
		updatedBy: 'system'
	});
	return id;
}

describe('completeOidcSignIn: new-user defaults', () => {
	it('applies the defaults on the first sign-in only', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg } = await seedAcme(tp);
		const dave = await seedUser(tp, 'dave@acme.test');
		const dir = fakeDirectory([]);
		dir.defaults = { orgId: acme.id, projectId: acmeOrg.id, projectRole: 'viewer' };
		const deps = depsFor(tp, dir);

		expect(await signIn(deps, dave.id, { created: true })).toEqual({ kind: 'ok' });
		expect((await tp.config.data.orgs.getOrgMember(S, acme.id, dave.id))?.role).toBe('member');
		expect((await tp.config.data.projects.getProjectMember(S, acmeOrg.id, dave.id))?.role).toBe(
			'viewer'
		);

		// A later sign-in adds nothing, even after an admin took the project row away.
		await tp.config.data.projects.removeProjectMember(S, acmeOrg.id, dave.id);
		await signIn(deps, dave.id);
		expect(await tp.config.data.projects.getProjectMember(S, acmeOrg.id, dave.id)).toBeNull();
	});

	it('fills unsaved defaults with the single org’s default project, but keeps a saved “none”', async () => {
		tp = await freshHarness();
		const owner = await seedUser(tp, 'owner@solo.test');
		const org = await seedOrg(tp, { name: 'Solo', slug: 'solo', ownerId: owner.id });
		const project = await seedProject(tp, {
			orgId: org.id,
			name: 'Default',
			slug: 'default',
			ownerId: owner.id,
			visibility: 'public'
		});
		const dir = fakeDirectory([]);
		const eve = await seedUser(tp, 'eve@solo.test');

		await signIn(depsFor(tp, dir), eve.id, { created: true });

		expect(dir.defaults).toEqual({ orgId: org.id, projectId: project.id, projectRole: 'viewer' });
		expect((await tp.config.data.projects.getProjectMember(S, project.id, eve.id))?.role).toBe(
			'viewer'
		);

		dir.defaults = null;
		const fay = await seedUser(tp, 'fay@solo.test');
		await signIn(depsFor(tp, dir), fay.id, { created: true });
		expect(dir.defaults).toBeNull();
		expect(await tp.config.data.orgs.getOrgMember(S, org.id, fay.id)).toBeNull();
	});

	it('skips defaults that point at a project of another org', async () => {
		tp = await freshHarness();
		const { acme } = await seedAcme(tp);
		const other = await seedOrg(tp, { name: 'Other', slug: 'other', ownerId: 'x' });
		const elsewhere = await seedProject(tp, {
			orgId: other.id,
			name: 'Elsewhere',
			slug: 'elsewhere',
			ownerId: 'x',
			visibility: 'public'
		});
		const dir = fakeDirectory([]);
		dir.defaults = { orgId: acme.id, projectId: elsewhere.id, projectRole: 'viewer' };
		const gus = await seedUser(tp, 'gus@acme.test');

		await signIn(depsFor(tp, dir), gus.id, { created: true });

		expect(await tp.config.data.orgs.getOrgMember(S, acme.id, gus.id)).toBeNull();
	});

	it('sets the display name from the IdP when the profile has none', async () => {
		tp = await freshHarness();
		const hal = await seedUser(tp, 'hal@acme.test');
		await signIn(depsFor(tp, fakeDirectory([])), hal.id, {
			created: true,
			displayName: 'Hal Example'
		});
		expect((await tp.config.data.userProfile.getProfile(S, hal.id))?.displayName).toBe(
			'Hal Example'
		);
	});
});

describe('completeOidcSignIn: bootstrap', () => {
	it('hands an unverified address to the bootstrap as no address at all', async () => {
		tp = await freshHarness();
		const guest = await seedUser(tp, 'guest@elsewhere.test');
		const member = await seedUser(tp, 'member@acme.test');
		const deps = depsFor(tp, fakeDirectory([]));

		await signIn(deps, guest.id, { emailVerified: false });
		await signIn(deps, member.id, { emailVerified: true });

		expect(deps.bootstrapped[0].email).toBeUndefined();
		expect(deps.bootstrapped[1].email).toBe('member@acme.test');
	});
});

describe('completeOidcSignIn: directory groups', () => {
	it('adds the user to the Selva group that follows their directory group, and marks them managed', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg, bob } = await seedAcme(tp);
		const groupId = await seedDirectoryGroup(tp, acme.id, acmeOrg.id);
		const dir = fakeDirectory();
		dir.links.push(link(bob.id));
		dir.answers.push({ ok: true, value: [ENTRA_GROUP] });

		await signIn(depsFor(tp, dir), bob.id);

		expect(await tp.config.data.groups!.listMembers(S, groupId)).toEqual([bob.id]);
		expect(dir.links[0].managed).toBe(true);
		expect((await tp.config.data.projects.getProjectMember(S, acmeOrg.id, bob.id))?.role).toBe(
			'editor'
		);
	});

	it('removes the user once the directory no longer lists them', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg, bob } = await seedAcme(tp);
		const groupId = await seedDirectoryGroup(tp, acme.id, acmeOrg.id);
		const dir = fakeDirectory();
		dir.answers.push({ ok: true, value: [ENTRA_GROUP] }, { ok: true, value: [] });
		const deps = depsFor(tp, dir);

		await signIn(deps, bob.id);
		await signIn(deps, bob.id);

		expect(await tp.config.data.groups!.listMembers(S, groupId)).toEqual([]);
		expect(await tp.config.data.projects.getProjectMember(S, acmeOrg.id, bob.id)).toBeNull();
	});

	it('a failed group read removes no one', async () => {
		tp = await freshHarness();
		const { acme, acmeOrg, bob } = await seedAcme(tp);
		const groupId = await seedDirectoryGroup(tp, acme.id, acmeOrg.id);
		const dir = fakeDirectory();
		dir.answers.push({ ok: true, value: [ENTRA_GROUP] }, { ok: false, reason: 'unavailable' });
		const deps = depsFor(tp, dir);

		await signIn(deps, bob.id);
		expect(await signIn(deps, bob.id)).toEqual({ kind: 'ok' });

		expect(await tp.config.data.groups!.listMembers(S, groupId)).toEqual([bob.id]);
	});

	it('reads the groups once per sign-in, for a directory-disabled user too', async () => {
		tp = await freshHarness();
		const { bob } = await seedAcme(tp);
		const dir = fakeDirectory();
		dir.links.push(link(bob.id, { managed: true, disabledByDirectory: true }));
		await tp.config.auth.disableUser(bob.id);
		dir.answers.push({ ok: true, value: [] });

		expect(await signIn(depsFor(tp, dir), bob.id)).toEqual({ kind: 'disabled' });
		expect(dir.memberOfCalls).toBe(1);
	});
});

describe('completeOidcSignIn: disabled users', () => {
	it('re-enables a user the directory disabled once they are back in a linked group', async () => {
		tp = await freshHarness();
		const { bob } = await seedAcme(tp);
		const dir = fakeDirectory();
		dir.links.push(link(bob.id, { managed: true, disabledByDirectory: true }));
		await tp.config.auth.disableUser(bob.id);
		dir.answers.push({ ok: true, value: [ENTRA_GROUP] });

		expect(await signIn(depsFor(tp, dir), bob.id)).toEqual({ kind: 'ok' });

		expect((await tp.config.auth.getUser(bob.id))?.disabled).toBeFalsy();
		expect(dir.links[0].disabledByDirectory).toBe(false);
		expect(dir.memberOfCalls).toBe(1);
	});

	it('refuses a user an admin disabled, whatever the directory says', async () => {
		tp = await freshHarness();
		const { bob } = await seedAcme(tp);
		const dir = fakeDirectory();
		dir.links.push(link(bob.id, { managed: true, disabledByDirectory: false }));
		await tp.config.auth.disableUser(bob.id);
		dir.answers.push({ ok: true, value: [ENTRA_GROUP] });
		const deps = depsFor(tp, dir);

		expect(await signIn(deps, bob.id)).toEqual({ kind: 'disabled' });
		expect((await tp.config.auth.getUser(bob.id))?.disabled).toBe(true);
		expect(deps.bootstrapped).toEqual([]);
	});

	it('refuses a disabled user when the provider has no directory', async () => {
		tp = await freshHarness();
		const { bob } = await seedAcme(tp);
		await tp.config.auth.disableUser(bob.id);
		expect(await signIn(depsFor(tp, undefined), bob.id)).toEqual({ kind: 'disabled' });
	});
});
