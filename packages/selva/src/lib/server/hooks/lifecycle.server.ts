import { dev } from '$app/env';
import { resolveRetentionPolicy, startRetentionJanitor } from '@selvajs/server/ops';
import { wireHeaderAuthBootstrap } from '#lib/server/auth-bootstrap.server.js';
import { getBootHealth } from '#lib/server/bootHealth.server.js';
import { checkConfigAtBoot } from '#lib/server/config/boot.server.js';
import { env } from '#lib/server/env.js';
import { startStashJanitor } from '#lib/server/mcp/stash-instance.js';
import {
	getErrorReporter,
	getEventSink,
	getLogger,
	getSolveMetricSink,
	providers
} from '#lib/server/providers.server.js';
import { requestTiming } from '#lib/server/requestTiming.server.js';
import { findDeploymentDir, startUpdateOutcomeReconciler } from '#lib/server/selfUpdate.server.js';
import { closeAllSolveEventStreams } from '#lib/server/solveEvents/sse.server.js';

/** SvelteKit's `init`: once at server start, never in tests, which only import `handle`. */
export function startServer(): void {
	checkConfigAtBoot();
	requestTiming.markBooted();
	startStashJanitor();
	// Not in dev: Vite owns the signals there, and HMR would stack a listener per reload.
	if (!dev) {
		process.once('SIGINT', closeAllSolveEventStreams);
		process.once('SIGTERM', closeAllSolveEventStreams);
		process.once('sveltekit:shutdown', () => void exitAfterShutdown());
	}
}

const SHUTDOWN_FLUSH_MS = 3000;

/**
 * adapter-node closes the HTTP server on SIGINT or SIGTERM, emits this event and
 * then waits for the event loop to empty. Here it never does (limiter sweeps,
 * caches, the solve-event bus), so the process sat until pm2's kill timeout and
 * was SIGKILLed: ten seconds on every stop, restart and update, and the metric
 * sink's last batch lost. Bounded, so a dead database cannot hold the exit.
 */
async function exitAfterShutdown(): Promise<void> {
	const sink = getSolveMetricSink() as { close?: () => Promise<void> };
	try {
		await Promise.race([
			sink.close?.(),
			new Promise((resolve) => setTimeout(resolve, SHUTDOWN_FLUSH_MS))
		]);
	} catch {
		// Exiting anyway: a failed flush is not a reason to wait for the SIGKILL.
	} finally {
		process.exit(0);
	}
}

// Wired lazily on first real request, not at module import, so test files
// that import the hook don't trigger provider lookups before their fake
// providers are installed.
let headerAuthBootstrapWired = false;

// Same lazy-on-first-request reasoning as headerAuthBootstrapWired above.
// Result is cached in bootHealth.server.ts; `/api/health` awaits that promise.
let bootHealthKicked = false;

export function startOnFirstRequest(): void {
	if (!headerAuthBootstrapWired) {
		wireHeaderAuthBootstrap();
		headerAuthBootstrapWired = true;
	}

	if (!bootHealthKicked) {
		bootHealthKicked = true;
		void getBootHealth();
		startRetentionJanitor({
			data: providers.data,
			policy: resolveRetentionPolicy(env),
			logger: getLogger()
		});
		// Reconciles a self-update that was in flight when this process came up
		// into the audit log. No-op when no pending-update state file exists —
		// see selfUpdate.server.ts for the full lifecycle.
		const deploymentDir = findDeploymentDir(env);
		if (deploymentDir) {
			startUpdateOutcomeReconciler({
				deploymentDir,
				emit: (e) => getEventSink().emit(e),
				report: (err) => getErrorReporter().capture(err, { tags: { origin: 'selfUpdate' } })
			});
		}
	}
}
