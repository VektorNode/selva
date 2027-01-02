/**
 * The fields each multipart endpoint takes: the JSON validators' counterpart in `bodies.ts`.
 *
 * `FormData` has no schema to derive a spec from, so the spec lists these, and the handler passes
 * them to `readForm`, which then only lets it read a field named here.
 */

export interface FormField {
	field: string;
	/** Whether the handler refuses a request without it. */
	required: boolean;
	description: string;
}

const definitionFile = {
	field: 'file',
	required: true,
	description: 'The `.gh` or `.ghx` file.'
} as const satisfies FormField;

const acceptMissingPlugins = {
	field: 'acceptMissingPlugins',
	required: false,
	description:
		'`true` uploads a file that needs a plugin, or a component, the Compute server lacks. Without it, such a file is refused with 422.'
} as const satisfies FormField;

export const CreateDefinitionFields = [
	definitionFile,
	{
		field: 'projectId',
		required: false,
		description:
			'Owning project. Without it, a project of the active organization that the caller can see; 400 when there is none.'
	},
	{ field: 'displayName', required: true, description: 'Human-readable name.' },
	{ field: 'description', required: false, description: 'Long description.' },
	{ field: 'category', required: false, description: 'Grouping label.' },
	{ field: 'tags', required: false, description: 'Comma-separated tags.' },
	{ field: 'image', required: false, description: 'Cover image.' },
	{
		field: 'coverImage',
		required: false,
		description:
			'URL of a cover image hosted elsewhere, at most 2,048 characters. Ignored when `image` is sent.'
	},
	{ field: 'computeServerId', required: false, description: 'Pin to a compute server.' },
	acceptMissingPlugins
] as const satisfies readonly FormField[];

export const UploadVersionFields = [
	definitionFile,
	{
		field: 'changeNote',
		required: false,
		description: 'Markdown, at most 10,000 characters. Longer is refused with 400.'
	},
	acceptMissingPlugins
] as const satisfies readonly FormField[];

export const CheckVersionFields = [definitionFile] as const satisfies readonly FormField[];

export const ExtractSchemaFields = [definitionFile] as const satisfies readonly FormField[];

export const DefinitionImageFields = [
	{ field: 'image', required: true, description: 'PNG, JPEG, WebP or GIF.' }
] as const satisfies readonly FormField[];

export const OrgAssetFields = [
	{ field: 'image', required: true, description: 'PNG, JPEG, WebP, GIF or SVG.' }
] as const satisfies readonly FormField[];
