import { actorOf, type IEventSink, type RequestContext } from '@selvajs/platform';
import type { SchemaClient } from './client.js';
import { mapPostgrestError } from './errors.js';
import { stampSoftDelete } from './rowStamp.js';

/**
 * Soft-deletes the live definitions of these projects and records a `definition.deleted` for
 * each. FK CASCADE only fires on a real DELETE, so every delete above a definition calls this.
 */
export async function softDeleteDefinitions(
	client: SchemaClient,
	events: IEventSink,
	ctx: RequestContext,
	projectIds: readonly string[]
): Promise<void> {
	if (projectIds.length === 0) return;
	const { data, error } = await client
		.from('definitions')
		.update(stampSoftDelete(ctx))
		.in('project_id', projectIds)
		.is('deleted_at', null)
		.select('guid');
	if (error) throw mapPostgrestError(error);
	for (const row of data ?? []) {
		await events.emit({
			type: 'definition.deleted',
			definitionId: row.guid,
			...actorOf(ctx)
		});
	}
}
