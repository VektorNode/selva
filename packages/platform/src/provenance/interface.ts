import type { GrantSource } from '../auth/provisioning.js';
import type { RequestContext } from '../context.js';
import type { ManagedTarget, ProvenanceRecord } from './types.js';

/**
 * Why a managed org, project or platform grant exists. The reconcile reads and writes it; hand
 * edits of a managed row change its baseline.
 *
 * Written only with `SYSTEM_CONTEXT` after a gate has passed. Reads for member lists also run as
 * system and are filtered by the route.
 */
export interface IProvenanceStore {
	listForUser(ctx: RequestContext, userId: string): Promise<ProvenanceRecord[]>;
	get(ctx: RequestContext, userId: string, target: ManagedTarget): Promise<ProvenanceRecord | null>;
	/** Org targets and project targets of the org. */
	listForOrg(ctx: RequestContext, orgId: string): Promise<ProvenanceRecord[]>;
	listForProject(ctx: RequestContext, projectId: string): Promise<ProvenanceRecord[]>;
	/** Upsert by (userId, target). */
	put(ctx: RequestContext, record: ProvenanceRecord): Promise<void>;
	delete(ctx: RequestContext, userId: string, target: ManagedTarget): Promise<void>;
	/** Users whose records name `source`; for a reconcile after a group is deleted. */
	usersWithSource(ctx: RequestContext, source: GrantSource): Promise<string[]>;
	deleteForProject(ctx: RequestContext, projectId: string): Promise<void>;
	/** Org targets and project targets of the org. */
	deleteForOrg(ctx: RequestContext, orgId: string): Promise<void>;
	eraseUser(ctx: RequestContext, userId: string): Promise<void>;
}
