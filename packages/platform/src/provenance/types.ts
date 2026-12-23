import type { GrantSource } from '../auth/provisioning.js';
import type { GroupOrgRole, GroupProjectRole } from '../groups/types.js';
import type { OrgRole } from '../organizations/schemas.js';
import type { PlatformPermission } from '../permissions/types.js';
import type { ProjectRole } from '../projects/schemas.js';

export type ManagedTarget =
	| { kind: 'org'; orgId: string }
	| { kind: 'project'; projectId: string; orgId: string }
	| { kind: 'platform'; permission: PlatformPermission };

export interface ProvenanceSource {
	source: GrantSource;
	/** The role this source grants. Absent for `platform` targets. */
	role?: GroupOrgRole | GroupProjectRole;
}

/** One per managed (user, target). A row without a record is a plain hand row. */
export interface ProvenanceRecord {
	userId: string;
	target: ManagedTarget;
	/**
	 * What the row would be by hand. Null: no row by hand. Always null for `platform`: a
	 * permission held by hand is never recorded, so it never becomes provider-owned.
	 */
	baseline: OrgRole | ProjectRole | null;
	sources: ProvenanceSource[];
	/** `platform` only: removal was held back because it would remove the last instance admin. */
	pendingRemoval?: boolean;
	updatedAt: string;
}
