import { toast } from '@selvajs/ui';
import type {
	DiscoveredInput,
	DiscoveredOutput,
	GroupConfig,
	LayoutItem,
	UISchema
} from '@selvajs/schemas';
import { getGroups } from '@selvajs/schemas';
import { SvelteSet } from 'svelte/reactivity';
import {
	builderSelection,
	type DragKind,
	type TabDropTarget
} from '#lib/features/builder/selection.svelte.js';
import {
	handleItemDrop,
	moveItemsToGroup,
	type ItemDropOptions,
	type ItemDropResult,
	addTab,
	removeTab,
	addGroup,
	removeGroup,
	removeItem,
	reorderTabs,
	reorderGroups,
	moveGroupToTab,
	batchSetNumberWidgetType,
	isInputItem,
	locateParam
} from '#lib/features/builder/operations.js';
import {
	mapParamTypeToWidgetType,
	type OutputWidgetType
} from '#lib/features/builder/widget-config.js';
import type { useBuilderState } from './useBuilderState.svelte';

// Map a discovered output's type to its layout widgetType (file/chart/dynamicValueList/text...).
function outputWidgetType(outputType: DiscoveredOutput['type']): OutputWidgetType {
	return mapParamTypeToWidgetType(outputType, 'output');
}

export function useBuilderActions(
	getBuilderState: () => ReturnType<typeof useBuilderState> | null
) {
	function ensureSchema() {
		const builderState = getBuilderState();
		if (!builderState?.state.draft) return null;
		// Every mutation flips isDirty — needed for the save-conflict and nav-prompt flows.
		builderState.markDirty();
		return { builderState, schema: builderState.state.draft };
	}

	// Drops an item and surfaces the duplicate warning. operations.handleItemDrop is
	// UI-free and reports the outcome; the toast (a UI concern) lives here in the
	// composable. Returns the result so callers can gate their own success messages.
	function dropItem(options: ItemDropOptions): ItemDropResult {
		const result = handleItemDrop(options);
		if (!result.added) {
			toast.warning(`This ${result.itemLabel} is already in this group`);
		}
		return result;
	}

	function onParameterDrop(tabId: string, groupId: string, event: CustomEvent) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		const { dropType, data, targetItem, dropPosition } = event.detail;

		let group: GroupConfig | undefined;

		if (schema.layout.type === 'tabbed') {
			const tab = schema.layout.tabs.find((t) => t.id === tabId);
			if (!tab) return;
			group = tab.groups.find((g) => g.id === groupId);
		} else if (schema.layout.type === 'flat') {
			group = schema.layout.groups.find((g) => g.id === groupId);
		}

		if (!group) return;

		const base: Pick<
			ItemDropOptions,
			'schema' | 'group' | 'availableInputs' | 'availableOutputs' | 'targetItem' | 'dropPosition'
		> = {
			schema,
			group,
			availableInputs: builderState.state.availableInputs,
			availableOutputs: builderState.state.availableOutputs,
			targetItem,
			dropPosition
		};

		if (dropType === 'input') {
			const param = data as DiscoveredInput;
			dropItem({
				...base,
				paramId: param.id,
				displayName: param.nickname || 'unnamed',
				itemType: 'input',
				paramType: param.type
			});
		} else if (dropType === 'output') {
			const output = data as DiscoveredOutput;
			dropItem({
				...base,
				paramId: output.id,
				displayName: output.nickname,
				itemType: 'output',
				widgetType: outputWidgetType(output.type),
				outputType: output.type
			});
		}

		// Dragging one row of a shift-selection brings the rest along. Dragging any other row leaves
		// the selection alone.
		if (builderSelection.params.has(data.id)) {
			const rest = [...builderSelection.params].filter((id) => id !== data.id);
			const added = dropSelected(builderState, schema, group, rest, targetItem, dropPosition);
			if (added > 0) toast.success(`Added ${added + 1} to ${group.label}`);
			builderSelection.clear();
		}
	}

	/**
	 * A drag released on another tab's drop list. Moves the dragged row, or its whole selection,
	 * into the picked group (a new one when `groupId` is null) and opens that tab.
	 */
	function onDropOnTab(target: TabDropTarget, draggedId: string, kind: DragKind) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;
		if (schema.layout.type !== 'tabbed') return;
		const tab = schema.layout.tabs.find((t) => t.id === target.tabId);
		if (!tab) return;

		builderState.history.push($state.snapshot(schema));

		let group = target.groupId ? tab.groups.find((g) => g.id === target.groupId) : undefined;
		if (!group) {
			addGroup(schema, tab.id);
			group = tab.groups[tab.groups.length - 1];
		}
		if (!group) return;

		let count: number;
		if (kind === 'param') {
			const ids = builderSelection.params.has(draggedId)
				? [draggedId, ...[...builderSelection.params].filter((id) => id !== draggedId)]
				: [draggedId];
			count = dropSelected(builderState, schema, group, ids);
			if (builderSelection.params.has(draggedId)) builderSelection.clear();
		} else {
			const ids: ReadonlySet<string> = builderSelection.placed.has(draggedId)
				? builderSelection.placed
				: new SvelteSet([draggedId]);
			count = moveItemsToGroup(schema, ids, group.id);
			if (builderSelection.placed.has(draggedId)) builderSelection.clear();
		}

		builderState.state.activeTabId = tab.id;
		if (count > 0)
			toast.success(
				`${kind === 'param' ? 'Added' : 'Moved'} ${count} to ${tab.label} / ${group.label}`
			);
	}

	function lookupDiscovered(
		builderState: ReturnType<typeof useBuilderState>,
		id: string
	): DiscoveredInput | DiscoveredOutput | undefined {
		return (
			builderState.state.availableInputs.find((i) => i.id === id) ??
			builderState.state.availableOutputs.find((o) => o.id === id)
		);
	}

	function dropSelected(
		builderState: ReturnType<typeof useBuilderState>,
		schema: UISchema,
		group: GroupConfig,
		ids: string[],
		targetItem?: LayoutItem,
		dropPosition?: 'before' | 'after'
	): number {
		const items = ids
			.map((id) => lookupDiscovered(builderState, id))
			.filter((i): i is DiscoveredInput | DiscoveredOutput => !!i);
		// Each 'after' insert lands right behind the target, which would reverse the batch.
		const ordered = dropPosition === 'after' ? items.reverse() : items;
		let added = 0;
		for (const item of ordered) {
			const asInput = isInputItem(item);
			const result = dropItem({
				schema,
				group,
				targetItem,
				dropPosition,
				paramId: item.id,
				displayName: item.nickname || (asInput ? item.name : 'Unknown'),
				itemType: asInput ? 'input' : 'output',
				availableInputs: builderState.state.availableInputs,
				availableOutputs: builderState.state.availableOutputs,
				paramType: asInput ? item.type : undefined,
				widgetType: asInput ? undefined : outputWidgetType(item.type as DiscoveredOutput['type']),
				outputType: asInput ? undefined : item.type
			});
			if (result.added) added++;
		}
		return added;
	}

	function onAddSelectedToGroup(groupId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;
		const group = getGroups(schema).find((g) => g.id === groupId);
		if (!group) return;

		builderState.history.push($state.snapshot(schema));
		const added = dropSelected(builderState, schema, group, [...builderSelection.params]);
		builderSelection.clear();
		if (added > 0) toast.success(`Added ${added} to ${group.label}`);
	}

	function onAddCanvasSelection(groupId: string) {
		const builderState = getBuilderState();
		const draft = builderState?.state.draft;
		if (!builderState || !draft) return;
		const group = getGroups(draft).find((g) => g.id === groupId);
		if (!group) return;
		const selection = builderState.state.canvasSelection;
		const moving = selection.filter((id) => {
			const at = locateParam(draft, id);
			return at !== undefined && at.group.id !== groupId;
		}).length;
		const count = builderState.placeParamsInGroup(groupId, selection);
		if (count === 0) return;
		const added = count - moving;
		const what =
			moving === 0
				? `Added ${added}`
				: added === 0
					? `Moved ${moving}`
					: `Added ${added}, moved ${moving}`;
		toast.success(`${what} to ${group.label}`);
	}

	function onMoveSelectedToGroup(groupId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;
		const group = getGroups(schema).find((g) => g.id === groupId);
		if (!group) return;

		builderState.history.push($state.snapshot(schema));
		const moved = moveItemsToGroup(schema, builderSelection.placed, groupId);
		builderSelection.clear();
		if (moved > 0) toast.success(`Moved ${moved} to ${group.label}`);
	}

	/**
	 * A selected card was dragged into `groupId`; the rest of the selection follows it there. The
	 * drag's own reorders already pushed history, so this joins that undo step.
	 */
	function onCarrySelection(groupId: string, anchorItemId: string) {
		const context = ensureSchema();
		if (!context) return;
		const moved = moveItemsToGroup(context.schema, builderSelection.placed, groupId, anchorItemId);
		builderSelection.clear();
		if (moved > 0) toast.success(`Moved ${moved + 1} items`);
	}

	function onReorder(newItems: LayoutItem[], tabId: string, groupId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema), builderSelection.dragUndoKey);

		let group: GroupConfig | undefined;
		if (schema.layout.type === 'tabbed') {
			group = schema.layout.tabs.find((t) => t.id === tabId)?.groups.find((g) => g.id === groupId);
		} else if (schema.layout.type === 'flat') {
			group = schema.layout.groups.find((g) => g.id === groupId);
		}

		if (group) group.items = newItems;
	}

	function onAddToGroup(tabId: string, groupId: string, item: DiscoveredInput | DiscoveredOutput) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		let group: GroupConfig | undefined;
		let tabLabel = '';

		if (schema.layout.type === 'tabbed') {
			const tab = schema.layout.tabs.find((t) => t.id === tabId);
			if (!tab) return;
			tabLabel = tab.label;
			group = tab.groups.find((g) => g.id === groupId);
		} else if (schema.layout.type === 'flat') {
			group = schema.layout.groups.find((g) => g.id === groupId);
			tabLabel = 'Layout';
		}

		if (!group) return;

		const asInput = isInputItem(item);
		const result = dropItem({
			schema,
			group,
			paramId: item.id,
			displayName: item.nickname || (asInput ? item.name : 'Unknown'),
			itemType: asInput ? 'input' : 'output',
			availableInputs: builderState.state.availableInputs,
			availableOutputs: builderState.state.availableOutputs,
			paramType: asInput ? item.type : undefined,
			widgetType: asInput ? undefined : outputWidgetType(item.type as DiscoveredOutput['type']),
			outputType: asInput ? undefined : item.type
		});

		if (result.added) toast.success(`Added to ${tabLabel} / ${group.label}`);
	}

	function onAddToNewGroup(path: string, item: DiscoveredInput | DiscoveredOutput) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		const parts = path.split('/').map((p) => p.trim());
		let tabId: string = '';
		let groupLabel: string;

		if (schema.layout.type === 'tabbed') {
			if (parts.length === 2) {
				const [tabLabel, grpLabel] = parts;
				let tab = schema.layout.tabs.find((t) => t.label.toLowerCase() === tabLabel.toLowerCase());

				if (!tab) {
					const newTabId = addTab(schema);
					tab = schema.layout.tabs.find((t) => t.id === newTabId);
					if (tab) {
						tab.label = tabLabel;
						builderState.state.activeTabId = newTabId;
						toast.success(`Created new tab: ${tabLabel}`);
					}
				}

				if (!tab) return;
				tabId = tab.id;
				groupLabel = grpLabel;
			} else {
				groupLabel = parts[0];
				if (builderState.state.activeTabId) {
					tabId = builderState.state.activeTabId;
				} else if (schema.layout.tabs.length > 0) {
					tabId = schema.layout.tabs[0].id;
				} else {
					const newTabId = addTab(schema);
					tabId = newTabId;
					builderState.state.activeTabId = newTabId;
				}
			}

			const tab = schema.layout.tabs.find((t) => t.id === tabId);
			if (!tab) return;

			// Find or create group
			let group = tab.groups.find((g) => g.label.toLowerCase() === groupLabel.toLowerCase());
			if (!group) {
				addGroup(schema, tabId);
				group = tab.groups[tab.groups.length - 1];
				group.label = groupLabel;
				toast.success(`Created new group: ${groupLabel}`);
			}

			const asInput = isInputItem(item);
			const result = dropItem({
				schema,
				group,
				paramId: item.id,
				displayName: item.nickname || (asInput ? item.name : 'Unknown'),
				itemType: asInput ? 'input' : 'output',
				availableInputs: builderState.state.availableInputs,
				availableOutputs: builderState.state.availableOutputs,
				paramType: asInput ? item.type : undefined,
				widgetType: asInput ? undefined : outputWidgetType(item.type as DiscoveredOutput['type']),
				outputType: asInput ? undefined : item.type
			});

			if (result.added)
				toast.success(`Added ${item.nickname || 'item'} to ${tab.label} / ${group.label}`);
		} else if (schema.layout.type === 'flat') {
			groupLabel = parts[parts.length - 1];

			let group = schema.layout.groups.find(
				(g) => g.label.toLowerCase() === groupLabel.toLowerCase()
			);
			if (!group) {
				addGroup(schema, '');
				group = schema.layout.groups[schema.layout.groups.length - 1];
				group.label = groupLabel;
				toast.success(`Created new group: ${groupLabel}`);
			}

			const asInput = isInputItem(item);
			const result = dropItem({
				schema,
				group,
				paramId: item.id,
				displayName: item.nickname || (asInput ? item.name : 'Unknown'),
				itemType: asInput ? 'input' : 'output',
				availableInputs: builderState.state.availableInputs,
				availableOutputs: builderState.state.availableOutputs,
				paramType: asInput ? item.type : undefined,
				widgetType: asInput ? undefined : outputWidgetType(item.type as DiscoveredOutput['type']),
				outputType: asInput ? undefined : item.type
			});

			if (result.added) toast.success(`Added ${item.nickname || 'item'} to ${group.label}`);
		}
	}

	function onAddTab() {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		const newTabId = addTab(schema);
		builderState.state.activeTabId = newTabId;
	}

	function onRemoveTab(tabId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		removeTab(schema, tabId);

		if (
			schema.layout.type === 'tabbed' &&
			builderState.state.activeTabId === tabId &&
			schema.layout.tabs.length > 0
		) {
			builderState.state.activeTabId = schema.layout.tabs[0].id;
		}
	}

	function onReorderTabs(fromIndex: number, toIndex: number) {
		const context = ensureSchema();
		if (!context) return;

		context.builderState.history.push($state.snapshot(context.schema));

		reorderTabs(context.schema, fromIndex, toIndex);
	}

	function onReorderGroups(tabId: string, fromIndex: number, toIndex: number) {
		const context = ensureSchema();
		if (!context) return;

		context.builderState.history.push($state.snapshot(context.schema));

		reorderGroups(context.schema, tabId, fromIndex, toIndex);
	}

	function onMoveGroupToTab(sourceTabId: string, groupId: string, targetTabId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		if (sourceTabId === targetTabId) return;

		builderState.history.push($state.snapshot(schema));

		const sourceTab =
			schema.layout.type === 'tabbed'
				? schema.layout.tabs.find((t) => t.id === sourceTabId)
				: undefined;
		const labelBefore = sourceTab?.groups.find((g) => g.id === groupId)?.label;

		const moved = moveGroupToTab(schema, sourceTabId, groupId, targetTabId);
		if (!moved) return;

		if (schema.layout.type === 'tabbed') {
			const targetTab = schema.layout.tabs.find((t) => t.id === targetTabId);
			if (targetTab) {
				builderState.state.activeTabId = targetTabId;
				const label = targetTab.groups.find((g) => g.id === groupId)?.label;
				toast.success(
					label !== labelBefore
						? `Moved group to ${targetTab.label} as “${label}”: that tab already had a “${labelBefore}”`
						: `Moved group to ${targetTab.label}`
				);
			}
		}
	}

	function onAddGroup(tabId: string) {
		const context = ensureSchema();
		if (!context) return;

		context.builderState.history.push($state.snapshot(context.schema));

		addGroup(context.schema, tabId);
	}

	function onRemoveGroup(tabId: string, groupId: string) {
		const context = ensureSchema();
		if (!context) return;

		context.builderState.history.push($state.snapshot(context.schema));

		removeGroup(context.schema, tabId, groupId);
	}

	function onRemoveItem(tabId: string, groupId: string, itemId: string) {
		const context = ensureSchema();
		if (!context) return;

		context.builderState.history.push($state.snapshot(context.schema));

		removeItem(context.schema, tabId, groupId, itemId);
	}

	function onAddLineBreak(tabId: string, groupId: string) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		let group: GroupConfig | undefined;
		if (schema.layout.type === 'tabbed') {
			group = schema.layout.tabs.find((t) => t.id === tabId)?.groups.find((g) => g.id === groupId);
		} else if (schema.layout.type === 'flat') {
			group = schema.layout.groups.find((g) => g.id === groupId);
		}
		if (!group) return;

		group.items.push({ id: crypto.randomUUID().substring(0, 8), type: 'linebreak' });
	}

	/**
	 * Bulk-import the given GH group names: for each, create (or reuse) a builder
	 * group with the same label in the active tab (or flat layout) and add every
	 * unplaced input/output whose `groupName` matches.
	 */
	function onImportGhGroups(
		groupNames: string[],
		availableInputs: DiscoveredInput[],
		availableOutputs: DiscoveredOutput[],
		placedIds: Set<string>
	) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		if (groupNames.length === 0) return;

		builderState.history.push($state.snapshot(schema));

		let tabId = '';
		if (schema.layout.type === 'tabbed') {
			if (builderState.state.activeTabId) {
				tabId = builderState.state.activeTabId;
			} else if (schema.layout.tabs.length > 0) {
				tabId = schema.layout.tabs[0].id;
			} else {
				const newTabId = addTab(schema);
				tabId = newTabId;
				builderState.state.activeTabId = newTabId;
			}
		}

		let totalAdded = 0;

		for (const groupName of groupNames) {
			let group: GroupConfig | undefined;

			if (schema.layout.type === 'tabbed') {
				const tab = schema.layout.tabs.find((t) => t.id === tabId);
				if (!tab) continue;

				group = tab.groups.find((g) => g.label.toLowerCase() === groupName.toLowerCase());
				if (!group) {
					addGroup(schema, tabId);
					group = tab.groups[tab.groups.length - 1];
					group.label = groupName;
				}
			} else if (schema.layout.type === 'flat') {
				group = schema.layout.groups.find((g) => g.label.toLowerCase() === groupName.toLowerCase());
				if (!group) {
					addGroup(schema, '');
					group = schema.layout.groups[schema.layout.groups.length - 1];
					group.label = groupName;
				}
			}

			if (!group) continue;

			const inputsForGroup = availableInputs.filter(
				(i) => i.groupName?.trim() === groupName && !placedIds.has(i.id)
			);
			const outputsForGroup = availableOutputs.filter(
				(o) => o.groupName?.trim() === groupName && !placedIds.has(o.id)
			);

			for (const param of inputsForGroup) {
				const result = handleItemDrop({
					schema,
					group,
					paramId: param.id,
					displayName: param.nickname || param.name || 'unnamed',
					itemType: 'input',
					availableInputs,
					availableOutputs,
					paramType: param.type
				});
				if (result.added) totalAdded++;
			}

			for (const output of outputsForGroup) {
				const result = handleItemDrop({
					schema,
					group,
					paramId: output.id,
					displayName: output.nickname,
					itemType: 'output',
					availableInputs,
					availableOutputs,
					widgetType: outputWidgetType(output.type),
					outputType: output.type
				});
				if (result.added) totalAdded++;
			}
		}

		if (totalAdded > 0) {
			toast.success(`Imported ${totalAdded} item(s) from ${groupNames.length} GH group(s)`);
		} else {
			toast.info('No new items to import: all already placed.');
		}
	}

	function onBatchConvertToSliders(onSuccess: () => void) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		const result = batchSetNumberWidgetType(schema, true);
		if (result.changed > 0) {
			toast.success(`Converted ${result.changed} number input(s) to sliders`);
			onSuccess();
		} else {
			toast.info('No number inputs found to convert');
		}
	}

	function onBatchConvertToNumberInputs(onSuccess: () => void) {
		const context = ensureSchema();
		if (!context) return;
		const { builderState, schema } = context;

		builderState.history.push($state.snapshot(schema));

		const result = batchSetNumberWidgetType(schema, false);
		if (result.changed > 0) {
			toast.success(`Converted ${result.changed} slider(s) to number inputs`);
			onSuccess();
		} else {
			toast.info('No sliders found to convert');
		}
	}

	return {
		onParameterDrop,
		onReorder,
		onAddToGroup,
		onAddSelectedToGroup,
		onMoveSelectedToGroup,
		onAddCanvasSelection,
		onCarrySelection,
		onDropOnTab,
		onAddToNewGroup,
		onAddTab,
		onRemoveTab,
		onReorderTabs,
		onReorderGroups,
		onMoveGroupToTab,
		onAddGroup,
		onRemoveGroup,
		onRemoveItem,
		onAddLineBreak,
		onBatchConvertToSliders,
		onBatchConvertToNumberInputs,
		onImportGhGroups
	};
}
