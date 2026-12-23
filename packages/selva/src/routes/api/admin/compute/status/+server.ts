import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiError, ApiErrorCode } from '#lib/server/api-errors.js';
import { getComputeServerConfigStore } from '#lib/server/providers.server.js';
import { findServerById } from '@selvajs/platform';
import { requireManageCompute } from '#lib/server/access.server.js';
import { apiRoute } from '#lib/server/api/http.js';
import { classifyProbeFailure } from '@selvajs/compute/core';
import { openServerStats } from '#lib/server/compute/serverStats.server.js';
import {
	isCurrentInventory,
	lastInventory,
	rememberInventory,
	type ServerInventory
} from '#lib/server/compute/serverInventory.server.js';

/** The response for a server that can't be read, whatever stopped it. */
function unreachable(failure: {
	retryable: boolean;
	failureReason: string | null;
	failureSummary: string | null;
}) {
	return json({
		reachable: false,
		ready: false,
		...failure,
		...inventoryFields(null, false),
		activeChildren: null,
		asleep: false,
		idleSpanSeconds: null,
		limits: null
	});
}

function inventoryFields(inventory: ServerInventory | null, current: boolean) {
	const plugins = inventory?.plugins ?? {};
	const selvaVersion: string | null = plugins['Selva'] ?? null;
	return {
		rhinoVersion: inventory?.version?.rhino ?? null,
		computeVersion: inventory?.version?.compute ?? null,
		selvaInstalled: selvaVersion !== null,
		selvaVersion,
		plugins,
		inventoryReadAt: inventory ? new Date(inventory.readAt).toISOString() : null,
		inventoryCurrent: current
	};
}

/**
 * A server's state for the admin page. `?passive=1` reads only routes the rhino.compute proxy
 * answers itself, which neither start a child nor reset the idle clock, so it is safe to poll.
 * Without it (the operator's Check), the version and plugin inventory are read too, but only while
 * children already run: those routes reach a child, and on a sleeping server would start one.
 */
export const GET: RequestHandler = apiRoute(
	'Failed to read compute server status',
	async ({ url, locals }) => {
		requireManageCompute(locals);

		const serverId = url.searchParams.get('serverId');
		if (!serverId) apiError(400, ApiErrorCode.VALIDATION_FAILED, 'serverId required');
		const passive = url.searchParams.get('passive') === '1';

		// Admin route — read the full config; admin can probe any server. Only the
		// probed server's key is decrypted.
		const store = getComputeServerConfigStore();
		const config = await store.getConfig(locals.ctx!);
		const server = findServerById(config, serverId);
		if (!server) apiError(404, ApiErrorCode.NOT_FOUND, 'Server not found');

		const apiKey = server.hasApiKey
			? await store.getServerApiKey(locals.ctx!, server.id)
			: undefined;
		const { stats, misconfigured } = openServerStats(server.serverUrl, apiKey);
		if (!stats) {
			// Retrying can't help: the stored URL or key has to change first.
			return unreachable({
				retryable: false,
				failureReason: 'misconfigured',
				failureSummary: misconfigured
			});
		}
		try {
			const probe = await stats.probeServer();
			if (!probe.online) {
				const failure = classifyProbeFailure(probe);
				return unreachable({
					// `retryable: false` is the client's cue to stop polling: a refused
					// connection or a rejected key cannot resolve itself, and retrying it
					// for the full window leaves the operator staring at a spinner that
					// was never going to turn green.
					retryable: failure?.retryable ?? true,
					failureReason: failure?.verdict ?? null,
					failureSummary: failure?.summary ?? null
				});
			}

			const [activeChildren, idleSpanSeconds, limits] = await Promise.all([
				stats.getActiveChildren({ initialize: false }),
				stats.getIdleSpan(),
				stats.getLimits()
			]);
			const deploymentId = limits?.deploymentId ?? null;

			// No count means no pool to start: compute.geometry run directly has no `/activechildren`.
			const childrenRunning = activeChildren === null || activeChildren > 0;
			let inventory = lastInventory(server.id, server.serverUrl);
			let current = isCurrentInventory(inventory, deploymentId);
			if (!passive && childrenRunning && !current) {
				const [version, plugins] = await Promise.all([
					stats.getVersion(),
					stats.getInstalledPlugins('gh')
				]);
				// A child that has enumerated its add-ons always reports some: an empty or unread map
				// is a child still loading them.
				if (plugins !== null && Object.keys(plugins).length > 0) {
					inventory = { version, plugins, deploymentId, readAt: Date.now() };
					rememberInventory(server.id, server.serverUrl, inventory);
					current = true;
				}
			}

			const asleep = activeChildren === 0;
			return json({
				reachable: true,
				// The client's Check keeps polling until this: a sleeping server has nothing to load,
				// and a running one is ready once its inventory is read.
				ready: asleep || current,
				retryable: true,
				failureReason: null,
				failureSummary: null,
				...inventoryFields(inventory, current),
				activeChildren,
				asleep,
				idleSpanSeconds,
				limits
			});
		} catch {
			return json({
				reachable: false,
				ready: false,
				// An unclassified throw is not evidence the server is permanently down.
				retryable: true,
				failureReason: null,
				failureSummary: null,
				...inventoryFields(null, false),
				activeChildren: null,
				asleep: false,
				idleSpanSeconds: null,
				limits: null
			});
		} finally {
			await stats.dispose();
		}
	}
);
