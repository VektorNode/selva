import type { ViewerOptions } from '@selvajs/schemas';
import { DEFAULT_VIEWER_BACKGROUND } from '@selvajs/visualization/defaults';
import { DEFAULT_LOOK } from '@selvajs/visualization/render';
import type { ViewerConfig } from './Viewer.svelte';

const DEFAULT_VIEWER_CONFIG: Required<Omit<ViewerConfig, 'camera'>> = {
	showScreenshotButton: true,
	showFullscreenButton: true,
	showSceneManager: true,
	showToolsMenu: true,
	showGridToggle: true,
	showDisplayMenu: true,
	enableMeshClick: true,
	backgroundColor: DEFAULT_VIEWER_BACKGROUND,
	look: DEFAULT_LOOK,
	showEdges: false
};

/** A field present but undefined counts as unset: a layout passes along what its schema left out. */
export function withViewerDefaults(
	config: ViewerConfig
): typeof DEFAULT_VIEWER_CONFIG & Pick<ViewerConfig, 'camera'> {
	const set = Object.entries(config).filter(([, value]) => value !== undefined);
	return { ...DEFAULT_VIEWER_CONFIG, ...Object.fromEntries(set) };
}

/** What the definition's author chose wins over the host's config. */
export function schemaViewerConfig(
	options: ViewerOptions | undefined,
	host: ViewerConfig
): ViewerConfig {
	return {
		...host,
		backgroundColor: options?.backgroundColor ?? host.backgroundColor,
		look: options?.look ?? host.look,
		camera: options?.camera ?? host.camera
	};
}
