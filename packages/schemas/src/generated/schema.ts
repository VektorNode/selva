/* eslint-disable */
/**
 * This file was automatically generated from packages/schemas/ui-schema.json.
 * DO NOT MODIFY IT BY HAND. Instead, modify the source JSON Schema file
 * and run `pnpm generate` at the repo root to regenerate it.
 */

export type ParamType =
	| 'number'
	| 'integer'
	| 'boolean'
	| 'text'
	| 'valueList'
	| 'dynamicValueList'
	| 'file'
	| 'color'
	| 'generic'
	| 'geometry'
	| 'point'
	| 'line'
	| 'plane';
export type GeometryKind =
	| 'point'
	| 'pointCloud'
	| 'curve'
	| 'surface'
	| 'polysurface'
	| 'extrusion'
	| 'mesh'
	| 'subd'
	| 'block';
export type InputNumberLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'number';
	config?: NumberWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputTextLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'text';
	config?: TextWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputDropdownLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'dropdown';
	config: DropdownWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputDynamicValueListLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'dynamicValueList';
	config?: DynamicValueListWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputCheckboxLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'checkbox';
	config?: CheckboxWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputFileLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'file';
	config?: FileInputWidgetConfig;
	[k: string]: unknown | undefined;
};
export type InputColorLayoutItem = LayoutItemBase & {
	type: 'input';
	widgetType: 'color';
	config?: ColorWidgetConfig;
	[k: string]: unknown | undefined;
};
export type OutputTextLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'text';
	[k: string]: unknown | undefined;
};
export type OutputNumberLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'number';
	[k: string]: unknown | undefined;
};
export type OutputFileLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'file';
	config?: FileWidgetConfig;
	[k: string]: unknown | undefined;
};
export type OutputChartLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'chart';
	config?: ChartWidgetConfig;
	[k: string]: unknown | undefined;
};
export type OutputImageLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'image';
	config?: ImageWidgetConfig;
	[k: string]: unknown | undefined;
};
export type OutputDynamicValueListLayoutItem = LayoutItemBase & {
	type: 'output';
	widgetType: 'dynamicValueList';
	config: DynamicValueListOutputConfig;
	[k: string]: unknown | undefined;
};
export type LayoutItem =
	| InputNumberLayoutItem
	| InputTextLayoutItem
	| InputDropdownLayoutItem
	| InputDynamicValueListLayoutItem
	| InputCheckboxLayoutItem
	| InputFileLayoutItem
	| InputColorLayoutItem
	| OutputTextLayoutItem
	| OutputNumberLayoutItem
	| OutputFileLayoutItem
	| OutputChartLayoutItem
	| OutputImageLayoutItem
	| OutputDynamicValueListLayoutItem
	| LineBreakLayoutItem;
export type LayoutConfig = TabbedLayoutConfig | FlatLayoutConfig;
export type InputStructure = 'item' | 'list' | 'tree';
export type ModelUnits =
	| 'Microns'
	| 'Millimeters'
	| 'Centimeters'
	| 'Decimeters'
	| 'Meters'
	| 'Kilometers'
	| 'Mils'
	| 'Inches'
	| 'Feet'
	| 'Yards'
	| 'Miles';

/**
 * Schema definitions for Selva UI configuration
 */
