<script lang="ts">
	import type { UISchema, DiscoveredInput, DiscoveredOutput } from '@selvajs/schemas';
	import { MAX_CATEGORY_LENGTH } from '@selvajs/schemas';
	import { Input, Select, Textarea, Switch, Button, toast, pickFile } from '@selvajs/ui';
	import { Download, Upload } from '@lucide/svelte';
	import {
		DEFAULT_MODEL_UNITS,
		MODEL_UNIT_OPTIONS,
		documentUnitsNote,
		pickedModelUnits
	} from '#lib/features/builder/index.js';
	import { exportSchemaAsFile, importSchemaFromFile } from '#lib/utils/schema-exporter.js';
	import type { ExportedSchema } from '#lib/utils/schema-exporter.js';
	import { remapImportedSchema } from '#lib/utils/schema-remap.js';
	import SchemaImportDialog from '../SchemaImportDialog.svelte';
	import TagEditor from '../../TagEditor.svelte';
	import ScopeChip from '../scope/ScopeChip.svelte';
	import SettingsSection from './SettingsSection.svelte';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		schema: UISchema;
		onSchemaChange: (schema: UISchema) => void;
		liveInputs: DiscoveredInput[];
		liveOutputs: DiscoveredOutput[];
		documentUnits: string | null;
	}

	let { schema, onSchemaChange, liveInputs, liveOutputs, documentUnits }: Props = $props();

	let pendingImport: ExportedSchema | null = $state(null);

	function updateSchema(updates: Partial<UISchema>) {
		onSchemaChange({ ...schema, ...updates });
	}

	const tags = $derived(schema.tags ?? []);

	function setTags(next: string[]) {
		updateSchema({ tags: next.length > 0 ? next : undefined });
	}

	const modelUnits = $derived(schema.modelUnits ?? DEFAULT_MODEL_UNITS);
	const unitsNote = $derived(documentUnitsNote(schema.modelUnits, documentUnits));

	async function handleExport() {
		try {
			if (await exportSchemaAsFile(schema)) toast.success('Schema exported');
		} catch (error) {
			toast.error(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
		}
	}

	async function handleImport() {
		const file = await pickFile({ accept: '.sls' });
		if (!file) return;

		try {
			pendingImport = await importSchemaFromFile(file);
		} catch (error) {
			toast.error(`Import failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
		}
	}

	function handleImportConfirm(importedSchema: UISchema) {
		// Rebind by nickname onto the live canvas: the imported ids come from the source document
		// and won't resolve on save, so the plugin would purge every input/output as stale.
		const { schema: remapped, unmatched } = remapImportedSchema(
			importedSchema,
			liveInputs,
			liveOutputs
		);

		onSchemaChange(remapped);
		pendingImport = null;

		if (unmatched.length > 0) {
			toast.warning(
				`Imported. ${unmatched.length} parameter${unmatched.length > 1 ? 's' : ''} had no match on the current document and will be dropped on save: ${unmatched.join(', ')}`
			);
		} else {
			toast.success('Schema imported');
		}
	}
</script>

<SettingsSection id="app.general" title="General" collapsible={false}>
	<SettingRow label="Name" for="schema-name">
		<Input
			id="schema-name"
			value={schema.name}
			oninput={(e) => updateSchema({ name: e.currentTarget.value })}
		/>
	</SettingRow>
	<SettingRow label="Description" for="schema-description">
		<Textarea
			id="schema-description"
			rows={2}
			value={schema.description}
			oninput={(e) => updateSchema({ description: e.currentTarget.value })}
		/>
	</SettingRow>
</SettingsSection>

<SettingsSection
	id="app.listing"
	title="Selva listing"
	description="Copied into the definition on upload."
>
	{#snippet badge()}
		<ScopeChip scope="compute" label="Compute" />
	{/snippet}
	<SettingRow label="Category" for="schema-category">
		<Input
			id="schema-category"
			maxlength={MAX_CATEGORY_LENGTH}
			value={schema.category ?? ''}
			oninput={(e) => updateSchema({ category: e.currentTarget.value || undefined })}
			placeholder="e.g. Facade"
		/>
	</SettingRow>
	<SettingRow label="Tags" for="schema-tags">
		<TagEditor id="schema-tags" {tags} onChange={setTags} />
	</SettingRow>
</SettingsSection>

<SettingsSection id="app.behaviour" title="Behaviour" collapsible={false}>
	<SettingRow
		label="Instant solve"
		for="instance-solve"
		layout="inline"
		hint="Off: users press Calculate."
	>
		<Switch
			id="instance-solve"
			checked={schema.instanceSolve ?? true}
			onCheckedChange={(checked) => updateSchema({ instanceSolve: checked })}
		/>
	</SettingRow>
	<SettingRow
		label="Make files on download"
		for="preview-solves"
		layout="inline"
		hint="On: files that only feed a Download output are made when someone downloads them, not on every edit."
	>
		<Switch
			id="preview-solves"
			checked={schema.previewSolves ?? false}
			onCheckedChange={(checked) => updateSchema({ previewSolves: checked })}
		/>
	</SettingRow>
	<SettingRow
		label="Solve in"
		for="model-units"
		scope="compute"
		hint="The units Selva solves this definition in. The preview in Rhino uses the open document's."
	>
		<Select.Root
			type="single"
			value={modelUnits}
			onValueChange={(value) => updateSchema({ modelUnits: pickedModelUnits(value) })}
		>
			<Select.Trigger id="model-units" size="sm" class="w-full">
				{MODEL_UNIT_OPTIONS.find((option) => option.value === modelUnits)?.label ?? modelUnits}
			</Select.Trigger>
			<Select.Content>
				{#each MODEL_UNIT_OPTIONS as option (option.value)}
					<Select.Item value={option.value} label={option.label} />
				{/each}
			</Select.Content>
		</Select.Root>
	</SettingRow>
	{#if unitsNote}
		<p class="text-foreground -mt-3 text-xs">{unitsNote}</p>
	{/if}
</SettingsSection>

<div data-settings-section="app.file" class="flex items-center justify-between gap-2 py-4">
	<span class="text-muted-foreground text-xs">Schema file (.sls)</span>
	<div class="flex gap-1">
		<Button variant="ghost" size="sm" onclick={handleExport}>
			<Download />
			Export
		</Button>
		<Button variant="ghost" size="sm" onclick={handleImport}>
			<Upload />
			Import
		</Button>
	</div>
</div>

{#if pendingImport}
	<SchemaImportDialog
		importedSchema={pendingImport}
		currentSchema={schema}
		onConfirm={handleImportConfirm}
		onCancel={() => (pendingImport = null)}
	/>
{/if}
