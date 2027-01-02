/**
 * Adapter conformance suite for stored fields: every field of every record comes back from
 * every read, and every patchable field is written.
 *
 * The fixtures are typed `Required<...>` on purpose. A field added to a record doesn't compile
 * here until a fixture sets it, and then fails until each adapter maps it. Give a new field a
 * value its adapter would never default to, or a dropped one still passes.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import type {
	ApiToken,
	ComputeConfig,
	DefinitionRecord,
	DefinitionRecordPatch,
	DefinitionVersion,
	Group,
	IDataProvider,
	IGroupStore,
	IOrgStore,
	IProjectStore,
	Invite,
	OrgAssets,
	OrgComputeServer,
	OrgMember,
	OrgShareLink,
	Organization,
	PlatformComputeServer,
	Project,
	ProjectMember,
	RequestContext,
	ShareLink
} from '../../index.js';
import { makeSystemCtx, makeUuid, randomSlug } from './helpers.js';

export interface StoredFieldsConformanceOptions {
	name: string;
	createProvider: () => Promise<IDataProvider> | IDataProvider;
	/** Returns a fresh user id the adapter accepts in its user columns. */
	seedUser: () => Promise<string> | string;
	/** The adapter implements `groups`. */
	groups?: boolean;
}

/** Every field of a patch set to a value. */
type FullPatch<P> = { [K in keyof P]-?: NonNullable<P[K]> };
/** Every field a patch may clear. */
type FullClear<P> = { [K in keyof P as null extends P[K] ? K : never]-?: null };

type OrgPatch = FullPatch<Parameters<IOrgStore['updateOrg']>[2]>;
type ProjectPatch = FullPatch<Parameters<IProjectStore['updateProject']>[2]>;
type GroupPatch = FullPatch<Parameters<IGroupStore['updateGroup']>[2]>;

const CREATED_AT = '2026-02-03T04:05:06.789Z';
const UPDATED_AT = '2026-03-04T05:06:07.891Z';
const UPLOADED_AT = '2026-04-05T06:07:08.912Z';
const EXTRACTED_AT = '2026-05-06T07:08:09.123Z';
const FAR_FUTURE = '2199-06-07T08:09:10.234Z';

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T/;

/** Adapters spell the same instant differently (`Z`, `+00:00`), so timestamps compare in one form. */
function canonical(entity: object | null | undefined): Record<string, unknown> | null {
	if (!entity) return null;
	return Object.fromEntries(
		Object.entries(entity).map(([key, value]) => [
			key,
			typeof value === 'string' && ISO_TIMESTAMP.test(value) ? new Date(value).toISOString() : value
		])
	);
}

function expectStored(got: object | null | undefined, expected: object): void {
	expect(canonical(got)).toEqual(canonical(expected));
}

/** `expected` with the fields a store stamps on every write taken from what it returned. */
function withStamps<T extends { updatedAt: string }>(
	expected: T,
	got: { updatedAt: string } | null | undefined,
	updatedBy: string
): T {
	expect(Date.parse(got?.updatedAt ?? '')).toBeGreaterThan(Date.parse(expected.updatedAt));
	return { ...expected, updatedAt: got!.updatedAt, updatedBy };
}