export interface SelvaUISchema {
	[k: string]: unknown | undefined;
}
export interface VisibilityRule {
	/**
	 * Parameter ID to watch for changes
	 */
	paramId: string;
	/**
	 * Comparison operator. 'contains', 'containsAny', 'isEmpty', 'isNotEmpty' apply to array-valued params (e.g., checklist value lists).
	 */
	operator:
		| 'equals'
		| 'notEquals'
		| 'greaterThan'
		| 'lessThan'
		| 'greaterThanOrEqual'
		| 'lessThanOrEqual'
		| 'in'
		| 'notIn'
		| 'between'
		| 'matches'
		| 'contains'
		| 'containsAny'
		| 'isEmpty'
		| 'isNotEmpty';
	/**
	 * Value to compare against (used for equals, notEquals, greaterThan, lessThan, greaterThanOrEqual, lessThanOrEqual)
	 */
	value?: {
		[k: string]: unknown | undefined;
	};
	/**
	 * Array of values (used for 'in', 'notIn' operators, or [min, max] for 'between')
	 */
	values?: unknown[];
}
export interface VisibilityCondition {
	/**
	 * Evaluation mode: 'all' = AND (all rules must pass), 'any' = OR (at least one rule must pass)
	 */
	mode?: 'all' | 'any';
	/**
	 * List of rules to evaluate
	 *
	 * @minItems 1
	 */
	rules: [VisibilityRule, ...VisibilityRule[]];
	/**
	 * Action to apply when condition is met: 'show' makes visible and enabled, 'hide' removes from view, 'disable' makes visible but greyed out and non-interactive
	 */
	action?: 'show' | 'hide' | 'disable';
	/**
	 * Default value to set for the parameter when condition is met. The value should be compatible with the parameter type (number, string, boolean, etc.)
	 */
	defaultValue?: {
		[k: string]: unknown | undefined;
	};
}
export interface GroupVisibilityCondition {
	/**
	 * Evaluation mode: 'all' = AND (all rules must pass), 'any' = OR (at least one rule must pass)
	 */
	mode?: 'all' | 'any';
	/**
	 * List of rules to evaluate
	 *
	 * @minItems 1
	 */
	rules: [VisibilityRule, ...VisibilityRule[]];
	/**
	 * Action to apply when condition is met: 'show' makes group visible, 'hide' removes group from view
	 */
	action?: 'show' | 'hide';
}
export interface NumberWidgetConfig {
	minimum?: number;
	maximum?: number;
	stepSize?: number;
	placeholder?: string;
	renderAsSlider?: boolean;
	/**
	 * Unit shown after the value, e.g. "mm". Display only: the solve gets the bare number.
	 */
	unit?: string;
	/**
	 * Never show the min/max hint. Without it, a number box shows the hint beside its label while focused; sliders never show it.
	 */
	hideRange?: boolean;
}
export interface TextWidgetConfig {
	placeholder?: string;
	required?: boolean;
	/**
	 * Maximum character length for text input
	 */
	maxLength?: number;
	/**
	 * Regex pattern for validation (e.g., email, phone)
	 */
	pattern?: string;
	/**
	 * Custom error message shown when pattern validation fails
	 */
	customErrorMessage?: string;
}
export interface OptionMedia {
	/**
	 * Asset holding the option's icon (an OptionAsset with d).
	 */
	icon?: string;
	/**
	 * Asset holding the option's thumbnail (an OptionAsset with img).
	 */
	image?: string;
	/**
	 * Iconify name the icon was picked as (e.g. 'lucide:house'), so the builder can reopen the picker on it. Never rendered.
	 */
	iconName?: string;
}
export interface OptionAsset {
	/**
	 * SVG path data on a 24x24 grid, drawn as a stroke (width 2, round caps and joins, no fill). Rendered as a path's d attribute, never as markup.
	 */
	d?: string;
	/**
	 * Thumbnail as a base64 data URI. Only WebP, JPEG and PNG are accepted.
	 */
	img?: string;
	/**
	 * Thumbnail width in pixels
	 */
	w?: number;
	/**
	 * Thumbnail height in pixels
	 */
	h?: number;
}
export interface DropdownWidgetConfig {
	/**
	 * Key-value pairs for dropdown options
	 */
	options: {
		[k: string]: string | undefined;
	};
	required?: boolean;
	/**
	 * How to render the value list. 'dropdown' = single-select dropdown (value: string). 'checklist' = multi-select checkboxes (value: string[]); requires list access on the connected parameter. 'segmented' = single-select button row, shown as a dropdown when there are too many options to fit. 'tiles' = single-select grid of thumbnails.
	 */
	displayAs?: 'dropdown' | 'checklist' | 'segmented' | 'tiles';
	/**
	 * Icon and thumbnail per option, keyed by option name. Grasshopper owns options; this map is the author's and survives a re-sync. Names without an entry show text only.
	 */
	optionMedia?: {
		[k: string]: OptionMedia | undefined;
	};
}
export interface DynamicValueListWidgetConfig {
	/**
	 * Author-provided seed list (name -> value). Shown until computed options replace it. Empty/absent means the input is empty until the first solve produces options.
	 */
	defaultOptions?: {
		[k: string]: string | undefined;
	};
	/**
	 * What to render when there are no options yet (no defaultOptions and no computed options): 'hide' removes the field from view, 'show-empty' shows a disabled 'no options yet' control.
	 */
	emptyBehavior?: 'hide' | 'show-empty';
	/**
	 * How to render the value list. 'dropdown' = single-select (value: string). 'checklist' = multi-select (value: string[]). 'segmented' = single-select button row, shown as a dropdown when there are too many options to fit. 'tiles' = single-select grid of thumbnails.
	 */
	displayAs?: 'dropdown' | 'checklist' | 'segmented' | 'tiles';
	/**
	 * Icon and thumbnail per option, keyed by option name. Names without an entry show text only.
	 */
	optionMedia?: {
		[k: string]: OptionMedia | undefined;
	};
}
export interface DynamicValueListOutputConfig {
	/**
	 * The backend parameter's GUID (paramId) of the DynamicValueList input that this output's computed options populate.
	 */
	targetInputId: string;
}
export interface CheckboxWidgetConfig {
	/**
	 * 'checkbox' = a toggle whose value is sent with every solve. 'button' = a trigger: a press solves once with true, then the input goes back to false. A button holds no value in the form, so presets and value updates skip it.
	 */
	displayAs?: 'checkbox' | 'button';
}
export interface FileWidgetConfig {
	buttonLabel?: string;
	/**
	 * File format hint (e.g., '3dm') for setting download extension
	 */
	fileFormat?: string;
}
export interface FileInputWidgetConfig {
	/**
	 * List of accepted file extensions (e.g., ['.3dm', '.step'])
	 */
	acceptedFormats?: string[];
	/**
	 * Which mode is active by default when both are allowed
	 */
	defaultInputMode?: 'upload' | 'url';
	/**
	 * Which input modes the end user can choose from. If omitted, both are allowed.
	 */
	allowedInputModes?: ('upload' | 'url')[];
}
export interface ColorWidgetConfig {}
export interface LayoutItemBase {
	/**
	 * Unique identifier for this layout item in the UI tree (not the parameter ID)
	 */
	id: string;
	/**
	 * References the backend parameter's GUID (Data Source)
	 */
	paramId: string;
	displayName?: string;
	description?: string;
	order?: number;
	span?: number;
	/**
	 * Base visibility (static). If false, item is always hidden regardless of conditions.
	 */
	visible?: boolean;
	visibilityCondition?: VisibilityCondition;
	source?: InputSource;
	[k: string]: unknown | undefined;
}
export interface InputSource {
	/**
	 * Which data provider supplies the value. 'user' = the person types it into the form. 'client' = a browser app (e.g. a measurement/producer tool) fills it in before the form runs, not the person. 'server' = reserved for a server-side lookup that no host performs yet: the input solves with its default, a solve that posts a value for it is refused, and it is never shown in the form.
	 */
	kind: 'user' | 'client' | 'server';
	/**
	 * The address the host resolves to fill this input — opaque to Selva, interpreted by the host per 'kind'. For 'client' it names WHICH producer app supplies the value (e.g. 'line-app', 'file-upload') so the host pre-routes to it; for 'server' it names WHAT a resolver would fetch (e.g. 'capture.geometry'). Keys need not be unique: the same producer/fetch may fill several inputs. Ignored for kind='user'.
	 */
	key?: string;
	/**
	 * How a client-sourced input appears in the form (only meaningful when kind='client'). Omitted = 'hidden': the value is prefilled silently and the input does not appear. 'slot' = Selva reserves the input's grid cell and lets the host render its own element there; Selva draws nothing itself and never interprets that element.
	 */
	client?: {
		/**
		 * 'hidden' = no UI; the producer app prefills the value and the input does not appear. 'slot' = the host renders a custom element (e.g. an 'Edit JSON' button) in this input's place, referencing the producer named by 'key'.
		 */
		presentation?: 'hidden' | 'slot';
	};
}
export interface ChartWidgetConfig {}
export interface ImageWidgetConfig {
	/**
	 * Show a download button on the image viewer
	 */
	allowDownload?: boolean;
	/**
	 * Show a fullscreen toggle button on the image viewer
	 */
	allowFullscreen?: boolean;
	/**
	 * Optional background color shown behind the image (hex string, e.g. '#ffffff')
	 */
	backgroundColor?: string;
}
export interface LineBreakLayoutItem {
	/**
	 * Unique identifier for this layout item in the UI tree
	 */
	id: string;
	type: 'linebreak';
}
export interface GroupConfig {
	id: string;
	label: string;
	description?: string;
	order?: number;
	collapsed?: boolean;
	columns?: number;
	items: LayoutItem[];
	visibilityCondition?: GroupVisibilityCondition;
}
export interface TabConfig {
	id: string;
	label: string;
	icon?: string;
	order?: number;
	groups: GroupConfig[];
	/**
	 * Horizontal region where this tab should be positioned in multi-column layouts
	 */
	position?: 'left' | 'center' | 'right';
	/**
	 * Base visibility (static). If false, the tab is always hidden. A tab whose groups are all hidden is hidden too.
	 */
	visible?: boolean;
}
export interface TabbedLayoutConfig {
	type: 'tabbed';
	gap?: number;
	tabs: TabConfig[];
}
export interface FlatLayoutConfig {
	type: 'flat';
	gap?: number;
	groups: GroupConfig[];
}
export interface SchemaInput {
	/**
	 * Backend-specific parameter identifier (e.g. a Grasshopper InstanceGuid)
	 */
	id: string;
	nickname: string;
	paramType: ParamType;
	description?: string;
	default?: unknown;
	/**
	 * What the param takes, re-read from it whenever the plugin validates or saves the schema: 'tree' with Tree Access on, 'list' when atMost is above 1, else 'item'. Absent means unknown: a schema saved before 2.24.0 says 'item' for every input, and loading it drops that.
	 */
	inputStructure?: 'item' | 'list' | 'tree';
	/**
	 * For a 'geometry' input: what the Get Geometry's type filter allows, re-read from the param whenever the plugin validates the schema against the document. Empty or absent means the filter allows everything, or is unknown: a schema saved before 2.22.0 never has it, and other inputs carry none. A host without the document (Selva) reads it to decide whether the input takes curves.
	 */
	geometryTypes?: GeometryKind[];
	/**
	 * The most values the param takes, re-read from it like inputStructure; 2147483647 is no limit. Absent on a schema saved before 2.24.0, except on its geometry, point, line and plane inputs, which carry it since 2.22.0. Absent on one of those, a host takes any number of values.
	 */
	atMost?: number;
}
export interface SchemaOutput {
	/**
	 * Backend-specific parameter identifier (e.g. a Grasshopper InstanceGuid)
	 */
	id: string;
	nickname: string;
	description?: string;
	/**
	 * Output display type
	 */
	type: 'text' | 'number' | 'file' | 'chart' | 'dynamicValueList';
	/**
	 * For 'dynamicValueList' outputs: the instance GUID (paramId) of the DynamicValueList input that this output's computed options populate.
	 */
	targetInputId?: string;
}
export interface ViewerOptions {
	/**
	 * If true, the plugin streams display meshes to its local web preview, which then shows the 3D viewer. Selva ignores it.
	 */
	enableLocal?: boolean;
	/**
	 * If true, Selva draws the display meshes in the Rhino.Compute response and shows the 3D viewer. The plugin's local preview ignores it.
	 */
	enableRemote?: boolean;
	/**
	 * Background color for the 3D viewer as hex string (e.g., '#ffffff')
	 */
	backgroundColor?: string;
	/**
	 * The viewer look a definition opens in. A viewer can still switch look from its display menu.
	 */
	look?:
		'technical' | 'studio' | 'showcase' | 'arctic' | 'xray' | 'lineart' | 'wireframe' | 'night';
	camera?: ViewerCamera;
}
export interface ViewerCamera {
	/**
	 * From the target towards the camera, as x, y, z. Without position and target, the viewer looks along it and zooms to fit the model, so the view keeps its angle when the model changes size.
	 */
	direction: number[];
	/**
	 * The exact camera position, as x, y, z. Only used together with target. The plugin writes an absent one as an empty list, which means the same.
	 */
	position?: number[];
	/**
	 * The exact point the camera looks at, as x, y, z. Only used together with position. Empty means absent, like position.
	 */
	target?: number[];
}
export interface LocalOptions {
	/**
	 * If true, geometry picked in the Rhino viewport follows the Rhino objects it came from: editing or moving one re-solves with its new shape, deleting one drops it. If false, a pick is a snapshot.
	 */
	trackPickedObjects?: boolean;
}
export interface UISchema {
	id: string;
	name: string;
	description?: string;
	/**
	 * Grasshopper document file name (e.g., 'myfile.gh')
	 */
	projectFileName?: string;
	/**
	 * Grasshopper document unique identifier (GUID)
	 */
	documentId?: string;
	/**
	 * Version of Selva plugin that created/last modified this schema
	 */
	pluginVersion?: string;
	/**
	 * Units Selva solves the definition in. The author picks them in the builder; they are never read from the open Rhino document. Absent means millimeters.
	 */
	modelUnits?:
		| 'Microns'
		| 'Millimeters'
		| 'Centimeters'
		| 'Decimeters'
		| 'Meters'
		| 'Kilometers'
		| 'Mils'
		| 'Inches'
		| 'Feet'
		| 'Yards'
		| 'Miles';
	/**
	 * Tags for the Selva library (e.g., ['architecture', 'facade']). Selva copies them into the definition when it is uploaded; after that the definition's own tags win. At most MAX_TAGS, none containing a comma.
	 */
	tags?: string[];
	/**
	 * Category for the Selva library (e.g., 'architecture', 'structural'). Selva copies it into the definition when it is uploaded; after that the definition's own category wins. At most MAX_CATEGORY_LENGTH characters.
	 */
	category?: string;
	/**
	 * User or organization who created the schema
	 */
	author?: string;
	/**
	 * Organization/company name
	 */
	organization?: string;
	/**
	 * Semantic version of the schema format (MAJOR.MINOR.PATCH). Required, because Selva compares it with its own to decide whether a stored schema has to be read from the .gh again.
	 */
	schemaVersion: string;
	/**
	 * Minimum plugin version required to load this schema
	 */
	minPluginVersion?: string;
	created?: string;
	/**
	 * Last modification timestamp
	 */
	lastModified?: string;
	viewerOptions?: ViewerOptions1;
	localOptions?: LocalOptions;
	/**
	 * If true, changes trigger immediate solving. If false, user must press Calculate button.
	 */
	instanceSolve?: boolean;
	/**
	 * If true, edits solve as previews: file components that only feed a Download output are skipped, and a click on Download runs one full solve. If false or absent, every solve makes every file.
	 */
	previewSolves?: boolean;
	inputs: SchemaInput[];
	/**
	 * All output components (print, bake, file download)
	 */
	outputs: SchemaOutput[];
	layout: LayoutConfig;
	/**
	 * Icons and thumbnails referenced by optionMedia, keyed by a hash of their content so a shared one is stored once.
	 */
	assets?: {
		[k: string]: OptionAsset | undefined;
	};
}
/**
 * Configuration for the 3D viewer
 */
