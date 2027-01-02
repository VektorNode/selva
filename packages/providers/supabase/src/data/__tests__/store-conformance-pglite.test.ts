/**
 * The store conformance suites over PGlite, so they run without a live stack. The
 * `*-conformance.test.ts` files run them over real PostgREST and GoTrue.
 */

import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe } from 'vitest';
import {
	runDefinitionStoreConformance,
	runEventSinkConformance,
	runOrgStoreConformance,
	runProjectStoreConformance,
	runStoredFieldsConformance
} from '@selvajs/platform/testing';
import type { ClientBundle } from '../client.js';
import { SupabaseDataProvider } from '../SupabaseDataProvider.js';
import {
	migratedDb,
	seedOrg,
	seedOrgMember,
	seedProject,
	seedProjectMember,
	seedUser
} from './pglite-harness.js';
import { pgliteClientBundle } from './pglite-postgrest.js';

const AT_REST_KEY = Buffer.alloc(32, 7);

let db: PGlite;
let bundle: ClientBundle;

beforeAll(async () => {
	db = await migratedDb();
	bundle = pgliteClientBundle(db);
});

beforeEach(async () => {
	// The truncate reaches the singleton default row through its server reference.
	await db.exec(`
		truncate auth.users, selva.orgs cascade;
		insert into selva.compute_server_platform_default (singleton) values (true)
			on conflict do nothing;
	`);
});

const provider = () => SupabaseDataProvider.fromBundle(bundle, undefined, AT_REST_KEY);

async function plainUser() {
	const userId = await seedUser(db);
	return { userId, sessionToken: userId };
}

async function adminUser() {
	const user = await plainUser();
	await db.query(
		`update selva.user_profiles set platform_permissions = '{instance_admin}' where user_id = $1`,
		[user.userId]
	);
	return user;
}

describe('Supabase stores over PGlite', () => {
	runStoredFieldsConformance({
		name: 'SupabaseDataProvider',
		createProvider: provider,
		seedUser: () => seedUser(db)
	});

	runDefinitionStoreConformance({
		name: 'SupabaseDefinitionStore',
		createStore: () => provider().definitions,
		ctxIsolation: true,
		createScope: async () => {
			const owner = await adminUser();
			// Plain, not an instance admin: the ctx-isolation cases read as this user.
			const secondary = await plainUser();
			const org = await seedOrg(db, owner.userId);
			await seedOrgMember(db, org, secondary.userId, 'member');
			const projectId = await seedProject(db, org, owner.userId, { visibility: 'public' });
			await seedProjectMember(db, projectId, secondary.userId, 'editor');
			return {
				ownerId: owner.userId,
				ownerSessionToken: owner.sessionToken,
				projectId,
				secondaryProjectId: await seedProject(db, org, owner.userId, { visibility: 'public' }),
				privateProjectId: await seedProject(db, org, owner.userId),
				secondaryUserId: secondary.userId,
				secondaryUserSessionToken: secondary.sessionToken
			};
		},
		strictDenials: true,
		auditStamps: true,
		publicListing: true
	});

	runOrgStoreConformance({
		name: 'SupabaseOrgStore',
		createStore: () => provider().orgs,
		seedUser: adminUser,
		seedOutsider: plainUser,
		ctxIsolation: true,
		auditStamps: true,
		createCompanionStores: () => provider()
	});

	runProjectStoreConformance({
		name: 'SupabaseProjectStore',
		createStore: async () => {
			const owner = await adminUser();
			return {
				store: provider().projects,
				orgId: await seedOrg(db, owner.userId),
				otherOrgId: await seedOrg(db, owner.userId),
				ownerId: owner.userId,
				ownerSessionToken: owner.sessionToken
			};
		},
		seedUser: adminUser,
		seedOutsider: plainUser,
		ctxIsolation: true,
		strictDenials: true,
		auditStamps: true,
		orgScoping: true
	});

	runEventSinkConformance({
		name: 'SupabaseDataProvider',
		createProvider: (sink) => SupabaseDataProvider.fromBundle(bundle, sink, AT_REST_KEY),
		createActorId: adminUser,
		strictDenials: true,
		silentNoops: true
	});
});
