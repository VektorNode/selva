/**
 * The acting org's record and roster.
 *
 * `requireActingOrg` is the tenancy gate on both: the URL `orgId` must equal
 * `ctx.actingOrgId`, so the URL alone never decides which tenant is read.
 */

import {
	apiError,
	ApiErrorCode,
	collection,
	parseListOptions,
	type ApiHandler
} from '../api/index.js';
import { SYSTEM_CONTEXT } from '@selvajs/platform';
import { requireActingOrg } from '../access/index.js';
import { managedViews } from '../provisioning/index.js';

/** The acting org's record — name, slug, and branding asset URLs. */
export const getOrg: ApiHandler = async (req) => {
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);

	const org = await req.deps.orgs.getOrg(ctx, orgId);
	if (!org) apiError(404, ApiErrorCode.NOT_FOUND, 'Organization not found');
	return { body: org };
};

/**
 * List the org's members. Any member of the acting org may read this — the
 * roster is what the team page renders, and `requireActingOrg` already confines
 * the read to the caller's own tenant.
 */
export const listOrgMembers: ApiHandler = async (req) => {
	const { ctx, orgId } = requireActingOrg(req, req.params.orgId);

	const page = await req.deps.orgs.listOrgMembers(ctx, orgId, parseListOptions(req.url));
	const { groups, provenance } = req.deps.data;
	if (!provenance) return collection(page);
	// As system: the gate above confines the read to the caller's org.
	const records = (await provenance.listForOrg(SYSTEM_CONTEXT, orgId)).filter(
		(r) => r.target.kind === 'org'
	);
	const managed = await managedViews(groups, records);
	return collection({
		...page,
		items: page.items.map((m) => {
			const view = managed.get(m.userId);
			return view ? { ...m, managed: view } : m;
		})
	});
};
