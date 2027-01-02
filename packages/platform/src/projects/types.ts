import type { ProjectRole, ProjectVisibility } from './schemas.js';

/**
 * Visibility:
 * - `public`   — any authenticated user can view/solve (cross-org gated by `ALLOW_CROSS_ORG_PUBLIC`)
 * - `org`      — any member of the parent organization
 * - `private`  — only listed `ProjectMember`s
 * - `platform` — instance-admin-managed; access via `IPlatformProjectGrantStore`
 */
export interface Project {
	id: string;
	orgId: string;
	name: string;
	slug: string;
	description?: string;
	visibility: ProjectVisibility;
	/** Transferable; distinct from `createdBy`. */
	ownerId: string;
	createdBy: string;
	updatedBy: string;
	/** Commons mode — only valid when `visibility='public'`. */
	autoJoinOnUpload: boolean;
	createdAt: string;
	updatedAt: string;
	deletedAt?: string | null;
}

/**
 * `undefined` leaves a field unchanged, `null` clears it.
 */
export interface ProjectPatch {
	name?: string;
	slug?: string;
	description?: string | null;
	visibility?: ProjectVisibility;
	autoJoinOnUpload?: boolean;
}

export interface ProjectMember {
	projectId: string;
	userId: string;
	role: ProjectRole;
	joinedAt: string;
	updatedAt: string;
	updatedBy: string;
	deletedAt?: string | null;
}
