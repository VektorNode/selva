// Every command the page sends, produced by the real client and compared with the fixture the
// plugin's parser is tested against (InboundMessageParserTests reads the same files).

import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGrasshopperSelvaSource } from '#lib/selva-source/grasshopper-selva-source.js';
import { createAppExportClient } from '../app-export-client';
import type { BridgeCommand, BridgeCommandType } from '../commands';
import { createGeometryPicksClient } from '../geometry-picks-client';
import { decodeHostFrame } from '../host-frame';
import { createHostFilesClient } from '../host-files-client';
import { WebSocketState } from '../websocket.svelte';

const fixturesDir = new URL('../../../../../schemas/fixtures/wire-inbound/', import.meta.url);

// Sent by scripts that drive the plugin, never by the page.
const scriptOnlyFixtures = ['read-layout.json', 'apply-layout.json'];

const kebab = (type: string) => type.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

const SESSION = 'session-fixture';
const session = () => SESSION;

class OpenSocket {
	static readonly OPEN = 1;
	static latest: OpenSocket;

	readyState = OpenSocket.OPEN;
	sent: (string | Blob)[] = [];
	onopen: (() => void) | null = null;
	onmessage: ((event: { data: string }) => void) | null = null;

	constructor() {
		OpenSocket.latest = this;
	}

	send(data: string | Blob) {
		this.sent.push(data);
	}
}

type Drivers = {
	[T in BridgeCommandType]: (ws: WebSocketState, command: BridgeCommand<T>) => unknown;
};

// What each test calls to send the command. Requests wait for a reply that never comes.
const drivers: Drivers = {
	valueUpdate: (ws, c) => {
		ws.sendValueUpdate(SESSION, c.values);
		vi.runOnlyPendingTimers();
	},
	requestCurrentValues: (ws) => ws.requestCurrentValues(SESSION),
	requestInitialData: (ws, c) => ws.requestInitialData(SESSION, { schemaOnly: c.schemaOnly }),
	saveSchema: (ws, c) => ws.saveSchema(SESSION, c.schema, c.baseSchemaHash),
	requestSyncPreview: (ws, c) => ws.requestSyncPreview(SESSION, c.schema),
	applySyncChanges: (ws, c) => ws.applySyncChanges(SESSION, c.changes),
	cancelSolve: (ws) => ws.sendCancelSolve(SESSION),
	selvaGetAccount: (ws) => createGrasshopperSelvaSource(ws).getAccount(SESSION),
	selvaConnect: (ws, c) => createGrasshopperSelvaSource(ws).connectInstance(SESSION, c.origin),
	selvaSignIn: (ws) => createGrasshopperSelvaSource(ws).signIn(SESSION),
	selvaUseApiKey: (ws) => createGrasshopperSelvaSource(ws).useApiKey(SESSION),
	selvaSignOut: (ws) => createGrasshopperSelvaSource(ws).signOut(SESSION),
	selvaListTargets: (ws) => createGrasshopperSelvaSource(ws).listTargets(SESSION),
	selvaUpload: (ws, c) => createGrasshopperSelvaSource(ws).upload(SESSION, c.request),
	selvaCancel: (ws) => createGrasshopperSelvaSource(ws).cancel(SESSION),
	hostSaveFile: (ws, c) =>
		void createHostFilesClient(ws, session, 1024).saveBlob(new Blob(['abc']), c.fileName),
	hostPickFile: (ws, c) =>
		void createHostFilesClient(ws, session, 1024).pickFile({ accept: c.accept.join(', ') }),
	pickGeometry: (ws, c) => void createGeometryPicksClient(ws, session).pickGeometry(c.paramId),
	clearGeometry: (ws, c) => createGeometryPicksClient(ws, session).clearGeometry(c.paramId),
	trigger: (ws, c) => ws.sendTrigger(SESSION, c.paramId),
	closeDefinition: (ws) => ws.closeDefinition(SESSION),
	editInGrasshopper: (ws) => ws.editInGrasshopper(SESSION),
	draftLayout: (ws, c) => ws.sendDraftLayout(SESSION, c.placements),
	exportApp: (ws, c) =>
		void createAppExportClient(ws, session).exportApp(c.name, c.key ?? '', c.icon),
	readAppIcon: (ws) => void createAppExportClient(ws, session).readIcon()
};

async function connected(): Promise<WebSocketState> {
	const ws = new WebSocketState('ws://localhost:8765');
	ws.setAuthSecret('secret', false);
	const connecting = ws.connect();
	OpenSocket.latest.onmessage?.({ data: JSON.stringify({ type: 'authenticated' }) });
	await connecting;
	OpenSocket.latest.sent = [];
	return ws;
}

describe('wire-inbound fixtures (cross-stack with C# InboundMessageParserTests)', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('WebSocket', OpenSocket);
		vi.spyOn(crypto, 'randomUUID').mockReturnValue('1' as ReturnType<typeof crypto.randomUUID>);
	});
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('every command has a fixture, and every fixture a command', () => {
		const expected = Object.keys(drivers).map((type) => `${kebab(type)}.json`);
		expect(readdirSync(fixturesDir).sort()).toEqual([...expected, ...scriptOnlyFixtures].sort());
	});

	it.each(Object.keys(drivers) as BridgeCommandType[])('the client sends %s', async (type) => {
		const fixture = JSON.parse(readFileSync(new URL(`${kebab(type)}.json`, fixturesDir), 'utf-8'));
		const ws = await connected();

		(drivers[type] as (ws: WebSocketState, command: unknown) => unknown)(ws, fixture);

		expect(OpenSocket.latest.sent).toHaveLength(1);
		const [sent] = OpenSocket.latest.sent;
		const message =
			typeof sent === 'string'
				? JSON.parse(sent)
				: decodeHostFrame(await sent.arrayBuffer())?.header;
		expect(message).toEqual(fixture);
	});
});