export interface ViewerOptions1 {
	/**
	 * If true, the plugin streams display meshes to its local web preview, which then shows the 3D viewer. Selva ignores it.
	 */
	enableLocal?: boolean;
	/**
	 * If true, Selva draws the display meshes in the Rhino.Compute response and shows the 3D viewer. The plugin's local preview ignores it.
	 */
	enableRemote?: boolean;
	/**
	 * Background color for the 3D viewer as hex string (e.g., '#ffffff')
	 */
	backgroundColor?: string;
	/**
	 * The viewer look a definition opens in. A viewer can still switch look from its display menu.
	 */
	look?:
		'technical' | 'studio' | 'showcase' | 'arctic' | 'xray' | 'lineart' | 'wireframe' | 'night';
	camera?: ViewerCamera;
}

// ============================================================================
// CONSTANTS (from schema)
// ============================================================================

export const ACCEPTED_FILE_FORMATS = [
	'.3dm',
	'.stp',
	'.step',
	'.fbx',
	'.obj',
	'.dxf',
	'.stl'
] as const;
export const MAX_TAGS = 5 as const;
export const MAX_CATEGORY_LENGTH = 40 as const;
export const PARAM_TYPE_TRAITS = {
	number: {
		defaultWidget: 'number',
		holdsValue: true,
		resendUnchanged: false
	},
	integer: {
		defaultWidget: 'number',
		holdsValue: true,
		resendUnchanged: false
	},
	boolean: {
		defaultWidget: 'checkbox',
		holdsValue: true,
		resendUnchanged: false
	},
	text: {
		defaultWidget: 'text',
		holdsValue: true,
		resendUnchanged: false
	},
	valueList: {
		defaultWidget: 'dropdown',
		holdsValue: true,
		resendUnchanged: false
	},
	dynamicValueList: {
		defaultWidget: 'dynamicValueList',
		holdsValue: true,
		resendUnchanged: true
	},
	file: {
		defaultWidget: 'file',
		holdsValue: true,
		resendUnchanged: true
	},
	color: {
		defaultWidget: 'color',
		holdsValue: true,
		resendUnchanged: false
	},
	generic: {
		defaultWidget: 'text',
		holdsValue: true,
		resendUnchanged: false
	},
	geometry: {
		defaultWidget: 'text',
		holdsValue: false,
		resendUnchanged: false
	},
	point: {
		defaultWidget: 'text',
		holdsValue: false,
		resendUnchanged: false
	},
	line: {
		defaultWidget: 'text',
		holdsValue: false,
		resendUnchanged: false
	},
	plane: {
		defaultWidget: 'text',
		holdsValue: false,
		resendUnchanged: false
	}
} as const;

