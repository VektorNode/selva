// Extraction IS validation: a `.gh` with no valid "Schema" output, or an
// unreachable compute server, throws here — which is what makes this the upload
// gate as well as the render path's fallback for un-cached or stale versions.

import { createHash } from 'node:crypto';
import {
	fetchParsedDefinitionIO,
	normalizeUISchemaCasing,
	readSchemaResults as readWrapper,
	type SchemaEndpointResult
} from '@selvajs/compute/grasshopper';
import {
	UI_SCHEMA_VERSION,
	type DocumentInventory,
	type ScriptSource,
	type UISchema
} from '@selvajs/schemas';
import type { ComputeServerConfig } from '@selvajs/platform';
import { applySavedValues, savedValuesFrom, type SavedValues } from './saved-values.js';
import { withTimeout } from './with-timeout.js';

/** One entry of the compute schema endpoint's response, typed to our `UISchema`. */
export type SchemaExtractionResult = SchemaEndpointResult<UISchema>;

/** Thin re-export of @selvajs/compute's unwrap, typed to `UISchema`. */
export function readSchemaResults(raw: unknown): SchemaExtractionResult[] {
	return readWrapper<UISchema>(raw);
}

/** Thrown when compute is reachable but the definition yields no usable schema. */
export class SchemaExtractionError extends Error {
	constructor(
		public readonly kind: 'unreachable' | 'invalid' | 'unsupported' | 'malformed',
		message: string
	) {
		super(message);
		this.name = 'SchemaExtractionError';
	}
}

/**
 * Rejects a schema whose keys are not camelCase by the time it reaches a consumer.
 *
 * Compute serializes the plugin's `UISchema` POCO, whose camelCase names live in
 * `[JsonProperty]` attributes. `Selva.gha` ILRepack-merges Newtonsoft, so those
 * attributes have type `Selva!Newtonsoft.Json.JsonPropertyAttribute`; a compute
 * server serializing with its OWN Newtonsoft does not recognize them, reads no
 * attributes, and falls back to raw CLR member names — `Inputs`, `Layout`.
 * Nothing throws on the wire: every consumer just reads `schema.inputs` as
 * undefined and renders a definition with no inputs.
 *
 * `postSchemaFormData` repairs that casing via `normalizeUISchemaCasing`, so a
 * schema fresh off the wire never trips this. It stays because schemas are also
 * PERSISTED: a row cached before the normalizer existed still holds PascalCase,
 * and it reaches consumers without passing through `postSchemaFormData` again.
 * A schema with no `inputs` in any casing lands here too. It is a backstop, not
 * the primary defense — which is why it names the missing key rather than telling
 * the operator to go update their compute server.
 *
 * Checked structurally rather than by plugin version, because the casing depends
 * on which assembly serialized the schema, not on any version number.
 */
export function assertCamelCaseSchema(schema: UISchema): void {
	const raw = schema as unknown as Record<string, unknown>;
	if (Array.isArray(raw.inputs)) return;

	const pascalKeys = ['Inputs', 'Outputs', 'Layout', 'SchemaVersion'].filter((k) => k in raw);
	if (pascalKeys.length > 0) {
		throw new SchemaExtractionError(
			'malformed',
			`Schema keys are PascalCase (found ${pascalKeys.join(', ')}), so every property name ` +
				`is wrong and the definition would render with no inputs. Compute serialized it with ` +
				`its own Newtonsoft instead of the one merged into Selva.gha. Fresh responses are ` +
				`normalized, so this is most likely a schema cached before that fix — re-save the ` +
				`definition version to re-extract it.`
		);
	}

	throw new SchemaExtractionError(
		'malformed',
		`Compute returned a schema with no 'inputs' array (got keys: ${Object.keys(raw)
			.slice(0, 12)
			.join(', ')}).`
	);
}