export function runStoredFieldsConformance(opts: StoredFieldsConformanceOptions): void {
	const { name, createProvider, seedUser, groups = false } = opts;

	describe(`stored fields conformance: ${name}`, () => {
		let provider: IDataProvider;
		let owner: string;
		let creator: string;
		let editor: string;
		let orgId: string;
		/** Which rows a session may see is the other suites' subject, so these calls are system calls. */
		let ctx: RequestContext;

		beforeEach(async () => {
			provider = await createProvider();
			owner = await seedUser();
			creator = await seedUser();
			editor = await seedUser();
			ctx = makeSystemCtx(editor);
			orgId = (await createOrg()).id;
		});

		// ============================================================================
		// Fixtures
		// ============================================================================

		function orgFixture(): Required<Organization> {
			const assets: Required<OrgAssets> = {
				logo: 'https://cdn.test/logo.png',
				favicon: 'https://cdn.test/favicon.ico'
			};
			return {
				id: makeUuid(),
				name: 'Stored Org',
				slug: randomSlug('stored-org'),
				ownerId: owner,
				createdBy: creator,
				updatedBy: editor,
				assets,
				createdAt: CREATED_AT,
				updatedAt: UPDATED_AT,
				// Only a delete sets it, and then no read returns the row.
				deletedAt: null
			};
		}

		function projectFixture(): Required<Project> {
			const id = makeUuid();
			return {
				id,
				orgId,
				name: `Stored Project ${id}`,
				slug: `stored-${id}`,
				description: 'A stored description',
				visibility: 'public',
				ownerId: owner,
				createdBy: creator,
				updatedBy: editor,
				autoJoinOnUpload: true,
				createdAt: CREATED_AT,
				updatedAt: UPDATED_AT,
				// Only a delete sets it, and then no read returns the row.
				deletedAt: null
			};
		}

		function definitionFixture(
			projectId: string,
			computeServerId: string
		): Required<DefinitionRecord> {
			return {
				guid: makeUuid(),
				projectId,
				ownerId: owner,
				createdBy: creator,
				updatedBy: editor,
				computeServerId,
				solveCacheLimit: 17,
				displayName: 'Stored Definition',
				description: 'A stored description',
				category: 'Facades',
				tags: ['roof', 'timber'],
				coverImage: 'https://cdn.test/cover.png',
				status: 'draft',
				solveCount: 23,
				nextVersionNumber: 5,
				// A version names its definition, so neither pointer has a target yet.
				liveVersionId: null,
				draftVersionId: null,
				sourceDocumentId: makeUuid(),
				createdAt: CREATED_AT,
				updatedAt: UPDATED_AT,
				// Only a delete sets it, and then no read returns the row.
				deletedAt: null
			};
		}

		function versionFixture(
			definitionId: string,
			versionNumber: number
		): Required<DefinitionVersion> {
			return {
				id: makeUuid(),
				definitionId,
				versionNumber,
				fileExt: 'ghx',
				fileKey: `definitions/${definitionId}/versions/v${versionNumber}.ghx`,
				originalFilename: 'canopy.ghx',
				uploadedBy: creator,
				uploadedAt: UPLOADED_AT,
				changeNote: 'Wider canopy',
				schema: {
					id: 'stored-schema',
					name: 'Stored',
					inputs: [],
					outputs: []
				} as unknown as Required<DefinitionVersion>['schema'],
				schemaExtractedAt: EXTRACTED_AT,
				inventory: {
					extractedWith: '1.2.3.4',
					libraries: [],
					components: [],
					values: [],
					scripts: [],
					wires: { count: 3, sha256: 'abc' }
				},
				inventorySummary: { missingPlugins: ['Charts'], obsoleteComponents: 2 },
				savedValues: { width: 120, label: 'Front' }
			};
		}

		async function createOrg(): Promise<Required<Organization>> {
			const org = orgFixture();
			await provider.orgs.createOrg(ctx, org);
			return org;
		}

		async function createProject(): Promise<Required<Project>> {
			const project = projectFixture();
			await provider.projects.createProject(ctx, project);
			return project;
		}

		/** Two servers, so a definition can be moved from one to the other. */
		async function createComputeServers(): Promise<[string, string]> {
			const ids: [string, string] = [makeUuid(), makeUuid()];
			await provider.computeServer.savePlatformServers(
				ctx,
				ids.map((id) => ({
					id,
					scope: 'platform',
					sharedWith: 'all',
					label: id,
					serverUrl: 'http://compute.test'
				})),
				undefined
			);
			return ids;
		}

		async function createDefinition() {
			const project = await createProject();
			const [computeServerId, otherComputeServerId] = await createComputeServers();
			const definition = definitionFixture(project.id, computeServerId);
			await provider.definitions.create(ctx, definition);
			return { project, definition, otherComputeServerId };
		}

		// ============================================================================
		// Definitions
		// ============================================================================

		async function expectDefinitionOnEveryRead(expected: DefinitionRecord): Promise<void> {
			const { definitions } = provider;
			const { guid, projectId } = expected;
			const find = (page: { items: DefinitionRecord[] }) =>
				page.items.find((record) => record.guid === guid);

			expectStored(await definitions.get(ctx, guid), expected);
			expectStored((await definitions.getDefinitionsFor(ctx, [guid])).get(guid), expected);
			expectStored(find(await definitions.list(ctx, { projectIds: [projectId] })), expected);
			expectStored(find(await definitions.listByProject(ctx, projectId)), expected);
			expectStored(find(await definitions.listPublic(ctx, { orgId })), expected);
		}

		it('every DefinitionRecord field survives create, on every read', async () => {
			const { definition } = await createDefinition();
			await expectDefinitionOnEveryRead(definition);

			const live = versionFixture(definition.guid, 3);
			const draft = versionFixture(definition.guid, 4);
			await provider.definitions.createVersion(ctx, live);
			await provider.definitions.createVersion(ctx, draft);
			await provider.definitions.setLiveVersion(ctx, definition.guid, live.id);
			await provider.definitions.setDraftVersion(ctx, definition.guid, draft.id);

			const got = await provider.definitions.get(ctx, definition.guid);
			await expectDefinitionOnEveryRead({
				...withStamps(definition, got, editor),
				liveVersionId: live.id,
				draftVersionId: draft.id
			});
		});

		it('every DefinitionRecordPatch field is written, and nothing else changes', async () => {
			const { definition, otherComputeServerId } = await createDefinition();
			const otherProject = await createProject();
			const patch: FullPatch<DefinitionRecordPatch> = {
				displayName: 'Patched Definition',
				description: 'A patched description',
				category: 'Roofs',
				tags: ['steel'],
				coverImage: 'https://cdn.test/patched.png',
				projectId: otherProject.id,
				computeServerId: otherComputeServerId,
				solveCacheLimit: 29,
				status: 'published',
				ownerId: creator,
				sourceDocumentId: makeUuid()
			};
			await provider.definitions.update(ctx, definition.guid, patch);

			const got = await provider.definitions.get(ctx, definition.guid);
			expectStored(got, { ...withStamps(definition, got, editor), ...patch });
		});

		it('null clears every clearable DefinitionRecordPatch field, and nothing else', async () => {
			const { definition } = await createDefinition();
			const clear: FullClear<DefinitionRecordPatch> = {
				description: null,
				category: null,
				tags: null,
				coverImage: null,
				computeServerId: null,
				solveCacheLimit: null,
				sourceDocumentId: null
			};
			await provider.definitions.update(ctx, definition.guid, clear);

			const got = await provider.definitions.get(ctx, definition.guid);
			const cleared = Object.fromEntries(Object.keys(clear).map((key) => [key, undefined]));
			expectStored(
				// An adapter may store "no tags" as an empty list.
				{ ...got, tags: got?.tags?.length ? got.tags : undefined },
				{ ...withStamps(definition, got, editor), ...cleared }
			);
		});

		it('update ignores a field that is not in DefinitionRecordPatch', async () => {
			const { definition } = await createDefinition();
			const immutable: Required<
				Omit<DefinitionRecord, keyof DefinitionRecordPatch | 'updatedAt' | 'updatedBy'>
			> = {
				guid: makeUuid(),
				createdBy: owner,
				solveCount: 99,
				nextVersionNumber: 99,
				liveVersionId: makeUuid(),
				draftVersionId: makeUuid(),
				createdAt: FAR_FUTURE,
				deletedAt: FAR_FUTURE
			};
			const patch = { ...immutable, displayName: 'Patched Definition' };
			await provider.definitions.update(ctx, definition.guid, patch);

			const got = await provider.definitions.get(ctx, definition.guid);
			expectStored(got, {
				...withStamps(definition, got, editor),
				displayName: 'Patched Definition'
			});
		});

		it('every DefinitionVersion field survives createVersion, and lists leave out the blobs', async () => {
			const { definition } = await createDefinition();
			const version = versionFixture(definition.guid, 3);
			await provider.definitions.createVersion(ctx, version);

			expectStored(await provider.definitions.getVersion(ctx, version.id), version);

			const { schema: _schema, inventory: _inventory, savedValues: _values, ...listed } = version;
			const page = await provider.definitions.listVersions(ctx, definition.guid);
			expectStored(page.items[0], listed);
			const byDefinition = await provider.definitions.listVersionsFor(ctx, [definition.guid]);
			expectStored(byDefinition.get(definition.guid)?.[0], listed);
		});

		// ============================================================================
		// Orgs and projects
		// ============================================================================

		it('every Organization field survives create and patch', async () => {
			const org = await createOrg();
			expectStored(await provider.orgs.getOrg(ctx, org.id), org);
			expectStored(await provider.orgs.getOrgBySlug(ctx, org.slug), org);
			const page = await provider.orgs.listOrgs(ctx);
			expectStored(
				page.items.find((o) => o.id === org.id),
				org
			);

			const assets: Required<OrgAssets> = {
				logo: 'https://cdn.test/patched-logo.png',
				favicon: 'https://cdn.test/patched-favicon.ico'
			};
			const patch: OrgPatch = { name: 'Patched Org', slug: randomSlug('patched-org'), assets };
			await provider.orgs.updateOrg(ctx, org.id, patch);
			const got = await provider.orgs.getOrg(ctx, org.id);
			expectStored(got, { ...withStamps(org, got, editor), ...patch });
		});

		it('every OrgMember field survives addOrgMember', async () => {
			const member: Required<OrgMember> = {
				orgId,
				userId: creator,
				role: 'admin',
				permissions: ['manage_definitions'],
				joinedAt: CREATED_AT,
				updatedAt: CREATED_AT,
				updatedBy: editor,
				// Only a removal sets it, and then no read returns the row.
				deletedAt: null
			};
			await provider.orgs.addOrgMember(ctx, member);

			const got = await provider.orgs.getOrgMember(ctx, orgId, creator);
			// Adding is a write like any other, so the store may stamp the time itself.
			const expected = { ...member, updatedAt: got?.updatedAt };
			expectStored(got, expected);
			const page = await provider.orgs.listOrgMembers(ctx, orgId);
			expectStored(
				page.items.find((m) => m.userId === creator),
				expected
			);
			const byOrg = await provider.orgs.getOrgMembersFor(ctx, [orgId], creator);
			expectStored(byOrg.get(orgId), expected);
			const membership = await provider.orgs.findUserMembership(ctx, creator);
			expectStored(membership?.member, expected);
			expectStored(membership?.org, (await provider.orgs.getOrg(ctx, orgId))!);
		});

		it('every Project field survives create and patch', async () => {
			const project = await createProject();
			expectStored(await provider.projects.getProject(ctx, project.id), project);
			expectStored(await provider.projects.getProjectBySlug(ctx, orgId, project.slug), project);
			const page = await provider.projects.listProjects(ctx, orgId);
			expectStored(
				page.items.find((p) => p.id === project.id),
				project
			);

			const patch: ProjectPatch = {
				name: 'Patched Project',
				slug: randomSlug('patched-project'),
				description: 'A patched description',
				visibility: 'org',
				autoJoinOnUpload: false
			};
			await provider.projects.updateProject(ctx, project.id, patch);
			const got = await provider.projects.getProject(ctx, project.id);
			expectStored(got, { ...withStamps(project, got, editor), ...patch });
		});

		it('every ProjectMember field survives addProjectMember', async () => {
			const project = await createProject();
			const member: Required<ProjectMember> = {
				projectId: project.id,
				userId: creator,
				role: 'editor',
				joinedAt: CREATED_AT,
				updatedAt: CREATED_AT,
				updatedBy: editor,
				// Only a removal sets it, and then no read returns the row.
				deletedAt: null
			};
			await provider.projects.addProjectMember(ctx, member);

			const got = await provider.projects.getProjectMember(ctx, project.id, creator);
			// Adding is a write like any other, so the store may stamp the time itself.
			const expected = { ...member, updatedAt: got?.updatedAt };
			expectStored(got, expected);
			const page = await provider.projects.listProjectMembers(ctx, project.id);
			expectStored(
				page.items.find((m) => m.userId === creator),
				expected
			);
			const byProject = await provider.projects.getProjectMembersFor(ctx, [project.id], creator);
			expectStored(byProject.get(project.id), expected);
		});

		// ============================================================================
		// Compute servers
		// ============================================================================

		it('every compute config field survives a save, and a second save over it', async () => {
			const platformId = makeUuid();
			const orgServerId = makeUuid();
			const common = (label: string) => ({
				label,
				serverUrl: `http://${label}.test`,
				apiKey: `key-${label}`,
				// Derived from `apiKey`.
				hasApiKey: true
			});

			const saveAndRead = async (
				platform: Required<PlatformComputeServer>,
				orgServer: Required<OrgComputeServer>
			) => {
				const config: Required<ComputeConfig> = {
					servers: [platform, orgServer],
					defaultServerId: platformId,
					orgDefaults: { [orgId]: orgServerId }
				};
				const { computeServer } = provider;
				await computeServer.savePlatformServers(ctx, [platform], config.defaultServerId);
				await computeServer.saveOrgServers(ctx, orgId, [orgServer], config.orgDefaults[orgId]);

				const got = await computeServer.getConfig(ctx, { includeApiKeys: true });
				const servers = [platformId, orgServerId].map((id) => got.servers.find((s) => s.id === id));
				expect(got.servers).toHaveLength(2);
				expect({ ...got, servers }).toEqual(config);
			};

			await saveAndRead(
				{ id: platformId, scope: 'platform', sharedWith: [orgId], ...common('first') },
				{ id: orgServerId, scope: 'org', ownerOrgId: orgId, ...common('second') }
			);
			await saveAndRead(
				{ id: platformId, scope: 'platform', sharedWith: 'all', ...common('third') },
				{ id: orgServerId, scope: 'org', ownerOrgId: orgId, ...common('fourth') }
			);
		});

		// ============================================================================
		// Share links, invites, API tokens, groups
		// ============================================================================

		it('every ShareLink field survives create, on every read', async () => {
			const { definition, project } = await createDefinition();
			const link: Required<ShareLink> = {
				id: makeUuid(),
				definitionId: definition.guid,
				channel: 'draft',
				tokenHash: `hash-${makeUuid()}`,
				name: 'Demo for Acme',
				createdBy: creator,
				createdAt: CREATED_AT,
				expiresAt: FAR_FUTURE,
				// Only `revoke` sets it: a link is minted live.
				revokedAt: null,
				allowSolve: false,
				maxSolves: 42,
				solveCount: 7
			};
			const { shareLinks } = provider;
			await shareLinks.create(ctx, link);

			expectStored(await shareLinks.getById(ctx, link.id), link);
			expectStored(await shareLinks.getByTokenHash(ctx, link.tokenHash), link);
			expectStored((await shareLinks.listByDefinition(ctx, definition.guid)).items[0], link);

			const { tokenHash: _tokenHash, ...rest } = link;
			const onRoster: Required<OrgShareLink> = {
				...rest,
				definitionName: definition.displayName,
				projectId: project.id,
				projectName: project.name
			};
			expectStored((await shareLinks.listByOrg(ctx, orgId)).items[0], onRoster);

			await shareLinks.revoke(ctx, link.id);
			const revoked = await shareLinks.getById(ctx, link.id);
			expect(revoked?.revokedAt).toBeTypeOf('string');
			expectStored(revoked, { ...link, revokedAt: revoked?.revokedAt });
		});

		it('every Invite field survives create and markAccepted', async () => {
			// Only `markAccepted` sets the two accepted fields: an invite is minted pending.
			const invite: Required<Omit<Invite, 'acceptedAt' | 'acceptedByUserId'>> = {
				id: makeUuid(),
				tokenHash: `hash-${makeUuid()}`,
				email: 'invitee@test.local',
				orgId,
				orgRole: 'admin',
				orgPermissions: ['manage_projects'],
				platformPermissions: ['manage_compute'],
				invitedBy: creator,
				createdAt: CREATED_AT,
				expiresAt: FAR_FUTURE
			};
			await provider.invites.create(ctx, invite);
			expectStored(await provider.invites.getByTokenHash(ctx, invite.tokenHash), invite);
			expectStored((await provider.invites.listByOrg(ctx, orgId)).items[0], invite);

			await provider.invites.markAccepted(ctx, invite.id, editor);
			const accepted = (await provider.invites.listByOrg(ctx, orgId)).items[0];
			expect(accepted?.acceptedAt).toBeTypeOf('string');
			const expected: Required<Invite> = {
				...invite,
				acceptedAt: accepted!.acceptedAt!,
				acceptedByUserId: editor
			};
			expectStored(accepted, expected);
		});

		it('every ApiToken field survives create and revoke', async () => {
			const token: Required<ApiToken> = {
				id: makeUuid(),
				userId: owner,
				createdBy: creator,
				orgId,
				name: 'Stored token',
				tokenHash: `hash-${makeUuid()}`,
				scopes: ['read:all', `write:org:${orgId}`],
				createdAt: CREATED_AT,
				expiresAt: FAR_FUTURE,
				lastUsedAt: UPDATED_AT,
				// Only a revoke sets it: a token is minted live.
				revokedAt: null
			};
			const apiTokens = provider.apiTokens!;
			await apiTokens.create(ctx, token);

			const { tokenHash, ...summary } = token;
			expectStored(await apiTokens.getByTokenHash(ctx, tokenHash), token);
			expectStored(await apiTokens.get(ctx, token.id), summary);
			expectStored((await apiTokens.listByOrg(ctx, orgId)).items[0], summary);

			await apiTokens.revoke(ctx, token.id, 'owner');
			const revoked = await apiTokens.get(ctx, token.id);
			expect(revoked?.revokedAt).toBeTypeOf('string');
			expectStored(revoked, { ...summary, revokedAt: revoked?.revokedAt });
		});

		if (groups) {
			it('every Group field survives create, patch and clear', async () => {
				const store = provider.groups!;
				const group: Required<Group> = {
					id: makeUuid(),
					orgId,
					name: 'Stored Group',
					directory: { provider: 'entra', externalId: 'group-1' },
					grants: { orgRole: 'admin', projects: [{ projectId: makeUuid(), role: 'editor' }] },
					createdAt: CREATED_AT,
					createdBy: creator,
					updatedAt: UPDATED_AT,
					updatedBy: owner
				};
				await store.createGroup(ctx, group);
				expectStored(await store.getGroup(ctx, group.id), group);
				expectStored((await store.listGroups(ctx, orgId)).items[0], group);

				const patch: GroupPatch = {
					name: 'Patched Group',
					grants: { orgRole: 'member', projects: [{ projectId: makeUuid(), role: 'viewer' }] },
					directory: { provider: 'entra', externalId: 'group-2' },
					updatedBy: editor
				};
				await store.updateGroup(ctx, group.id, patch);
				const patched = await store.getGroup(ctx, group.id);
				expectStored(patched, { ...withStamps(group, patched, editor), ...patch });

				await store.updateGroup(ctx, group.id, { directory: null, updatedBy: editor });
				expect((await store.getGroup(ctx, group.id))?.directory).toBeNull();
			});
		}
	});
}
