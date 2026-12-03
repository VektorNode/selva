import type { IdpRoleMapping, IProvisioning, ProvisionedGrant } from '@selvajs/platform';
import type { EntraConfigStore, EntraLinkStore } from './stores.js';

/** What the last `roles` claim grants through the role mapping. */
export class EntraProvisioning implements IProvisioning {
	constructor(
		private readonly links: EntraLinkStore,
		private readonly config: EntraConfigStore
	) {}

	async desiredGrants(userId: string): Promise<ProvisionedGrant[]> {
		const link = await this.links.byUserId(userId);
		if (!link || link.roles.length === 0) return [];
		const grants: ProvisionedGrant[] = [];
		for (const mapping of await this.config.roleMappings()) {
			if (!link.roles.includes(mapping.appRole)) continue;
			const source = { kind: 'idp_role' as const, provider: 'entra', role: mapping.appRole };
			for (const permission of mapping.platformPermissions) {
				grants.push({ scope: 'platform', permission, source });
			}
			if (mapping.org) {
				grants.push({ scope: 'org', orgId: mapping.org.orgId, role: mapping.org.role, source });
			}
		}
		return grants;
	}

	async usersWithRole(role: string): Promise<string[]> {
		return (await this.links.all()).filter((l) => l.roles.includes(role)).map((l) => l.userId);
	}

	roleMappings(): Promise<IdpRoleMapping[]> {
		return this.config.roleMappings();
	}

	setRoleMappings(mappings: readonly IdpRoleMapping[]): Promise<void> {
		return this.config.setRoleMappings(mappings);
	}
}
