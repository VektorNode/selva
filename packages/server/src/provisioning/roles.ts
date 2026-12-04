import type { GrantSource, OrgRole, ProjectRole, ProvenanceSource } from '@selvajs/platform';
import { grantSourceId } from '@selvajs/platform';

type MembershipRole = OrgRole | ProjectRole;

// Org and project roles share one ladder: `member < admin < owner`, `viewer < editor < owner`.
const RANK: Record<MembershipRole, number> = {
	member: 1,
	viewer: 1,
	admin: 2,
	editor: 2,
	owner: 3
};

export function rank(role: MembershipRole | null | undefined): number {
	return role ? RANK[role] : 0;
}

/** The highest of the baseline and every source's role; null when there is none. */
export function effectiveRole(
	baseline: MembershipRole | null,
	sources: readonly ProvenanceSource[]
): MembershipRole | null {
	let best: MembershipRole | null = baseline;
	for (const { role } of sources) {
		if (role && rank(role) > rank(best)) best = role;
	}
	return best;
}

/** One source per source id, keeping the highest role when a source grants twice. */
export function mergeSources(sources: readonly ProvenanceSource[]): ProvenanceSource[] {
	const byId = new Map<string, ProvenanceSource>();
	for (const s of sources) {
		const id = grantSourceId(s.source);
		const prior = byId.get(id);
		if (!prior || rank(s.role) > rank(prior.role)) byId.set(id, s);
	}
	return [...byId.values()].sort((a, b) =>
		grantSourceId(a.source).localeCompare(grantSourceId(b.source))
	);
}

export function sourceIds(sources: readonly { source: GrantSource }[]): string[] {
	return sources.map((s) => grantSourceId(s.source));
}
