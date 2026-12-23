/* eslint-disable */
/**
 * This file was automatically generated from packages/schemas/wire-schema.json.
 * DO NOT MODIFY IT BY HAND. Instead, modify the source JSON Schema file
 * and run `pnpm generate` at the repo root to regenerate it.
 */

import type { GeometryKind, ParamType } from './schema.js';

export type SolveEndedKind = 'ok' | 'blocked' | 'aborted' | 'error';
export type InventoryValueKind = 'slider' | 'panel' | 'toggle' | 'valueList' | 'persistent';

/**
 * Messages and runtime state the plugin, the Selva server and the browser exchange. Never saved into a .gh, so it carries no schemaVersion: the fixtures in fixtures/wire/ pin it instead.
 */
export interface SelvaWireSchema {
	[k: string]: unknown | undefined;
}
export interface DiscoveredInput {
	/**
	 * Grasshopper parameter instance GUID
	 */
	id: string;
	name: string;
	nickname: string;
	description: string;
	type: ParamType;
	default?: unknown;
	minimum?: number;
	maximum?: number;
	stepSize?: number;
	atLeast?: number;
	atMost?: number;
	treeAccess?: boolean;
	/**
	 * Key-value pairs for dropdown/selection options
	 */
	options?: {
		[k: string]: string | undefined;
	};
	/**
	 * File extensions the parameter accepts (e.g. ['.png', '.svg'] for an image input, geometry formats for a file input). Used to seed the file widget's accepted-formats default.
	 */
	acceptedFormats?: string[];
	/**
	 * Nickname of the directly enclosing Grasshopper group, if any. Used by the builder to offer 'Add by GH group' bulk import.
	 */
	groupName?: string;
	/**
	 * What a Get Geometry's type filter lets the user pick, read from the param on every scan, so it follows the filter. Empty for every other input, and for a filter that allows everything.
	 */
	geometryTypes?: GeometryKind[];
	[k: string]: unknown | undefined;
}
export interface DiscoveredOutput {
	/**
	 * Grasshopper component instance GUID
	 */
	id: string;
	nickname: string;
	description?: string;
	/**
	 * Output display type in UI: 'text' for text output, 'number' for numeric output, 'file' for downloadable files, 'chart' for rendered charts (e.g. Plotly), 'dynamicValueList' for computed value-list options routed back into a dynamic value list input
	 */
	type: 'text' | 'number' | 'file' | 'chart' | 'dynamicValueList';
	/**
	 * For 'dynamicValueList' outputs: the instance GUID (paramId) of the DynamicValueList input that this output's computed options populate.
	 */
	targetInputId?: string;
	/**
	 * Nickname of the directly enclosing Grasshopper group, if any. Used by the builder to offer 'Add by GH group' bulk import.
	 */
	groupName?: string;
}
export interface DiscoveredParameters {
	sessionId: string;
	timestamp: string;
	/**
	 * List of input parameters available for UI building
	 */
	inputs: DiscoveredInput[];
	/**
	 * List of output components available for UI building
	 */
	outputs: DiscoveredOutput[];
	[k: string]: unknown | undefined;
}
export interface SessionState {
	sessionId: string;
	active: boolean;
	lastUpdate: string;
	mode: 'builder' | 'preview';
	[k: string]: unknown | undefined;
}
export interface RuntimeValues {
	timestamp: string;
	values: {
		[k: string]: unknown | undefined;
	};
	[k: string]: unknown | undefined;
}
export interface SolveEvent {
	solveId: string;
	/**
	 * Per-solve, monotonic from 1. Lets a consumer drop late or duplicate delivery.
	 */
	seq: number;
	/**
	 * ISO-8601 UTC timestamp
	 */
	at: string;
	/**
	 * Event kind: solveStarted, solveEnded, diagnostic, progress, valueListUpdated, ...
	 */
	type: string;
	payload?: {
		[k: string]: unknown | undefined;
	};
}
export interface SolveDiagnostic {
	level: 'error' | 'warning' | 'remark';
	/**
	 * What the author wrote, transport decoration stripped.
	 */
	message: string;
	/**
	 * Nickname of the component that raised it.
	 */
	source?: string;
	/**
	 * Raised by a Selva Message component: the author chose to say this. Only these interrupt the user.
	 */
	isGate?: boolean;
}
export interface SolveOutcome {
	diagnostics: SolveDiagnostic[];
	/**
	 * A Message component raised an error, or the solve was aborted. The outputs are not a result.
	 */
	blocked: boolean;
	/**
	 * The solve was stopped before it finished.
	 */
	aborted: boolean;
	/**
	 * Output ids (the Context Bake's InstanceGuid) whose files a preview solve skipped. They are made by a full solve of the same inputs. Absent outside a preview.
	 */
	deferred?: string[];
}
export interface SolveStartedPayload {}
export interface SolveEndedPayload {
	kind: SolveEndedKind;
	/**
	 * The slowest components that ran in this solve, slowest first, at most five. Local solves only.
	 */
	slowest?: SlowComponent[];
}
export interface SlowComponent {
	/**
	 * The component's nickname.
	 */
	source: string;
	/**
	 * Milliseconds it spent in this solve.
	 */
	ms: number;
}
export interface ProgressPayload {
	/**
	 * What is progressing; one bar per source.
	 */
	source?: string;
	/**
	 * 0..1. Absent means indeterminate.
	 */
	fraction?: number;
	done?: number;
	total?: number;
	label?: string;
	/**
	 * 0..1: where `fraction` will be when the running step ends. With `stepMs`, lets a host fill the bar across the step instead of jumping at its end.
	 */
	nextFraction?: number;
	/**
	 * How long the running step took last time, in milliseconds. Absent before it has been timed.
	 */
	stepMs?: number;
}
export interface ValidationIssueMessage {
	paramId: string;
	/**
	 * warning = can still load, error = cannot load
	 */
	severity: 'warning' | 'error';
	message: string;
	details?: {
		expected?: string;
		actual?: string;
		[k: string]: unknown | undefined;
	};
}
export interface SelvaAccount {
	status: 'signedOut' | 'signingIn' | 'signedIn';
	/**
	 * The instance this account is for, normalised to an origin. Absent until the user names one.
	 */
	origin?: string;
	/**
	 * The origin's host as shown to the user: an internationalised name in punycode, so a look-alike domain is visible.
	 */
	host?: string;
	/**
	 * Instances this machine has signed in to before.
	 */
	knownOrigins: string[];
	user?: SelvaUser;
	org?: SelvaOrg;
	/**
	 * When the token stops working, ISO 8601.
	 */
	expiresAt?: string;
	/**
	 * What a pasted key can do beyond reading and uploading, e.g. `write:all`. Empty for a browser sign-in.
	 */
	extraScopes: string[];
	/**
	 * keychain: kept in the OS credential store across Rhino sessions. memory: lost when Rhino closes.
	 */
	storage: 'keychain' | 'memory';
	/**
	 * Selva accepted this key for uploading during this Rhino session. Upload is offered only when true; message says why when Selva refused it.
	 */
	verified?: boolean;
	/**
	 * Why the last sign-in or sign-out ended the way it did, when it needs saying.
	 */
	message?: string;
	/**
	 * Whether the instance takes a pasted Selva key. False on an instance that signs in with Microsoft Entra ID; absent from an older plugin, which means true.
	 */
	apiKeys?: boolean;
}
export interface SelvaUser {
	email: string;
	displayName?: string;
}
export interface SelvaOrg {
	id: string;
	name: string;
}
export interface SelvaTargets {
	origin: string;
	/**
	 * The key these targets were listed with. The upload request echoes it with origin, and the plugin refuses a mismatch.
	 */
	tokenId: string;
	/**
	 * Projects the user can create definitions in.
	 */
	projects: SelvaProject[];
	/**
	 * Selva would let this key create a project. False when the server doesn't say.
	 */
	canCreateProjects: boolean;
	suggestion?: SelvaVersionTarget;
	/**
	 * Other editable definitions uploaded from the same Grasshopper document.
	 */
	matches: SelvaVersionTarget[];
	defaults: SelvaDefinitionDefaults;
	file: SelvaUploadFile;
	/**
	 * Why nothing can be uploaded right now.
	 */
	blockedReason?: string;
}
export interface SelvaProject {
	id: string;
	name: string;
}
export interface SelvaVersionTarget {
	definitionGuid: string;
	displayName: string;
	projectName?: string;
	latestVersionNumber: number;
	liveVersionNumber?: number;
	/**
	 * The version this file last uploaded. Absent for a match found by document id.
	 */
	linkedVersionNumber?: number;
	/**
	 * Versions uploaded after linkedVersionNumber, newest first.
	 */
	newerVersions: SelvaVersionSummary[];
}
export interface SelvaVersionSummary {
	versionNumber: number;
	uploadedAt: string;
	byYou: boolean;
	changeNote?: string;
}
export interface SelvaDefinitionDefaults {
	displayName: string;
	description?: string;
	category?: string;
	tags: string[];
}
export interface SelvaUploadFile {
	name: string;
	sizeBytes: number;
}
export interface SelvaUploadRequest {
	kind: 'newDefinition' | 'newVersion';
	origin: string;
	tokenId: string;
	projectId?: string;
	/**
	 * Create a private project with this name and upload into it.
	 */
	newProjectName?: string;
	displayName?: string;
	description?: string;
	category?: string;
	tags?: string[];
	definitionGuid?: string;
	changeNote?: string;
	/**
	 * Point the definition's live channel at the new version. Off, it lands as the draft.
	 */
	makeLive: boolean;
}
export interface SelvaUploadProgress {
	/**
	 * uploading covers Selva checking the file on Rhino.Compute, which happens before it answers.
	 */
	stage: 'preparing' | 'creatingProject' | 'uploading' | 'publishing';
}
export interface SelvaUploadResult {
	ok: boolean;
	definitionGuid?: string;
	displayName?: string;
	versionNumber?: number;
	/**
	 * The new version is what users of the definition get.
	 */
	live: boolean;
	/**
	 * The definition's page on the instance.
	 */
	url?: string;
	error?: string;
	cancelled?: boolean;
}
export interface DocumentInventory {
	/**
	 * Selva plugin version that built it.
	 */
	extractedWith: string;
	libraries: InventoryLibrary[];
	components: InventoryComponent[];
	values: InventoryValue[];
	scripts: InventoryScript[];
	wires: InventoryWires;
	/**
	 * Objects the file holds that the Compute server could not create: their type is in no plugin it loaded, or in an older release of one that lacks it. Grasshopper drops them on load, so `components` never lists them. Absent from inventories built before it was read.
	 */
	unloaded?: InventoryUnloaded[];
}
export interface InventoryLibrary {
	/**
	 * GH_AssemblyInfo id. Empty GUID for Grasshopper itself.
	 */
	id: string;
	/**
	 * Plugin name.
	 */
	name: string;
	/**
	 * Plugin author.
	 */
	author: string;
	/**
	 * Version the author saved the file with.
	 */
	version: string;
	/**
	 * Part of Grasshopper or Rhino, so always present.
	 */
	core: boolean;
	/**
	 * Version loaded on the Compute server that built the inventory. Absent when the server has not loaded the plugin.
	 */
	serverVersion?: string;
}
export interface InventoryComponent {
	/**
	 * InstanceGuid: survives saves, so it matches the same object across versions.
	 */
	id: string;
	/**
	 * ComponentGuid of its type.
	 */
	type: string;
	/**
	 * Type name.
	 */
	name: string;
	/**
	 * Nickname, when it differs from the name.
	 */
	nickname?: string;
	/**
	 * Id of the library that provides it; empty when unknown.
	 */
	library?: string;
	/**
	 * An outdated component that Grasshopper only upgrades when the file is opened and re-saved.
	 */
	obsolete: boolean;
}
export interface InventoryValue {
	/**
	 * InstanceGuid of the object, or "componentId/i2" for data internalised in a component's input 2: headless loads regenerate some parameter ids.
	 */
	id: string;
	/**
	 * The component an input parameter belongs to.
	 */
	owner?: string;
	kind: InventoryValueKind;
	/**
	 * Nickname of the object, or "Component › Input".
	 */
	label: string;
	/**
	 * The value as text, cut at 500 characters. Empty when it looks like a secret.
	 */
	text: string;
	/**
	 * Hash of the full text, so a change past the cut is still seen.
	 */
	sha256: string;
	min?: number;
	max?: number;
	/**
	 * Names of the secret rules the text matched. Never the matched text.
	 */
	secrets?: string[];
}
export interface InventoryScript {
	id: string;
	/**
	 * Nickname of the component.
	 */
	label: string;
	/**
	 * csharp, python3, ironpython2, vb or unknown.
	 */
	language: string;
	/**
	 * Hash of the source.
	 */
	sha256: string;
	lineCount: number;
	/**
	 * First 8 hex characters of each line's sha256 (trailing whitespace trimmed), enough to count added and removed lines.
	 */
	lineHashes: string[];
	/**
	 * Names of the secret rules the source matched. Never the matched text.
	 */
	secrets: string[];
}
export interface InventoryWires {
	count: number;
	/**
	 * Hash of the sorted source→target id pairs.
	 */
	sha256: string;
}
export interface InventoryUnloaded {
	/**
	 * InstanceGuid, as the archive stores it.
	 */
	id: string;
	/**
	 * ComponentGuid of its type.
	 */
	type: string;
	/**
	 * Type name, as the archive stores it.
	 */
	name: string;
	/**
	 * Id of the library the archive says provides it; absent when the archive does not say.
	 */
	library?: string;
}
export interface ScriptSource {
	id: string;
	label: string;
	language: string;
	source: string;
}
