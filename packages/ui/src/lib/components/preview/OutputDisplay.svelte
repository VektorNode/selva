<script lang="ts">
	import type { OutputLayoutItem } from '@selvajs/schemas';
	import { subFolderSegments, type FileData } from '@selvajs/compute/core';
	import ChartOutput from './ChartOutput.svelte';
	import ImageOutput from './ImageOutput.svelte';
	import {
		downloadFiles,
		formatFileSize,
		getBase64FileSize,
		isFileData
	} from '#lib/utils/file-download.js';
	import { Button } from '../primitives';
	import { Folder, FolderOpen, FileIcon, ChevronRight } from '@lucide/svelte';
	import HelpButton from './HelpButton.svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { Label } from '#lib/components/primitives/label/index.js';
	import { getLocaleContext } from '#lib/i18n/localeContext.svelte.js';
	import { getDeferredFilesContext } from '#lib/contexts/deferredFilesContext.svelte.js';
	import { formatCount, formatMessage } from '#lib/i18n/messages.js';

	interface Props {
		item: OutputLayoutItem;
		value: any;
		displayName?: string;
	}

	let { item, value, displayName }: Props = $props();

	const locale = getLocaleContext();
	const t = $derived(locale.messages);

	let copied = $state(false);
	let copyTimeout: ReturnType<typeof setTimeout>;

	const label = $derived(displayName || item.displayName || item.paramId);
	const isObjectValue = $derived(typeof value === 'object' && value !== null);
	const formattedValue = $derived(
		value == null ? '' : isObjectValue ? JSON.stringify(value, null, 2) : String(value)
	);
	const hasValue = $derived(value != null);

	const boxClass = 'min-h-12.5 rounded-md px-3 py-3 text-sm border border-border-strong';

	async function copyToClipboard() {
		try {
			await navigator.clipboard.writeText(formattedValue);
			copied = true;
			clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => (copied = false), 2000);
		} catch (err) {
			console.error('Failed to copy:', err);
		}
	}

	let downloading = $state(false);
	let downloadError = $state<string | null>(null);

	const deferredContext = getDeferredFilesContext();
	// This output's files were skipped by a preview, and one full solve makes them.
	const deferred = $derived.by(() => {
		const files = deferredContext?.files;
		return files && files.status !== 'none' && files.ids.includes(item.paramId) ? files : null;
	});
	const fileValue = $derived(deferred?.status === 'ready' ? deferred.outputs[item.paramId] : value);

	let now = $state(Date.now());
	$effect(() => {
		if (deferred?.status !== 'making') return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const elapsed = $derived.by(() => {
		if (deferred?.status !== 'making') return '';
		const s = Math.max(0, Math.floor((now - deferred.startedAt) / 1000));
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	});

	const filesArray = $derived(
		!fileValue
			? []
			: Array.isArray(fileValue)
				? fileValue.filter(isFileData)
				: isFileData(fileValue)
					? [fileValue]
					: []
	);
	const fileCount = $derived(filesArray.length);
	const totalSize = $derived(filesArray.reduce((sum, f) => sum + getBase64FileSize(f.data), 0));

	type TreeNode =
		| { type: 'file'; file: FileData }
		| { type: 'folder'; name: string; children: SvelteMap<string, TreeNode> };

	function buildTree(files: FileData[]): SvelteMap<string, TreeNode> {
		const root = new SvelteMap<string, TreeNode>();
		for (let i = 0; i < files.length; i++) {
			const file = files[i];
			const parts = subFolderSegments(file.subFolder);
			let current = root;
			for (const part of parts) {
				if (!current.has(part)) {
					current.set(part, { type: 'folder', name: part, children: new SvelteMap() });
				}
				const node = current.get(part)!;
				if (node.type === 'folder') current = node.children;
			}
			const baseKey = `${file.fileName}${file.fileType ?? ''}`;
			const key = current.has(baseKey) ? `${baseKey}#${i}` : baseKey;
			current.set(key, { type: 'file', file });
		}
		return root;
	}

	function collectFolderPaths(nodes: Map<string, TreeNode>, prefix = ''): string[] {
		const paths: string[] = [];
		for (const [key, node] of nodes) {
			if (node.type === 'folder') {
				const path = prefix ? `${prefix}/${key}` : key;
				paths.push(path);
				paths.push(...collectFolderPaths(node.children, path));
			}
		}
		return paths;
	}

	const hasSubFolders = $derived(filesArray.some((f) => f.subFolder && f.subFolder.length > 0));
	const fileTree = $derived(hasSubFolders ? buildTree(filesArray) : null);

	function fullPath(f: FileData): string {
		const folder = subFolderSegments(f.subFolder).join('/');
		const name = `${f.fileName}${f.fileType ?? ''}`;
		return folder ? `${folder}/${name}` : name;
	}

	const duplicatePaths = $derived.by(() => {
		const seen: Record<string, number> = {};
		for (const f of filesArray) {
			const key = fullPath(f);
			seen[key] = (seen[key] ?? 0) + 1;
		}
		return Object.entries(seen)
			.filter(([, n]) => n > 1)
			.map(([path]) => path);
	});
	const hasDuplicates = $derived(duplicatePaths.length > 0);

	let expandedFolders = new SvelteSet<string>();

	$effect(() => {
		if (fileTree) {
			expandedFolders.clear();
			for (const path of collectFolderPaths(fileTree)) {
				expandedFolders.add(path);
			}
		}
	});

	function toggleFolder(path: string) {
		if (expandedFolders.has(path)) expandedFolders.delete(path);
		else expandedFolders.add(path);
	}

	async function handleDownload() {
		if (fileCount === 0) return;
		downloading = true;
		downloadError = null;
		try {
			if (fileCount === 1) {
				await downloadFiles(filesArray[0], filesArray[0].fileName);
			} else {
				const fileName = displayName
					? displayName.replace(/[^a-z0-9]/gi, '_').toLowerCase()
					: 'download';
				await downloadFiles(filesArray, fileName);
			}
		} catch (err) {
			downloadError = err instanceof Error ? err.message : t.downloadFailed;
			console.error('[OutputDisplayWidget] Download error:', err);
		} finally {
			downloading = false;
		}
	}
</script>

{#snippet fieldHeader()}
	<div class="gap-2 flex items-center">
		<Label>
			<span class={item.widgetType === 'number' ? 'text-xs font-normal text-muted-foreground' : ''}>
				{label}
			</span>
		</Label>
		{#if item.description}
			<HelpButton {label} description={item.description} nameTemplate={locale.messages.helpFor} />
		{/if}
	</div>
{/snippet}

{#snippet placeholder()}
	<span class="text-muted-foreground not-italic">{t.waitingForData}</span>
{/snippet}

{#snippet treeNodes(nodes: Map<string, TreeNode>, path: string)}
	{#each nodes as [key, node] (key)}
		{#if node.type === 'folder'}
			{@const folderPath = path ? `${path}/${node.name}` : node.name}
			{@const isOpen = expandedFolders.has(folderPath)}
			<div>
				<button
					onclick={() => toggleFolder(folderPath)}
					class="gap-1.5 py-0.5 text-xs flex w-full items-center text-muted-foreground transition-colors hover:text-foreground"
				>
					<ChevronRight
						size={12}
						class="shrink-0 transition-transform duration-150 {isOpen ? 'rotate-90' : ''}"
					/>
					{#if isOpen}
						<FolderOpen size={13} class="shrink-0 text-primary/70" />
					{:else}
						<Folder size={13} class="shrink-0 text-primary/70" />
					{/if}
					<span class="font-medium">{node.name}</span>
				</button>
				{#if isOpen}
					<div class="ml-4 pl-2 border-l border-border-strong">
						{@render treeNodes(node.children, folderPath)}
					</div>
				{/if}
			</div>
		{:else}
			<div class="gap-1.5 py-0.5 flex items-center justify-between">
				<div class="gap-1.5 min-w-0 flex items-center">
					<FileIcon size={12} class="shrink-0 text-muted-foreground" />
					<span class="text-xs truncate text-foreground">
						{node.file.fileName}{node.file.fileType}
					</span>
				</div>
				<span class="text-xs shrink-0 text-muted-foreground">
					{formatFileSize(getBase64FileSize(node.file.data))}
				</span>
			</div>
		{/if}
	{/each}
{/snippet}

{#snippet deferredDisplay()}
	{#if deferred?.status === 'waiting'}
		<div class="gap-2 flex flex-col">
			<div
				class="px-3 py-3 text-sm rounded-md border border-border-strong bg-muted text-muted-foreground"
			>
				{t.filesMadeOnDownload}
			</div>
			<Button
				onclick={() => deferredContext?.make()}
				disabled={deferredContext?.isSolving}
				class="w-full"
			>
				{t.download}
			</Button>
		</div>
	{:else if deferred?.status === 'making'}
		<div class="gap-2 flex flex-col">
			<div
				class="gap-2 px-3 py-3 flex flex-col rounded-md border border-border-strong bg-muted"
				role="status"
			>
				<div class="gap-2 flex items-center justify-between">
					<span class="text-sm font-medium text-foreground">{t.makingFiles}</span>
					<span class="text-xs shrink-0 text-muted-foreground tabular-nums">{elapsed}</span>
				</div>
				<div class="h-1 overflow-hidden rounded-full bg-selected">
					<div class="animate-pulse h-full w-full rounded-full bg-primary"></div>
				</div>
			</div>
			<Button variant="outline" onclick={() => deferredContext?.cancel()} class="w-full">
				{t.cancel}
			</Button>
		</div>
	{:else if deferred?.status === 'empty'}
		<div
			class="px-3 py-3 text-sm rounded-md border border-border-strong bg-muted text-muted-foreground"
		>
			{t.noFilesForInputs}
		</div>
	{:else if deferred?.status === 'failed'}
		<div class="gap-2 flex flex-col">
			<div
				class="px-3 py-2 text-sm rounded-md border border-destructive bg-destructive/10 text-destructive"
			>
				{deferred.error}
			</div>
			<Button
				variant="outline"
				onclick={() => deferredContext?.make()}
				disabled={deferredContext?.isSolving}
				class="w-full"
			>
				{t.tryAgain}
			</Button>
		</div>
	{/if}
{/snippet}

{#snippet fileDisplay()}
	{#if deferred && deferred.status !== 'ready'}
		{@render deferredDisplay()}
	{:else if fileCount === 0}
		<div
			class="px-3 py-3 text-sm rounded-md border border-border-strong bg-muted text-muted-foreground"
		>
			{t.waitingForFiles}
		</div>
	{:else}
		<div class="gap-2 flex flex-col">
			<div class="px-3 py-2 rounded-md border border-border-strong bg-muted">
				<div class="gap-2 flex items-center justify-between">
					<span class="min-w-0 text-sm font-medium truncate text-foreground">
						{fileCount === 1
							? `${filesArray[0].fileName}${filesArray[0].fileType}`
							: formatMessage(t.fileCount, { count: fileCount })}
					</span>
					<span class="text-xs shrink-0 text-muted-foreground">{formatFileSize(totalSize)}</span>
				</div>
				{#if fileCount > 1}
					<div class="mt-2">
						{#if fileTree}
							{@render treeNodes(fileTree, '')}
						{:else}
							<div class="gap-1 flex flex-col">
								{#each filesArray as file, i (fullPath(file) + '#' + i)}
									<div
										class="gap-2 text-xs flex items-center justify-between text-muted-foreground"
									>
										<span class="min-w-0 truncate">{file.fileName}{file.fileType}</span>
										<span class="shrink-0">{formatFileSize(getBase64FileSize(file.data))}</span>
									</div>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			</div>
			{#if deferred?.status === 'ready'}
				<span class="text-xs text-muted-foreground">
					{formatMessage(t.filesMadeIn, {
						seconds: Math.max(1, Math.round(deferred.durationMs / 1000))
					})}
				</span>
			{/if}
			{#if hasDuplicates}
				<div
					class="px-3 py-2 text-sm rounded-md border border-destructive bg-destructive/10 text-destructive"
				>
					<div class="font-medium">{t.duplicateFilesTitle}</div>
					<div class="mt-1 text-xs">
						{formatCount(duplicatePaths.length, t.duplicatePathsOne, t.duplicatePathsOther)}
					</div>
					<ul class="mt-1 ml-4 text-xs list-disc">
						{#each duplicatePaths as path (path)}
							<li class="truncate"><span class="font-mono">{path}</span></li>
						{/each}
					</ul>
					<div class="mt-1 text-xs">{t.duplicateFilesHint}</div>
				</div>
			{/if}
			{#if downloadError}
				<div
					class="px-3 py-2 text-sm rounded-md border border-destructive bg-destructive/10 text-destructive"
				>
					{downloadError}
				</div>
			{/if}
			<Button onclick={handleDownload} disabled={downloading || hasDuplicates} class="w-full">
				{downloading
					? t.downloading
					: fileCount === 1
						? t.downloadFile
						: formatMessage(t.downloadFiles, { count: fileCount })}
			</Button>
		</div>
	{/if}
{/snippet}

<!-- Dynamic value list outputs are routing sinks (their options feed an input), not displayed. -->
{#if item.widgetType !== 'dynamicValueList'}
	<div
		role="group"
		class="group/field flex flex-col {item.widgetType === 'number' ? 'gap-0.5' : 'gap-2'}"
	>
		{@render fieldHeader()}

		{#if item.widgetType === 'chart'}
			<ChartOutput
				{item}
				value={typeof value === 'string' ? value : value != null ? JSON.stringify(value) : ''}
			/>
		{:else if item.widgetType === 'image'}
			<ImageOutput {item} {value} />
		{:else if item.widgetType === 'file'}
			{@render fileDisplay()}
		{:else if item.widgetType === 'number'}
			<div class="min-h-8 text-2xl font-semibold wrap-break-word text-foreground tabular-nums">
				{#if hasValue}
					{formattedValue}
				{:else}
					<span class="text-base font-normal">{@render placeholder()}</span>
				{/if}
			</div>
		{:else if item.widgetType === 'text'}
			<div class="group relative">
				{#if isObjectValue}
					<pre
						class="{boxClass} max-h-96 font-mono overflow-auto bg-muted wrap-anywhere text-foreground">{formattedValue}</pre>
				{:else}
					<div
						class="{boxClass} bg-muted wrap-anywhere wrap-break-word whitespace-pre-wrap text-foreground"
					>
						{#if hasValue}{value}{:else}{@render placeholder()}{/if}
					</div>
				{/if}
				{#if hasValue}
					<div
						class="right-2 top-2 absolute transition-opacity pointer-coarse:hidden {copied
							? 'opacity-100'
							: 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}"
					>
						<Button onclick={copyToClipboard} size="sm">
							{copied ? t.copied : t.copy}
						</Button>
					</div>
				{/if}
			</div>
		{:else}
			<!-- Type check only: a schema from a newer version can still get here, and renders no value. -->
			{@const _unhandled: never = item}
		{/if}
	</div>
{/if}
