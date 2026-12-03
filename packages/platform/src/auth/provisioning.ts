import type { PlatformPermission } from '../permissions/types.js';

/** Why a managed grant exists: a Selva group, or a role the identity provider asserts. */
export type GrantSource =
	{ kind: 'group'; groupId: string } | { kind: 'idp_role'; provider: string; role: string };

export type ProvisionedGrant =
	| { scope: 'platform'; permission: PlatformPermission; source: GrantSource }
	| { scope: 'org'; orgId: string; role: 'admin' | 'member'; source: GrantSource };

/**
 * Grants an identity provider derives from its own claims. The provider says what it wants;
 * the server's reconcile decides what to write and records the provenance.
 */
export interface IProvisioning {
	/**
	 * What the IdP's latest word on this user grants, through the role mapping. Empty for an
	 * unknown or unlinked user. Never project grants, never `owner`.
	 */
	desiredGrants(userId: string): Promise<ProvisionedGrant[]>;

	/** User ids whose stored claims carry `role`, for a reconcile after the mapping changes. */
	usersWithRole(role: string): Promise<string[]>;

	/** The mapping `desiredGrants` reads: the saved one, else the provider's default. */
	roleMappings(): Promise<IdpRoleMapping[]>;
	setRoleMappings(mappings: readonly IdpRoleMapping[]): Promise<void>;

	/**
	 * Stores `roles` as the user's latest word from the IdP. True when they differ from what was
	 * stored, so the caller reconciles only then. Order doesn't count.
	 */
	recordRoles(userId: string, roles: readonly string[]): Promise<boolean>;
}

/** What one IdP role grants. Never `owner`: the last-owner rules can't follow an IdP. */
export interface IdpRoleMapping {
	appRole: string;
	platformPermissions: PlatformPermission[];
	org: { orgId: string; role: 'admin' | 'member' } | null;
}

/** `group:<id>` or `idp_role:<provider>:<role>`: the form events and API details carry. */
export function grantSourceId(source: GrantSource): string {
	return source.kind === 'group'
		? `group:${source.groupId}`
		: `idp_role:${source.provider}:${source.role}`;
}
