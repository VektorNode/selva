import type { ServerVersion } from '@selvajs/compute/grasshopper';

export interface ServerInventory {
	version: ServerVersion | null;
	/** Grasshopper add-ons, name to version. */
	plugins: Record<string, string>;
	/** The deployment the read came from; `null` when the server reports none. */
	deploymentId: string | null;
	readAt: number;
}

// `/version` and `/plugins` reach a child, which starts one on a sleeping server and resets its idle
// clock. What they last said is kept per server, so the admin page can show it without waking the
// server. Process memory only: a restart forgets it until the next read.
const inventories = new Map<string, ServerInventory & { serverUrl: string }>();

export function lastInventory(serverId: string, serverUrl: string): ServerInventory | null {
	const entry = inventories.get(serverId);
	return entry && entry.serverUrl === serverUrl ? entry : null;
}

export function rememberInventory(
	serverId: string,
	serverUrl: string,
	inventory: ServerInventory
): void {
	inventories.set(serverId, { ...inventory, serverUrl });
}

/**
 * Whether `inventory` describes the deployment running now. A server that reports no deployment
 * id can't say, so its inventory is never current.
 */
export function isCurrentInventory(
	inventory: ServerInventory | null,
	deploymentId: string | null
): inventory is ServerInventory {
	return inventory !== null && deploymentId !== null && inventory.deploymentId === deploymentId;
}
