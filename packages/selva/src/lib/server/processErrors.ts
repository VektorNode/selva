export type ProcessErrorOrigin = 'uncaughtException' | 'unhandledRejection';

export interface ProcessErrorSink {
	report(origin: ProcessErrorOrigin, error: unknown): void;
	/** Resolves once pending reports are sent; may be cut off after `timeoutMs`. */
	flush(timeoutMs: number): Promise<unknown>;
}

const FLUSH_TIMEOUT_MS = 2000;

const INSTALLED_FLAG = '__selvaProcessErrorHooksRegistered';

/**
 * Reports errors thrown or rejected outside any request.
 *
 * An uncaught exception ends the process, so pm2 starts a healthy one. That exit has to be
 * explicit: registering an `uncaughtException` listener turns off Node's own.
 *
 * An unhandled rejection is only reported. One missing `await` must not kill every solve in
 * flight.
 */
export function installProcessErrorHooks(sink: ProcessErrorSink): void {
	// HMR evaluates the calling module again; the listeners must not stack.
	const globals = globalThis as Record<string, unknown>;
	if (globals[INSTALLED_FLAG]) return;
	globals[INSTALLED_FLAG] = true;

	process.on('unhandledRejection', (reason) => sink.report('unhandledRejection', reason));

	let exiting = false;
	process.on('uncaughtException', (error) => {
		// Armed before reporting, so a report or flush that fails or hangs can't stop the exit.
		if (!exiting) {
			exiting = true;
			setTimeout(() => process.exit(1), FLUSH_TIMEOUT_MS);
		}
		try {
			sink.report('uncaughtException', error);
			void sink.flush(FLUSH_TIMEOUT_MS).finally(() => process.exit(1));
		} catch {
			process.exit(1);
		}
	});
}
