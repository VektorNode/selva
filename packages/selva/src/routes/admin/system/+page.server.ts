import { fail } from '@sveltejs/kit';
import { hasPermission } from '@selvajs/platform';
import { flag } from '#lib/server/providers.server.js';
import { checkForUpdate } from '#lib/server/updateCheck.server.js';
import { DATA_FORMAT } from '#lib/server/dataFormat.server.js';
import { readChannel, writeChannel } from '#lib/server/releaseChannel.server.js';
import { asHttpError, requirePermission } from '#lib/server/access.server.js';
import {
	RATE_LIMIT_WINDOW_MS,
	RATE_LIMIT_MAX_REQUESTS,
	MAX_DEFINITION_FILE_SIZE,
	MAX_IMAGE_FILE_SIZE,
	COMPUTE_RESPONSE_MAX_BYTES,
	REMOTE_DEFINITION_MAX_BYTES,
	REMOTE_DEFINITION_FETCH_TIMEOUT_MS,
	REMOTE_DEFINITION_CACHE_TTL_MS,
	COMPUTE_DEFINITION_CACHE_BYTES,
	COMPUTE_SOLVE_CACHE_BYTES
} from '#lib/server/computeLimits.js';
import { computeRequestCap } from '#lib/server/compute/engine.server.js';
import { dev } from '$app/env';
import {
	getChangesSinceLastBoot,
	getConfigChecks,
	getConfigReport,
	getKeyRotation
} from '#lib/server/config/boot.server.js';
import { requestFacts } from '#lib/server/config/checks.js';
import { getBootHealth } from '#lib/server/bootHealth.server.js';
import pkg from '../../../../package.json';
import type { Actions, PageServerLoad } from './$types';

/**
 * System settings host the Update runner (`manage_updates`). Other panels
 * (platform-flag display, build/deploy metadata) are visible to anyone who
 * passed the layout-level `assertAnyPlatformPermission` gate.
 *
 * `version` comes from a build-time JSON import of this package's own
 * package.json — the runtime version IS the version we built with, and
 * after an admin update the new build embeds the new constant. No need to
 * shell out to `npm` or read node_modules at request time.
 */
export const load: PageServerLoad = async ({ locals, fetch, request, url, parent }) => {
	await parent();
	const ctx = locals.ctx;
	const canManageUpdates = ctx ? hasPermission(ctx, 'manage_updates') : false;
	// The on-demand health check endpoint is instance_admin-only; gate the UI
	// to match so we don't show a button that 403s.
	const isInstanceAdmin = ctx ? hasPermission(ctx, 'instance_admin') : false;

	const flags = {
		ALLOW_CROSS_ORG_PUBLIC: flag('ALLOW_CROSS_ORG_PUBLIC'),
		ALLOW_ORG_COMPUTE_OVERRIDE: flag('ALLOW_ORG_COMPUTE_OVERRIDE'),
		ALLOW_ORG_CREATION: flag('ALLOW_ORG_CREATION'),
		ALLOW_REMOTE_DEFINITIONS: flag('ALLOW_REMOTE_DEFINITIONS'),
		ENABLE_PLATFORM_PROJECTS: flag('ENABLE_PLATFORM_PROJECTS'),
		ENABLE_SHARING: flag('ENABLE_SHARING')
	};

	// Resolved compute/upload limits (computeLimits.ts is the single source of
	// truth — each value here reflects the env override or its default). Surfaced
	// read-only so operators can see what's enforced without reading the .env.
	const limits = {
		RATE_LIMIT_WINDOW_MS,
		RATE_LIMIT_MAX_REQUESTS,
		MAX_DEFINITION_FILE_SIZE,
		MAX_IMAGE_FILE_SIZE,
		COMPUTE_REQUEST_MAX_BYTES: computeRequestCap(),
		COMPUTE_RESPONSE_MAX_BYTES,
		REMOTE_DEFINITION_MAX_BYTES,
		REMOTE_DEFINITION_FETCH_TIMEOUT_MS,
		REMOTE_DEFINITION_CACHE_TTL_MS,
		COMPUTE_DEFINITION_CACHE_BYTES,
		COMPUTE_SOLVE_CACHE_BYTES
	};

	// The persisted release channel drives which dist-tag the update check (and
	// the runner) targets. Read it regardless of permission so the panel can show
	// it; only managers can change it via the action below.
	const channel = readChannel();

	// Only operators who can run updates need the registry check — skip the
	// npm round-trip for everyone else.
	const update = canManageUpdates
		? await checkForUpdate(fetch, channel)
		: {
				channel,
				current: null,
				latest: null,
				updateAvailable: false,
				downgrade: false,
				nodeCompatibility: {
					compatible: null,
					required: null,
					running: process.versions.node
				},
				dataCompatibility: { compatible: null, installed: DATA_FORMAT, target: null }
			};

	return {
		canManageUpdates,
		isInstanceAdmin,
		flags,
		limits,
		// Hosts, ports and addresses: instance admins only, like the health check.
		config: isInstanceAdmin ? await configView(request, url) : null,
		version: pkg.version,
		channel,
		update
	};
};

async function configView(request: Request, url: URL) {
	// Set only while SELVA_AT_REST_KEY_PREVIOUS is: what `--finish` would strand.
	const atRestOnPreviousKey = (await getBootHealth()).atRestSecrets?.onPreviousKey ?? null;
	const facts = requestFacts(request.headers, url);
	return {
		report: getConfigReport(),
		changes: getChangesSinceLastBoot(),
		rotation: getKeyRotation(),
		proxied: facts.proxied,
		checks: getConfigChecks({
			atRestOnPreviousKey,
			request: facts,
			computeRequestMaxBytes: computeRequestCap(),
			dev
		})
	};
}

export const actions: Actions = {
	// Persist the release channel. Switch-only: this does NOT trigger an update —
	// the operator then uses the Update runner to install from the chosen channel.
	setChannel: async ({ request, locals }) => {
		await asHttpError(() => requirePermission(locals, 'manage_updates'));
		const data = await request.formData();
		const channel = data.get('channel');
		if (channel !== 'stable' && channel !== 'beta') {
			return fail(400, { error: 'Invalid channel.' });
		}
		try {
			writeChannel(channel);
		} catch (e) {
			return fail(500, {
				error: `Could not persist the channel: ${e instanceof Error ? e.message : 'unknown error'}`
			});
		}
		return { channel };
	}
};
