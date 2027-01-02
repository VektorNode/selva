import type { InventoryReading } from '@selvajs/server/api';
import { apiRequest } from '#lib/api-client.js';

/** Reads a stored version's inventory again. Answers what went wrong, or null. */
export async function refreshInventory(
	definitionGuid: string,
	versionId: string
): Promise<string | null> {
	const res = await apiRequest<InventoryReading>(
		`/api/v1/definitions/${definitionGuid}/versions/${versionId}/inventory`,
		{ method: 'POST' }
	);
	return res.ok ? null : res.message;
}
