import { describe, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { runGroupStoreConformance, runProvenanceStoreConformance } from '@selvajs/platform/testing';
import { LocalGroupStore } from '../LocalGroupStore.js';
import { LocalProvenanceStore } from '../LocalProvenanceStore.js';

describe('LocalGroupStore and LocalProvenanceStore', () => {
	let tempDir: string;

	beforeEach(async () => {
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'selva-groups-'));
	});

	afterEach(async () => {
		await fs.rm(tempDir, { recursive: true, force: true });
	});

	runGroupStoreConformance({
		name: 'LocalGroupStore',
		createStore: () => new LocalGroupStore(path.join(tempDir, 'groups.json')),
		strictDenials: true
	});

	runProvenanceStoreConformance({
		name: 'LocalProvenanceStore',
		createStore: () => new LocalProvenanceStore(path.join(tempDir, 'provenance.json'))
	});
});
