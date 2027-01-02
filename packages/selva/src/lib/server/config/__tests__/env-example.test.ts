import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_SETTINGS } from '../settings.js';

const example = readFileSync(new URL('../../../../../.env.example', import.meta.url), 'utf8');

// .env.example is where operators look a variable up. A setting missing there exists only for
// someone who runs `selva config show`.
describe('.env.example', () => {
	it('mentions every setting in the manifest', () => {
		const missing = ALL_SETTINGS.map((s) => s.key).filter(
			(key) => !new RegExp(`\\b${key}\\b`).test(example)
		);
		expect(missing).toEqual([]);
	});
});
