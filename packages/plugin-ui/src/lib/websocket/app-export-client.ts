// "Export as app" for the builder. The plugin packs the open definition as a Selva app file
// (.slvx) and sends it back in one binary frame (host-frame.ts). Unlike the host-file messages,
// this works from a browser tab too: the page saves the file itself.

import type { SendCommand } from './commands';
import { createPendingRequests, type ReplySocket } from './pending-requests';

/** The slice of WebSocketState this needs; a fake stands in for it in tests. */
export interface AppExportSocket extends ReplySocket {
	readonly connected: boolean;
	send: SendCommand;
}

/** Failures worth showing the user as they are: the plugin's reason, or why it never answered. */
export class AppExportError extends Error {}

type Reply = { requestId: string } & (
	| { type: 'exportedApp'; body: ArrayBuffer }
	| { type: 'exportAppFailed'; error?: string | null }
	| { type: 'appIcon'; icon: string | null }
);

const NOT_CONNECTED = 'Not connected to Grasshopper.';
const CONNECTION_LOST = 'Lost the connection to Grasshopper before the app was exported.';
const NO_ANSWER = 'Grasshopper did not answer. If it is solving, try again when it has finished.';

// The plugin never answers a request it refuses or can't read, and it answers late while a solve
// holds Rhino's UI thread.
export const EXPORT_TIMEOUT_MS = 30_000;

// The remembered icon is a convenience: past this the dialog goes on without it.
export const ICON_TIMEOUT_MS = 5_000;

export function createAppExportClient(socket: AppExportSocket, getSessionId: () => string) {
	const pending = createPendingRequests<Reply>(socket, {
		replyTypes: ['exportedApp', 'exportAppFailed', 'appIcon'],
		connectionLost: () => new AppExportError(CONNECTION_LOST)
	});

	return {
		get connected() {
			return socket.connected;
		},

		/**
		 * The Selva app file. An empty `key` exports it unprotected; `icon` is a base64 PNG or
		 * null. Throws {@link AppExportError} when there is no file to save.
		 */
		async exportApp(name: string, key: string, icon: string | null = null): Promise<Blob> {
			if (!socket.connected) throw new AppExportError(NOT_CONNECTED);

			let timer: ReturnType<typeof setTimeout> | undefined;
			const timedOut = new Promise<never>((_, reject) => {
				timer = setTimeout(() => reject(new AppExportError(NO_ANSWER)), EXPORT_TIMEOUT_MS);
			});
			const answered = pending.request((requestId) =>
				socket.send('exportApp', {
					sessionId: getSessionId(),
					requestId,
					name,
					...(key ? { key } : {}),
					...(icon ? { icon } : {})
				})
			);

			try {
				const reply = await Promise.race([answered, timedOut]);
				if (reply.type !== 'exportedApp') {
					throw new AppExportError(
						(reply.type === 'exportAppFailed' && reply.error) || 'Could not export the app.'
					);
				}
				return new Blob([reply.body], { type: 'application/octet-stream' });
			} finally {
				clearTimeout(timer);
			}
		},

		/** The icon this definition's last export used, as a base64 PNG; null when none or no answer. */
		async readIcon(): Promise<string | null> {
			if (!socket.connected) return null;

			let timer: ReturnType<typeof setTimeout> | undefined;
			const timedOut = new Promise<null>((resolve) => {
				timer = setTimeout(() => resolve(null), ICON_TIMEOUT_MS);
			});
			const answered = pending
				.request((requestId) =>
					socket.send('readAppIcon', { sessionId: getSessionId(), requestId })
				)
				.then((reply) => (reply.type === 'appIcon' ? reply.icon : null))
				.catch(() => null);

			try {
				return await Promise.race([answered, timedOut]);
			} finally {
				clearTimeout(timer);
			}
		}
	};
}

export type AppExportClient = ReturnType<typeof createAppExportClient>;
