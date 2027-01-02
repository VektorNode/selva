import type {
	DiscoveredInput,
	ParamType,
	SchemaOutput,
	NumberWidgetConfig,
	TextWidgetConfig,
	DropdownWidgetConfig,
	DynamicValueListWidgetConfig,
	DynamicValueListOutputConfig,
	CheckboxWidgetConfig,
	FileInputWidgetConfig,
	ColorWidgetConfig,
	ChartWidgetConfig,
	ImageWidgetConfig,
	InputLayoutItem,
	OutputLayoutItem
} from '@selvajs/schemas';
import { ACCEPTED_FILE_FORMATS } from '@selvajs/schemas';

// File input configuration constants
export const FILE_INPUT_MODES = ['upload', 'url'] as const;
export type FileInputMode = (typeof FILE_INPUT_MODES)[number];

export type InputWidgetType = InputLayoutItem['widgetType'];

export type OutputWidgetType = OutputLayoutItem['widgetType'];

export type WidgetType = InputWidgetType | OutputWidgetType;

export type InputWidgetConfig =
	| NumberWidgetConfig
	| TextWidgetConfig
	| DropdownWidgetConfig
	| DynamicValueListWidgetConfig
	| CheckboxWidgetConfig
	| FileInputWidgetConfig
	| ColorWidgetConfig;

export type OutputWidgetConfig =
	ChartWidgetConfig | ImageWidgetConfig | DynamicValueListOutputConfig | Record<string, never>;

export type WidgetConfig = InputWidgetConfig | OutputWidgetConfig;

const INPUT_WIDGET_TYPES = {
	number: 'number',
	integer: 'number',
	boolean: 'checkbox',
	text: 'text',
	valueList: 'dropdown',
	dynamicValueList: 'dynamicValueList',
	file: 'file',
	color: 'color',
	generic: 'text',
	// No geometry widget exists: the host renders these from paramType. 'text' is the
	// placeholder because every plugin version can read it back.
	geometry: 'text',
	point: 'text',
	line: 'text',
	plane: 'text'
} as const satisfies Record<ParamType, InputWidgetType>;

const OUTPUT_WIDGET_TYPES = {
	number: 'number',
	integer: 'number',
	boolean: 'text',
	text: 'text',
	valueList: 'text',
	dynamicValueList: 'dynamicValueList',
	file: 'file',
	chart: 'chart',
	color: 'text',
	generic: 'text',
	geometry: 'text',
	point: 'text',
	line: 'text',
	plane: 'text'
} as const satisfies Record<ParamType | SchemaOutput['type'], OutputWidgetType>;

/** A type this build doesn't know, from a newer plugin, gets a text widget. */
export function mapParamTypeToWidgetType(paramType: ParamType, category: 'input'): InputWidgetType;
export function mapParamTypeToWidgetType(
	paramType: ParamType | SchemaOutput['type'],
	category: 'output'
): OutputWidgetType;
export function mapParamTypeToWidgetType(
	paramType: string,
	category: 'input' | 'output'
): WidgetType {
	const widgets: Record<string, WidgetType> =
		category === 'input' ? INPUT_WIDGET_TYPES : OUTPUT_WIDGET_TYPES;
	return Object.hasOwn(widgets, paramType) ? widgets[paramType] : 'text';
}

export function createDefaultWidgetConfig(
	widgetType: WidgetType,
	param: Pick<DiscoveredInput, 'type'> & Partial<DiscoveredInput>,
	category: 'input' | 'output'
): WidgetConfig {
	if (category === 'input') {
		switch (widgetType) {
			case 'number': {
				const config: NumberWidgetConfig = {
					minimum: param.minimum ?? 0,
					maximum: param.maximum ?? 100,
					stepSize: param.type === 'integer' ? 1 : (param.stepSize ?? 0.1),
					renderAsSlider: true
				};
				return config;
			}

			case 'dropdown': {
				const config: DropdownWidgetConfig = {
					options: param.options || {}
				};
				return config;
			}

			case 'dynamicValueList': {
				const config: DynamicValueListWidgetConfig = {
					defaultOptions: param.options || {},
					emptyBehavior: 'hide',
					displayAs: 'dropdown'
				};
				return config;
			}

			case 'text': {
				const config: TextWidgetConfig = {
					placeholder: `Enter ${param.nickname}`,
					maxLength: undefined,
					pattern: undefined,
					customErrorMessage: undefined
				};
				return config;
			}

			case 'checkbox': {
				const config: CheckboxWidgetConfig = {};
				return config;
			}

			case 'file': {
				// Prefer the parameter's own allowlist (e.g. image extensions for a Get Image
				// input) and fall back to the geometry default for plain Get File inputs.
				const config: FileInputWidgetConfig = {
					acceptedFormats:
						param.acceptedFormats && param.acceptedFormats.length > 0
							? [...param.acceptedFormats]
							: [...ACCEPTED_FILE_FORMATS],
					defaultInputMode: 'upload'
				};
				return config;
			}

			case 'color': {
				const config: ColorWidgetConfig = {};
				return config;
			}

			case 'chart':
			case 'image':
				throw new Error(`Unsupported input widget type: ${widgetType}`);

			default: {
				const _exhaustive: never = widgetType;
				throw new Error(`Unsupported input widget type: ${_exhaustive}`);
			}
		}
	} else {
		switch (widgetType) {
			case 'text':
			case 'number':
			case 'file':
				return {};

			case 'chart': {
				const config: ChartWidgetConfig = {};
				return config;
			}

			case 'image': {
				const config: ImageWidgetConfig = {
					allowDownload: true,
					allowFullscreen: true
				};
				return config;
			}

			case 'dynamicValueList':
				// targetInputId is filled in by createLayoutItem from the discovered output.
				return { targetInputId: '' } as DynamicValueListOutputConfig;

			case 'dropdown':
			case 'checkbox':
			case 'color':
				throw new Error(`Widget type '${widgetType}' is not valid for output parameters`);

			default: {
				const _exhaustive: never = widgetType;
				throw new Error(`Unsupported widget type: ${_exhaustive}`);
			}
		}
	}
}