/** Current UISchema format version (from ui-schema.json's schemaVersion default). */
export const UI_SCHEMA_VERSION = '2.24.0';

// ============================================================================
// TYPE ALIASES AND GUARDS (derived from the LayoutItem union)
// ============================================================================

export type InputLayoutItem =
	| InputNumberLayoutItem
	| InputTextLayoutItem
	| InputDropdownLayoutItem
	| InputDynamicValueListLayoutItem
	| InputCheckboxLayoutItem
	| InputFileLayoutItem
	| InputColorLayoutItem;
export type OutputLayoutItem =
	| OutputTextLayoutItem
	| OutputNumberLayoutItem
	| OutputFileLayoutItem
	| OutputChartLayoutItem
	| OutputImageLayoutItem
	| OutputDynamicValueListLayoutItem;
export type SupportedTypes = string | number | boolean | string[];

export function isInputLayoutItem(item: LayoutItem): item is InputLayoutItem {
	return item.type === 'input';
}

export function isOutputLayoutItem(item: LayoutItem): item is OutputLayoutItem {
	return item.type === 'output';
}

export function isLineBreakLayoutItem(item: LayoutItem): item is LineBreakLayoutItem {
	return item.type === 'linebreak';
}

export function isNumberWidget(item: LayoutItem): item is InputNumberLayoutItem {
	return item.type === 'input' && item.widgetType === 'number';
}

