import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEWER_BACKGROUND } from '@selvajs/visualization/defaults';
import { schemaViewerConfig, withViewerDefaults } from '../viewer-config';

describe('viewer config', () => {
	it('takes the author’s choices over the host’s', () => {
		const camera = { direction: [1, 0, 0] };
		const host = { backgroundColor: '#111111', look: 'studio', showGridToggle: false } as const;
		expect(schemaViewerConfig({ backgroundColor: '#222222', look: 'night', camera }, host)).toEqual(
			{ backgroundColor: '#222222', look: 'night', camera, showGridToggle: false }
		);
		expect(schemaViewerConfig({}, host)).toMatchObject(host);
	});

	it('paints the default background when neither sets one', () => {
		const config = withViewerDefaults(schemaViewerConfig(undefined, {}));
		expect(config.backgroundColor).toBe(DEFAULT_VIEWER_BACKGROUND);
		expect(config.look).toBe('technical');
	});

	it('keeps a switch the host turned off', () => {
		expect(withViewerDefaults({ showToolsMenu: false }).showToolsMenu).toBe(false);
	});
});
