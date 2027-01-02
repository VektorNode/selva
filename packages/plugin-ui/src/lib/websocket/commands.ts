import type { SelvaUploadRequest, UISchema } from '@selvajs/schemas';
import type { DraftPlacement } from '#lib/features/builder/operations.js';
import type { SyncChange } from './messageSchemas';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- a command with no payload
type NoPayload = {};

/**
 * Every command the page sends the plugin, by message type, with what it carries besides
 * `sessionId`. The plugin's InboundMessageParser.cs reads the same messages; the fixtures in
 * packages/schemas/fixtures/wire-inbound/ hold the two together.
 */
export type BridgeCommandPayloads = {
	valueUpdate: { values: Record<string, unknown> };
	requestCurrentValues: NoPayload;
	requestInitialData: { schemaOnly?: boolean };
	/** `baseSchemaHash` is the hash of the canonical schema the draft was forked from. */
	saveSchema: { schema: UISchema; baseSchemaHash: string | null };
	requestSyncPreview: { schema: UISchema };
	applySyncChanges: { changes: SyncChange[] };
	cancelSolve: NoPayload;
	selvaGetAccount: NoPayload;
	selvaConnect: { origin: string };
	selvaSignIn: NoPayload;
	selvaUseApiKey: NoPayload;
	selvaSignOut: NoPayload;
	selvaListTargets: NoPayload;
	selvaUpload: { request: SelvaUploadRequest };
	selvaCancel: NoPayload;
	hostSaveFile: { requestId: string; fileName: string };
	hostPickFile: { requestId: string; accept: string[] };
	pickGeometry: { requestId: string; paramId: string };
	clearGeometry: { paramId: string };
	trigger: { paramId: string };
	closeDefinition: NoPayload;
	editInGrasshopper: NoPayload;
	draftLayout: { placements: DraftPlacement[] | null };
	/** `icon` is a base64 PNG. */
	exportApp: { requestId: string; name: string; key?: string; icon?: string };
	readAppIcon: { requestId: string };
};

export type BridgeCommandType = keyof BridgeCommandPayloads;

/** The command as it goes over the wire. */
export type BridgeCommand<T extends BridgeCommandType = BridgeCommandType> = {
	[K in T]: { type: K } & CommandData<K>;
}[T];

/** `hostSaveFile` is the header of a binary frame (host-frame.ts), never a text message. */
export type TextCommandType = Exclude<BridgeCommandType, 'hostSaveFile'>;

export type CommandData<T extends BridgeCommandType> = {
	sessionId: string;
} & BridgeCommandPayloads[T];

export type SendCommand = <T extends TextCommandType>(type: T, data: CommandData<T>) => void;