export function isTextWidget(item: LayoutItem): item is InputTextLayoutItem {
	return item.type === 'input' && item.widgetType === 'text';
}

export function isDropdownWidget(item: LayoutItem): item is InputDropdownLayoutItem {
	return item.type === 'input' && item.widgetType === 'dropdown';
}

export function isDynamicValueListWidget(
	item: LayoutItem
): item is InputDynamicValueListLayoutItem {
	return item.type === 'input' && item.widgetType === 'dynamicValueList';
}

export function isCheckboxWidget(item: LayoutItem): item is InputCheckboxLayoutItem {
	return item.type === 'input' && item.widgetType === 'checkbox';
}

export function isFileWidget(item: LayoutItem): item is InputFileLayoutItem {
	return item.type === 'input' && item.widgetType === 'file';
}

export function isColorWidget(item: LayoutItem): item is InputColorLayoutItem {
	return item.type === 'input' && item.widgetType === 'color';
}

export function isTextOutputWidget(item: LayoutItem): item is OutputTextLayoutItem {
	return item.type === 'output' && item.widgetType === 'text';
}

export function isNumberOutputWidget(item: LayoutItem): item is OutputNumberLayoutItem {
	return item.type === 'output' && item.widgetType === 'number';
}

export function isFileOutputWidget(item: LayoutItem): item is OutputFileLayoutItem {
	return item.type === 'output' && item.widgetType === 'file';
}

export function isChartOutputWidget(item: LayoutItem): item is OutputChartLayoutItem {
	return item.type === 'output' && item.widgetType === 'chart';
}

export function isImageOutputWidget(item: LayoutItem): item is OutputImageLayoutItem {
	return item.type === 'output' && item.widgetType === 'image';
}

export function isDynamicValueListOutputWidget(
	item: LayoutItem
): item is OutputDynamicValueListLayoutItem {
	return item.type === 'output' && item.widgetType === 'dynamicValueList';
}
