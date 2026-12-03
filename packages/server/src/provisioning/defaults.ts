import type {
	IDirectory,
	ILogger,
	IOrgStore,
	IProjectStore,
	NewUserDefaults,
	TenancyMode
} from '@selvajs/platform';
import { DEFAULT_ORG_PERMISSIONS, SYSTEM_CONTEXT as S } from '@selvajs/platform';
import { serializeOwnerChanges } from '../handlers/ownerChanges.js';

export interface DefaultsDeps {
	orgs: IOrgStore;
	projects: IProjectStore;
	log: ILogger;
}

/** The slug the setup bootstrap gives the project it seeds; a rename re-derives it. */
const SEEDED_PROJECT_SLUG = 'default';

/**
 * The saved defaults. Never saved under single tenancy: the only org and its `default` project
 * as `viewer`, written back so the admin page shows what applies. Null when there is no such
 * project; `/admin/directory` warns about that.
 */
export async function resolveNewUserDefaults(
	deps: DefaultsDeps & { directory: IDirectory; tenancy: TenancyMode }
): Promise<NewUserDefaults | null> {
	const saved = await deps.directory.getNewUserDefaults();
	if (saved !== undefined) return saved;
	if (deps.tenancy !== 'single') return null;

	const orgs = await deps.orgs.listOrgs(S, { limit: 2 });
	if (orgs.items.length !== 1) return null;
	const orgId = orgs.items[0].id;
	const project = await deps.projects.getProjectBySlug(S, orgId, SEEDED_PROJECT_SLUG);
	if (!project) return null;

	const filled: NewUserDefaults = { orgId, projectId: project.id, projectRole: 'viewer' };
	await deps.directory.setNewUserDefaults(filled);
	return filled;
}

/**
 * Org `member`, then the project role, each only where the user has no row yet. Hand rows
 * without a record: the reconcile never sees them, and an admin edits them like any other.
 * A project gone or moved to another org skips the whole step.
 */
export async function applyNewUserDefaults(
	deps: DefaultsDeps,
	userId: string,
	defaults: NewUserDefaults
): Promise<'applied' | 'skipped'> {
	const { orgId, projectId, projectRole } = defaults;
	const org = await deps.orgs.getOrg(S, orgId);
	const project = await deps.projects.getProject(S, projectId);
	if (!org || org.deletedAt || !project || project.deletedAt || project.orgId !== orgId) {
		deps.log.warn('New-user defaults point at a missing project; skipped', {
			userId,
			orgId,
			projectId
		});
		return 'skipped';
	}

	const now = new Date().toISOString();
	await serializeOwnerChanges(orgId, async () => {
		if (await deps.orgs.getOrgMember(S, orgId, userId)) return;
		await deps.orgs.addOrgMember(S, {
			orgId,
			userId,
			role: 'member',
			permissions: [...DEFAULT_ORG_PERMISSIONS.member],
			joinedAt: now,
			updatedAt: now,
			updatedBy: 'system',
			deletedAt: null
		});
	});
	await serializeOwnerChanges(projectId, async () => {
		if (await deps.projects.getProjectMember(S, projectId, userId)) return;
		await deps.projects.addProjectMember(S, {
			projectId,
			userId,
			role: projectRole,
			joinedAt: now,
			updatedAt: now,
			updatedBy: 'system',
			deletedAt: null
		});
	});
	return 'applied';
}
