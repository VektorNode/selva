// Checks ui-schema.json's `paramTypeTraits` before either generator writes it. C# keeps a param type
// as a plain string, so a missing row would compile there and only show up as a wrong default.

const TRAITS = { defaultWidget: 'string', holdsValue: 'boolean', resendUnchanged: 'boolean' };

/** The `widgetType` of every input variant of the LayoutItem union. */
function inputWidgetTypes(definitions) {
	return definitions.LayoutItem.oneOf
		.map(({ $ref }) => definitions[$ref.replace('#/definitions/', '')])
		.map((def) => Object.assign({}, def.properties, ...(def.allOf ?? []).map((p) => p.properties)))
		.filter((properties) => properties.type?.const === 'input')
		.map((properties) => properties.widgetType.const);
}

/** Every problem with the table, one line each. Empty when each ParamType has one complete row. */
export function paramTypeTraitsErrors(schema) {
	const types = schema.definitions.ParamType.enum;
	const rows = schema.constants?.paramTypeTraits ?? {};
	const widgets = inputWidgetTypes(schema.definitions);

	const errors = types
		.filter((type) => !Object.hasOwn(rows, type))
		.map((type) => `"${type}" is a ParamType without a row.`);
	for (const [type, row] of Object.entries(rows)) {
		if (!types.includes(type)) errors.push(`"${type}" is not a ParamType.`);
		for (const [trait, expected] of Object.entries(TRAITS)) {
			if (typeof row[trait] !== expected) errors.push(`"${type}".${trait} must be a ${expected}.`);
		}
		for (const trait of Object.keys(row)) {
			if (!Object.hasOwn(TRAITS, trait)) errors.push(`"${type}".${trait} is not a known trait.`);
		}
		if (typeof row.defaultWidget === 'string' && !widgets.includes(row.defaultWidget)) {
			errors.push(`"${type}".defaultWidget "${row.defaultWidget}" is not an input widgetType.`);
		}
	}
	return errors;
}

/** Exits the process when the table and the ParamType enum disagree. */
export function checkParamTypeTraits(schema) {
	const errors = paramTypeTraitsErrors(schema);
	if (errors.length === 0) return;
	console.error(
		`\n  ERROR: constants.paramTypeTraits in ui-schema.json:\n  ${errors.join('\n  ')}\n`
	);
	process.exit(1);
}
