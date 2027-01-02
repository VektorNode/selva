/**
 * What the definition, version and project endpoints answer, for the handlers that build the
 * bodies and the clients that read them.
 *
 * Types only, and they describe the JSON as sent: dates are ISO strings, and a key whose value was
 * undefined is missing. A browser imports this with `import type`, or server code lands in its
 * bundle.
 */

import type {
	DefinitionRecord,
	DefinitionVersion,
	Page,
	Project,
	ProjectMember,
	ProjectRole
} from '@selvajs/platform';
import type {
	InventoryDiff,
	InventorySummary,
	InventoryWarning,
	LineOp,
	SchemaDiff,
	ScriptSource
} from '@selvajs/schemas';
import type { ManagedView } from '../provisioning/groups.js';

export type { DefinitionListItem } from '@selvajs/platform';

export type PageResponse<T> = Page<T>;

// ============================================================================
// Versions
// ============================================================================

export type VersionRef = Pick<DefinitionVersion, 'id' | 'versionNumber'>;

export type VersionSummary = Pick<
	DefinitionVersion,
	'id' | 'versionNumber' | 'uploadedAt' | 'uploadedBy' | 'changeNote'
>;

export type VersionListItem = Omit<DefinitionVersion, 'schema' | 'inventory' | 'savedValues'>;

export type VersionResponse = Omit<DefinitionVersion, 'schema' | 'inventory'>;

export interface PluginRequirement {
	name: string;
	version: string;
	/** Null when the server had not loaded it. */
	serverVersion: string | null;
}

/** What one file holds beyond its form, and what the server that read it lacked. */
export interface InventoryReading {
	summary: InventorySummary;
	warnings: InventoryWarning[];
	/** Each plugin the file was saved with, beside what the server had loaded when it read the file. */
	plugins: PluginRequirement[];
	/** The Selva plugin version on the server that read the file. */
	extractedWith: string;
}

/** An inventory reading compared with the version the file follows. */
export interface InventoryReport extends InventoryReading {
	/** Null without a base, or when `missing` says the base has no inventory yet. */
	diff: InventoryDiff | null;
	missing: 'base' | null;
}

interface ChangesAgainstBase {
	/** The version compared with. Null for the first version. */
	base: VersionRef | null;
	/** Null without a base, or when either side has no cached schema. */
	changes: SchemaDiff | null;
}

interface UploadChanges extends ChangesAgainstBase {
	/** Compute had not read the file's saved values in time, so `changes` leaves defaults out. */
	defaultsPending: boolean;
	/** Null when the Compute server or its plugin cannot read what is inside a file. */
	inventory: InventoryReport | null;
}

export interface CheckVersionResponse extends UploadChanges {
	schema: { name: string; inputs: number; outputs: number };
}

export interface UploadVersionResponse extends UploadChanges {
	version: Omit<DefinitionVersion, 'inventory'>;
}

export interface VersionChangesResponse extends ChangesAgainstBase {
	/** Absent for callers who may only run the definition; null when the version has none yet. */
	inventory?: InventoryReport | null;
}

export interface VersionScriptDiffResponse {
	base: VersionRef | null;
	before: ScriptSource | null;
	after: ScriptSource | null;
	lines: LineOp[];
}

// ============================================================================
// Definitions
// ============================================================================

export interface DefinitionResponse extends Omit<DefinitionRecord, 'sourceDocumentId'> {
	sourceDocumentId: string | null;
	/** Whether the caller can upload a version and make one live, scope included for a key. */
	canEdit: boolean;
	liveVersion: VersionSummary | null;
	draftVersion: VersionSummary | null;
}

export interface CreateDefinitionResponse {
	guid: string;
	version: Omit<DefinitionVersion, 'inventory'>;
	coverImage?: string;
}

export interface PublishDefinitionResponse {
	version: DefinitionVersion;
}

export interface DefinitionImageResponse {
	coverImage: string;
}

// ============================================================================
// Projects
// ============================================================================

export interface ProjectListItem extends Project {
	/** Whether `POST /definitions` would take this project from this caller. */
	canCreateDefinitions: boolean;
}

export interface ProjectResponse extends Project {
	/** The caller's own membership role. Null when access comes from elsewhere. */
	role: ProjectRole | null;
	canEdit: boolean;
	canSolve: boolean;
}

export interface ProjectMemberListItem extends ProjectMember {
	/** Null when the member never set one. */
	displayName: string | null;
	/** Present when a group or the directory decides this membership. */
	managed?: ManagedView;
}
