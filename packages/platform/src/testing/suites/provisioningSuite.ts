/**
 * Adapter conformance suite for IProvisioning: what an identity provider's stored roles grant
 * through its role mapping.
 */

import { describe, it, expect } from 'vitest';
import type { IProvisioning } from '../../auth/index.js';
import type { PlatformPermission } from '../../permissions/types.js';
import { makeUuid } from './helpers.js';

export interface ProvisioningRoleMapping {
	appRole: string;
	platformPermissions: PlatformPermission[];
	org: { orgId: string; role: 'admin' | 'member' } | null;
}

export interface ProvisioningFixture {
	provisioning: IProvisioning;
	/** A user the provider knows, with no roles yet. */
	seedUser(): Promise<string>;
	/** Stores `roles` as the user's latest, as a sign-in would. */
	setRoles(userId: string, roles: readonly string[]): Promise<void>;
	/** Replaces the role mapping, as an admin saving it would. */
	setRoleMappings(mappings: readonly ProvisioningRoleMapping[]): Promise<void>;
}

export interface ProvisioningConformanceOptions {
	name: string;
	/** The id grants name as their source (`idp_role:<providerId>:<role>`). */
	providerId: string;
	/** What a fresh provider's mapping grants before any admin saved one, a row per role. */
	defaultMappings: readonly { appRole: string; permission: PlatformPermission }[];
	createFixture: () => Promise<ProvisioningFixture> | ProvisioningFixture;
}

const sorted = (ids: readonly string[]): string[] => [...ids].sort();

export function runProvisioningConformance(opts: ProvisioningConformanceOptions): void {
	const { name, providerId, defaultMappings, createFixture } = opts;

	describe(`IProvisioning conformance: ${name}`, () => {
		it('an unknown user gets nothing', async () => {
			const { provisioning } = await createFixture();
			expect(await provisioning.desiredGrants(makeUuid())).toEqual([]);
		});

		it('a user with no roles gets nothing', async () => {
			const fixture = await createFixture();
			const userId = await fixture.seedUser();
			expect(await fixture.provisioning.desiredGrants(userId)).toEqual([]);
		});

		it.each(defaultMappings.map((m) => [m.appRole, m] as const))(
			'the default mapping turns %s into its platform permission',
			async (_role, mapping) => {
				const fixture = await createFixture();
				const userId = await fixture.seedUser();
				await fixture.setRoles(userId, [mapping.appRole]);

				expect(await fixture.provisioning.desiredGrants(userId)).toEqual([
					{
						scope: 'platform',
						permission: mapping.permission,
						source: { kind: 'idp_role', provider: providerId, role: mapping.appRole }
					}
				]);
			}
		);

		it('recordRoles answers true on a change and false on the same set in another order', async () => {
			const fixture = await createFixture();
			const userId = await fixture.seedUser();

			expect(await fixture.provisioning.recordRoles(userId, ['B', 'A'])).toBe(true);
			expect(await fixture.provisioning.recordRoles(userId, ['A', 'B'])).toBe(false);
			expect(sorted(await fixture.provisioning.usersWithRole('A'))).toEqual([userId]);
			expect(await fixture.provisioning.recordRoles(userId, ['A'])).toBe(true);
			expect(await fixture.provisioning.usersWithRole('B')).toEqual([]);
		});

		it('a mapping with an org grants that org role, and never owner', async () => {
			const fixture = await createFixture();
			const orgId = makeUuid();
			await fixture.setRoleMappings([
				{ appRole: 'Org.Lead', platformPermissions: [], org: { orgId, role: 'admin' } }
			]);
			const userId = await fixture.seedUser();
			await fixture.setRoles(userId, ['Org.Lead', 'Unmapped.Role']);

			const grants = await fixture.provisioning.desiredGrants(userId);
			expect(grants).toEqual([
				{
					scope: 'org',
					orgId,
					role: 'admin',
					source: { kind: 'idp_role', provider: providerId, role: 'Org.Lead' }
				}
			]);
			expect(grants.some((g) => g.scope === 'org' && (g.role as string) === 'owner')).toBe(false);
		});

		it('usersWithRole lists exactly the users whose latest roles carry it', async () => {
			const fixture = await createFixture();
			const [a, b, c, d] = await Promise.all([
				fixture.seedUser(),
				fixture.seedUser(),
				fixture.seedUser(),
				fixture.seedUser()
			]);
			await fixture.setRoles(a, ['R']);
			await fixture.setRoles(b, ['R', 'X']);
			await fixture.setRoles(c, ['X']);
			await fixture.setRoles(d, ['R']);
			await fixture.setRoles(d, ['X']);

			expect(sorted(await fixture.provisioning.usersWithRole('R'))).toEqual(sorted([a, b]));
		});
	});
}
