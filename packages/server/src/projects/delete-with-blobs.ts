import {
	SYSTEM_CONTEXT,
	definitionPaths,
	listAll,
	orgPaths,
	walkPages,
	type IDefinitionStore,
	type IOrgStore,
	type IProjectStore,
	type IStorageProvider,
	type RequestContext
} from '@selvajs/platform';
import { reconcileProvisionedAccess, type ReconcileDeps } from '../provisioning/reconcile.js';

export interface BlobCleanupStores {
	projects: IProjectStore;
	definitions: IDefinitionStore;
	storage: IStorageProvider;
}

// As system: the caller is authorized by now, RLS can hide a project's definitions
// from them, and soft-deleted records no longer list, so this runs before the delete.
async function definitionPrefixes(
	definitions: IDefinitionStore,
	projectId: string
): Promise<string[]> {
	const all = await listAll((page) =>
		definitions.listByProject(SYSTEM_CONTEXT, projectId, {
			...page,
			includePending: true,
			includeArchived: true
		})
	);
	return all.map((d) => definitionPaths.prefix(d.guid));
}

/**
 * Deletes a project and hard-deletes its definitions' blobs. Records go first, for
 * the reason `DefinitionService.delete` gives: a failed wipe leaves orphans no
 * reader can reach, and the reverse leaves live records with their blobs gone.
 */
export async function deleteProjectWithBlobs(
	stores: BlobCleanupStores & { provisioning?: ReconcileDeps },
	ctx: RequestContext,
	projectId: string
): Promise<void> {
	const prefixes = await definitionPrefixes(stores.definitions, projectId);
	await stores.projects.deleteProject(ctx, projectId);
	for (const prefix of prefixes) await stores.storage.deletePrefix(prefix);
	if (stores.provisioning) await dropProjectGrants(stores.provisioning, projectId);
}

/**
 * The project's rows went with it. Its records and group grants go now, and the members of
 * those groups are reconciled: the org membership the grant implied may be gone with it. The
 * project store doesn't do this itself because the reconcile needs the list of groups.
 */
async function dropProjectGrants(deps: ReconcileDeps, projectId: string): Promise<void> {
	await deps.provenance?.deleteForProject(SYSTEM_CONTEXT, projectId);
	const groupIds = (await deps.groups?.removeProjectGrants(SYSTEM_CONTEXT, projectId)) ?? [];
	const users = new Set<string>();
	for (const groupId of groupIds) {
		for (const userId of await deps.groups!.listMembers(SYSTEM_CONTEXT, groupId)) users.add(userId);
	}
	for (const userId of users) await reconcileProvisionedAccess(deps, userId);
}

/** Deletes an org and hard-deletes its blobs, branding included: a logo can be personal data. */
export async function deleteOrgWithBlobs(
	stores: BlobCleanupStores & { orgs: IOrgStore },
	ctx: RequestContext,
	orgId: string
): Promise<void> {
	const prefixes = [orgPaths.prefix(orgId)];
	const projects = walkPages((page) => stores.projects.listProjects(SYSTEM_CONTEXT, orgId, page));
	for await (const page of projects) {
		for (const project of page.items) {
			prefixes.push(...(await definitionPrefixes(stores.definitions, project.id)));
		}
	}

	await stores.orgs.deleteOrg(ctx, orgId);
	for (const prefix of prefixes) await stores.storage.deletePrefix(prefix);
}
