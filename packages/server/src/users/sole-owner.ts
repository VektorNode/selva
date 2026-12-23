import type { IAuthProvider, IOrgStore, Organization } from '@selvajs/platform';
import { SYSTEM_CONTEXT, walkPages } from '@selvajs/platform';
import { orgHasAnotherOwner, serializeOwnerChanges } from '../handlers/ownerChanges.js';

export type SoleOwnerGuarded<T> =
	{ ok: true; value: T } | { ok: false; orgId: string; orgName: string };

/**
 * Runs `run` once the target is known not to be any org's only usable owner, holding each
 * owned org's member-change queue from the check to the end of `run`. Without the queue, an
 * owner stepping down while their co-owner is deleted each sees the other as the survivor.
 * Per process, like the queue.
 *
 * Erasing or disabling an org's only usable owner would leave nobody who can run it:
 * `canReclaim` needs an org owner or admin, so unlike a project there is no way back. The
 * caller has to hand the org over or delete it first, which is why this refuses rather than
 * picking a successor.
 *
 * Keep `run` short: every owned org's member changes wait on it.
 */
export async function withSoleOwnerGuard<T>(
	deps: { orgs: IOrgStore; auth: IAuthProvider },
	userId: string,
	run: () => Promise<T>
): Promise<SoleOwnerGuarded<T>> {
	// Sorted, so two guards over the same orgs queue in the same order.
	const owned = (await orgsOwnedBy(deps.orgs, userId)).sort((a, b) => a.id.localeCompare(b.id));
	const guarded = owned.reduceRight<() => Promise<SoleOwnerGuarded<T>>>(
		(inner, org) => () => serializeOwnerChanges(org.id, inner),
		async () => {
			for (const org of owned) {
				if (await orgHasAnotherOwner(deps, SYSTEM_CONTEXT, org.id, userId)) continue;
				return { ok: false, orgId: org.id, orgName: org.name };
			}
			return { ok: true, value: await run() };
		}
	);
	return guarded();
}

async function orgsOwnedBy(orgs: IOrgStore, userId: string): Promise<Organization[]> {
	const owned: Organization[] = [];
	for await (const page of walkPages((p) => orgs.listOrgs(SYSTEM_CONTEXT, p))) {
		const memberships = await orgs.getOrgMembersFor(
			SYSTEM_CONTEXT,
			page.items.map((o) => o.id),
			userId
		);
		owned.push(...page.items.filter((org) => memberships.get(org.id)?.role === 'owner'));
	}
	return owned;
}
