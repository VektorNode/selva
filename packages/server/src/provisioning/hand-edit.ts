import type {
	ManagedTarget,
	OrgRole,
	PlatformPermission,
	ProjectRole,
	ProvenanceSource,
	RequestContext
} from '@selvajs/platform';
import { SYSTEM_CONTEXT as S, grantSourceId } from '@selvajs/platform';
import { apiError, ApiErrorCode } from '../api/index.js';
import type { ReconcileDeps } from './reconcile.js';
import { readRole, writeRole } from './reconcile.js';
import { effectiveRole } from './roles.js';

export type HandEdit =
	| { kind: 'set_role'; target: ManagedTarget; role: OrgRole | ProjectRole }
	| { kind: 'remove'; target: ManagedTarget };

export type HandEditOutcome =
	/** No record: the caller writes the row as it does today. */
	| { kind: 'unmanaged' }
	/** Baseline updated and the effective role written; the caller writes nothing. */
	| { kind: 'applied'; effective: OrgRole | ProjectRole }
	/** Removal refused: the sources that keep the row. */
	| { kind: 'managed'; sources: ProvenanceSource[] };

/**
 * A hand edit of a row a group or IdP role manages changes what the row would be by hand, not
 * the row itself: otherwise the next reconcile silently puts it back.
 *
 * Callers run it after their gates, inside the target's `serializeOwnerChanges`, before their
 * own store write. `ctx` is the editor, so the row's audit events name them.
 */
export async function applyHandEdit(
	deps: ReconcileDeps,
	userId: string,
	edit: HandEdit,
	ctx: RequestContext = S
): Promise<HandEditOutcome> {
	const { target } = edit;
	if (!deps.provenance || target.kind === 'platform') return { kind: 'unmanaged' };
	const record = await deps.provenance.get(S, userId, target);
	if (!record) return { kind: 'unmanaged' };

	if (edit.kind === 'remove') {
		if (record.sources.length > 0) return { kind: 'managed', sources: record.sources };
		await deps.provenance.delete(S, userId, target);
		return { kind: 'unmanaged' };
	}

	const effective = effectiveRole(edit.role, record.sources)!;
	const row = await readRole(deps, userId, target);
	if (row !== effective) await writeRole(deps, userId, target, row, effective, ctx);
	await deps.provenance.put(S, {
		...record,
		baseline: edit.role,
		updatedAt: new Date().toISOString()
	});
	return { kind: 'applied', effective };
}

/** "group F&E", "role Selva.Admin from entra": what an admin reads in a refusal. */
export async function describeSources(
	deps: Pick<ReconcileDeps, 'groups'>,
	sources: readonly ProvenanceSource[]
): Promise<string[]> {
	return Promise.all(
		sources.map(async ({ source }) => {
			if (source.kind === 'idp_role') return `role ${source.role} from ${source.provider}`;
			const group = await deps.groups?.getGroup(S, source.groupId);
			return `group ${group?.name ?? source.groupId}`;
		})
	);
}

/** 409 `MANAGED_MEMBERSHIP`, naming what keeps the row. */
export async function refuseManagedMembership(
	deps: Pick<ReconcileDeps, 'groups'>,
	sources: readonly ProvenanceSource[]
): Promise<never> {
	const names = await describeSources(deps, sources);
	const what = sources.every((s) => s.source.kind === 'group')
		? 'the group'
		: sources.every((s) => s.source.kind === 'idp_role')
			? 'the role in the identity provider'
			: 'those';
	return apiError(
		409,
		ApiErrorCode.MANAGED_MEMBERSHIP,
		`Granted by ${names.join(' and ')}. Change ${what} to remove it.`,
		undefined,
		{ sources: sources.map((s) => grantSourceId(s.source)).join(',') }
	);
}

/**
 * The permissions `next` would drop that an IdP role grants. Adding by hand is unaffected, and
 * a permission held by hand is never recorded, so it can always be dropped.
 */
export async function droppedManagedPermissions(
	deps: Pick<ReconcileDeps, 'provenance'>,
	userId: string,
	next: readonly PlatformPermission[]
): Promise<{ permission: PlatformPermission; sources: ProvenanceSource[] }[]> {
	if (!deps.provenance) return [];
	const records = await deps.provenance.listForUser(S, userId);
	return records.flatMap((r) =>
		r.target.kind === 'platform' && r.sources.length > 0 && !next.includes(r.target.permission)
			? [{ permission: r.target.permission, sources: r.sources }]
			: []
	);
}
