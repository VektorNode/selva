export { DefinitionService, type CreateDefinitionRecord } from './definition-service.js';

export {
	fetchSchemaFromCompute,
	fetchExtraction,
	fetchScriptSources,
	extractSchemaForUpload,
	postSchemaFormData,
	assertSupportedSchemaVersion,
	isOlderMinorSchemaVersion,
	assertCamelCaseSchema,
	readSchemaResults,
	SchemaExtractionError
} from './schema-extraction.js';
export type { Extraction, SchemaExtractionResult, UploadExtraction } from './schema-extraction.js';

export { applySavedValues, savedValuesFromRecord, type SavedValues } from './saved-values.js';

export {
	createDefinitionLoader,
	DefinitionLoadError,
	isUsableCachedSchema,
	type DefinitionChannel,
	type DefinitionLoader,
	type DefinitionLoaderDeps,
	type DefinitionLoadErrorKind,
	type DefinitionLoadOptions,
	type LoadedDefinition
} from './load-for-render.js';

export {
	resolveAccessibleProjects,
	canCreateDefinitionInOrg,
	listVisibleDefinitions,
	listEditableDefinitionsByDocument,
	getVisibleDefinition,
	loadVisibleDefinition,
	mayUploadToDefinition,
	loadVisibleVersion,
	type VisibilityDeps,
	type VisibleDefinition,
	type AccessibleProjectSet,
	type ListVisibleDefinitionsResult
} from './visibility.js';
