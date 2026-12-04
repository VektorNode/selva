import { z } from 'zod';

/** Never `owner`: losing it because someone left a group would break the last-owner rules. */
export const GroupProjectRoleSchema = z.enum(['editor', 'viewer']);
export type GroupProjectRole = z.infer<typeof GroupProjectRoleSchema>;

export const GroupOrgRoleSchema = z.enum(['admin', 'member']);
export type GroupOrgRole = z.infer<typeof GroupOrgRoleSchema>;

export interface GroupGrants {
	/** Null: the group grants no org role of its own (project grants still imply `member`). */
	orgRole: GroupOrgRole | null;
	projects: { projectId: string; role: GroupProjectRole }[];
}

export interface Group {
	id: string;
	orgId: string;
	name: string;
	/** Null for a manual group. */
	directory: { provider: string; externalId: string } | null;
	grants: GroupGrants;
	createdAt: string;
	createdBy: string;
	updatedAt: string;
	updatedBy: string;
}
