import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import { buildSearchEntries, type SettingsPanel } from '../builder-search';

const sidebar = new URL('../../../components/builder/sidebar/', import.meta.url);

const PANEL_FILES: Record<string, SettingsPanel> = {
	'AppSettingsPanel.svelte': 'app',
	'ViewerSettingsPanel.svelte': 'viewer',
	'LocalSettingsPanel.svelte': 'local',
	'ComputeSettingsPanel.svelte': 'compute'
};

const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** The rows and sections a panel's markup declares, each row under the section it sits in. */
function readPanel(file: string) {
	const source = readFileSync(new URL(file, sidebar), 'utf8');
	const sections: { id: string; title: string }[] = [];
	const rows: { label: string; controlId: string; sectionId?: string }[] = [];
	for (const [tag, name] of source.matchAll(/<(SettingsSection|SettingRow)\s[^>]*>/g)) {
		if (name === 'SettingsSection') {
			sections.push({ id: attribute(tag, 'id')!, title: attribute(tag, 'title')! });
		} else {
			rows.push({
				label: attribute(tag, 'label')!,
				controlId: attribute(tag, 'for')!,
				sectionId: sections.at(-1)?.id
			});
		}
	}
	return { sections, rows };
}

const emptySchema = { layout: { type: 'tabbed', tabs: [] } } as unknown as UISchema;
const settings = buildSearchEntries(emptySchema, [], []).map((entry) => {
	if (entry.target.kind !== 'setting') throw new Error(`Unexpected entry ${entry.key}`);
	return { label: entry.label, detail: entry.detail, ...entry.target };
});

describe('settings search', () => {
	it('knows every settings panel', () => {
		const files = readdirSync(sidebar).filter((name) => name.endsWith('SettingsPanel.svelte'));
		expect(files.sort()).toEqual(Object.keys(PANEL_FILES).sort());
	});

	describe.each(Object.entries(PANEL_FILES))('%s', (file, panel) => {
		const { sections, rows } = readPanel(file);

		it('has an entry for every setting row', () => {
			for (const { label, controlId, sectionId } of rows) {
				expect(settings, `"${label}" is missing from SETTINGS in builder-search.ts`).toContainEqual(
					expect.objectContaining({
						panel,
						label,
						controlId,
						...(sectionId && { sectionId })
					})
				);
			}
		});

		it('has an entry for every section, under its title', () => {
			for (const { id, title } of sections) {
				expect(settings, `Section "${title}" has no entry in builder-search.ts`).toContainEqual(
					expect.objectContaining({
						panel,
						sectionId: id,
						detail: expect.stringContaining(`› ${title}`)
					})
				);
			}
		});

		it('has a row for every entry that names a control', () => {
			const named = settings.filter((entry) => entry.panel === panel && entry.controlId);
			expect(rows.map((row) => row.controlId).sort()).toEqual(
				named.map((entry) => entry.controlId).sort()
			);
		});
	});
});