function parseSemver(version: string): [number, number, number] | null {
	const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
	return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/**
 * Orders a schema format version against the app's `UI_SCHEMA_VERSION`: -1 older, 0 current,
 * 1 newer, null unparseable. A missing version is older: plugins before 2.12.0 emitted none.
 */
export function compareSchemaVersion(version: string | undefined): -1 | 0 | 1 | null {
	if (!version) return -1;
	const extracted = parseSemver(version);
	const supported = parseSemver(UI_SCHEMA_VERSION);
	if (!extracted || !supported) return null;
	for (let i = 0; i < 3; i++) {
		if (extracted[i] !== supported[i]) return extracted[i] < supported[i] ? -1 : 1;
	}
	return 0;
}

/** An older minor or patch of the app's own major: a minor bump only adds optional constructs. */
export function isOlderMinorSchemaVersion(version: string | undefined): boolean {
	const extracted = version ? parseSemver(version) : null;
	const supported = parseSemver(UI_SCHEMA_VERSION);
	if (!extracted || !supported || extracted[0] !== supported[0]) return false;
	return compareSchemaVersion(version) === -1;
}

/**
 * Rejects a schema from a NEWER plugin than this app was built against — its
 * shape may contain constructs the renderer doesn't know. Older (or missing)
 * versions pass: the compute-side C# migrator always emits its own current
 * version, and an older shape only lacks optional additions.
 */
export function assertSupportedSchemaVersion(schema: UISchema): void {
	if (compareSchemaVersion(schema.schemaVersion) === 1) {
		throw new SchemaExtractionError(
			'unsupported',
			`This definition was authored with a newer Selva plugin (schema format ${schema.schemaVersion}); ` +
				`this server supports schema format ≤ ${UI_SCHEMA_VERSION}. Update the server, or ` +
				`re-save the definition with a matching plugin version.`
		);
	}
}

/**
 * POSTs a multipart form to Rhino Compute's `/grasshopper/schema` endpoint (no
 * solve required). Throws 'unreachable' on a network failure or non-2xx. The
 * per-file `error` Compute reports on its 200-with-no-schemas case is left to
 * the caller — single-file and multi-file callers want different messages.
 */
export async function postSchemaFormData(
	formData: FormData,
	server: ComputeServerConfig
): Promise<SchemaExtractionResult[]> {
	const schemaUrl = new URL('/grasshopper/schema', server.serverUrl).toString();

	const headers: Record<string, string> = {};
	if (server.apiKey) {
		headers['RhinoComputeKey'] = server.apiKey;
	}

	let response: Response;
	try {
		response = await fetch(schemaUrl, {
			method: 'POST',
			headers,
			body: formData,
			redirect: 'error'
		});
	} catch (err) {
		throw new SchemaExtractionError(
			'unreachable',
			`Compute server is unreachable: ${err instanceof Error ? err.message : String(err)}`
		);
	}

	if (!response.ok) {
		throw new SchemaExtractionError(
			'unreachable',
			`Schema endpoint returned ${response.status}: ${response.statusText}`
		);
	}

	// Normalize here rather than in each caller: the upload/validation route reads
	// `postSchemaFormData` directly, so a fix applied only inside
	// `fetchSchemaFromCompute` would leave that path serving PascalCase schemas.
	const results = readSchemaResults(await response.json());
	return results.map((result) => ({
		...result,
		schemas: result.schemas?.map((schema) => normalizeUISchemaCasing(schema))
	}));
}

/**
 * Throws `SchemaExtractionError` so callers can map to the right HTTP status:
 * 503 unreachable / 422 invalid or unsupported.
 */
export async function fetchSchemaFromCompute(
	definitionBytes: Uint8Array,
	server: ComputeServerConfig
): Promise<UISchema> {
	return (await fetchExtraction(definitionBytes, server)).schema;
}

/** A file's schema and, from a plugin that builds one, its inventory. */
export interface Extraction {
	schema: UISchema;
	inventory: DocumentInventory | null;
}

/** `fetchSchemaFromCompute` with the inventory Compute returns beside the schema. */
export async function fetchExtraction(
	definitionBytes: Uint8Array,
	server: ComputeServerConfig
): Promise<Extraction> {
	const formData = new FormData();
	const blob = new Blob([new Uint8Array(definitionBytes)], { type: 'application/octet-stream' });
	formData.append('file', blob, 'definition.gh');

	const results = await postSchemaFormData(formData, server);
	const schemas = results.flatMap((r) => r.schemas ?? []);

	if (schemas.length === 0) {
		// Compute answers 200 while reporting a per-file `error`, so the
		// !response.ok guard never fires for it. Surface that message verbatim: it
		// names the actual cause (bad Schema source, no embedded schema, ...),
		// which the generic fallback below cannot.
		const diagnosis = results.map((r) => r.error).filter(Boolean);
		if (diagnosis.length > 0) {
			throw new SchemaExtractionError('invalid', diagnosis.join('\n'));
		}

		throw new SchemaExtractionError(
			'invalid',
			'No schemas found in definition.\n\n' +
				'In Grasshopper, verify a Context Bake component with the output name "Schema" is present and wired to the solver.'
		);
	}

	assertSupportedSchemaVersion(schemas[0]);
	assertCamelCaseSchema(schemas[0]);
	const inventory = results.find((r) => r.schemas?.length)?.inventory;
	return { schema: schemas[0], inventory: isInventory(inventory) ? inventory : null };
}

// Shape check only: the plugin built it from the same wire schema. A malformed one is dropped, not
// fatal, because the schema alone still gates the upload.
function isInventory(value: unknown): value is DocumentInventory {
	const v = value as Partial<DocumentInventory> | null;
	return (
		!!v &&
		typeof v === 'object' &&
		Array.isArray(v.libraries) &&
		Array.isArray(v.components) &&
		Array.isArray(v.values) &&
		Array.isArray(v.scripts) &&
		typeof v.wires?.count === 'number'
	);
}

/**
 * How long an upload waits for the saved values, counted from its start. Compute takes tens of
 * seconds to open a large file, and the whole request has to stay under the 60 s many proxies
 * allow. A read still running when the upload answers keeps going, and `savedValuesLater` stores
 * its values on the version when it lands.
 */
const SAVED_VALUES_WAIT_MS = 45_000;

// Bounds the `/io` request itself, which outlives an upload that stopped waiting for it.
const SAVED_VALUES_TIMEOUT_MS = 120_000;

// A check and the upload that follows send the same bytes, so they share one `/io` read: a file
// too slow for the check's wait is read by the time the upload asks. Keyed by server and content.
const savedValueReads = new Map<string, Promise<SavedValues>>();
const SAVED_VALUE_READS_MAX = 32;

function readSavedValues(
	definitionBytes: Uint8Array,
	server: ComputeServerConfig
): Promise<SavedValues> {
	const digest = createHash('sha256').update(definitionBytes).digest('hex');
	const key = `${server.serverUrl}\n${digest}`;
	const running = savedValueReads.get(key);
	if (running) return running;

	const read = fetchParsedDefinitionIO(definitionBytes, {
		serverUrl: server.serverUrl,
		...(server.apiKey && { apiKey: server.apiKey }),
		timeoutMs: SAVED_VALUES_TIMEOUT_MS
	}).then((io) => savedValuesFrom(io.inputs));
	// A failed read is forgotten, so the next upload of the file asks again.
	read.catch(() => {
		if (savedValueReads.get(key) === read) savedValueReads.delete(key);
	});
	if (savedValueReads.size >= SAVED_VALUE_READS_MAX)
		savedValueReads.delete(savedValueReads.keys().next().value!);
	savedValueReads.set(key, read);
	return read;
}

export interface UploadExtraction extends Extraction {
	/** The saved values were not read, so `schema` carries the embedded defaults instead. */
	defaultsPending: boolean;
	/** The values saved in the file, to store on the version. Null while `defaultsPending`. */
	savedValues: SavedValues | null;
	/** The read still running when `defaultsPending`, to store its values once it lands. */
	savedValuesLater: Promise<SavedValues>;
}

/**
 * `fetchSchemaFromCompute` with the values saved in the file as input defaults, so the stored
 * schema renders without asking Compute again. The values are read beside the schema,
 * best-effort: only the schema gates the upload.
 */
export async function extractSchemaForUpload(
	definitionBytes: Uint8Array,
	server: ComputeServerConfig
): Promise<UploadExtraction> {
	const startedAt = Date.now();
	const values = readSavedValues(definitionBytes, server);

	const { schema, inventory } = await fetchExtraction(definitionBytes, server);
	const saved = await withTimeout(
		values,
		Math.max(0, SAVED_VALUES_WAIT_MS - (Date.now() - startedAt)),
		() => new Error('saved values not read in time')
	).catch(() => null);
	return {
		schema: saved ? applySavedValues(schema, saved) : schema,
		inventory,
		defaultsPending: !saved,
		savedValues: saved,
		savedValuesLater: values
	};
}

/**
 * The source of the named script components, read by Compute from a stored file. The inventory
 * keeps fingerprints only, so this is how a code diff gets the code. Throws 'unsupported' when the
 * server's plugin cannot read scripts.
 */
export async function fetchScriptSources(
	definitionBytes: Uint8Array,
	ids: readonly string[],
	server: ComputeServerConfig
): Promise<ScriptSource[]> {
	const form = new FormData();
	form.append('file', new Blob([new Uint8Array(definitionBytes)]), 'definition.gh');
	form.append('ids', ids.join(','));
	const headers: Record<string, string> = {};
	if (server.apiKey) headers['RhinoComputeKey'] = server.apiKey;

	let response: Response;
	try {
		response = await fetch(new URL('/grasshopper/scripts', server.serverUrl), {
			redirect: 'error',
			method: 'POST',
			headers,
			body: form
		});
	} catch (err) {
		throw new SchemaExtractionError(
			'unreachable',
			`Compute server is unreachable: ${err instanceof Error ? err.message : String(err)}`
		);
	}
	// A server without the endpoint answers 404; one whose plugin predates it, 422.
	if (response.status === 404 || response.status === 422) {
		throw new SchemaExtractionError(
			'unsupported',
			'This Compute server cannot read script source. Update the server and its Selva plugin.'
		);
	}
	if (!response.ok) {
		throw new SchemaExtractionError(
			'unreachable',
			`Scripts endpoint returned ${response.status}: ${response.statusText}`
		);
	}
	const body = (await response.json()) as ScriptSource[];
	return Array.isArray(body) ? body : [];
}
