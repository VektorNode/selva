import { afterEach, beforeEach, describe } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { randomUUID } from 'node:crypto';
import { runStoredFieldsConformance } from '@selvajs/platform/testing';
import { LocalDataProvider } from '../LocalDataProvider.js';

describe('LocalDataProvider', () => {
	let tempDir: string;

	beforeEach(async () => {
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'selva-stored-fields-'));
	});

	afterEach(async () => {
		await fs.rm(tempDir, { recursive: true, force: true });
	});

	runStoredFieldsConformance({
		name: 'LocalDataProvider',
		createProvider: () =>
			LocalDataProvider.fromEnv({ DATA_PATH: tempDir, SELVA_AT_REST_KEY: '0'.repeat(64) }),
		seedUser: () => randomUUID(),
		groups: true
	});
});
