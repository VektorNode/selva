import { describe, expect, it } from 'vitest';
import { PARAM_TYPE_TRAITS, paramTypeTraits } from '../index.js';

describe('paramTypeTraits', () => {
	it('reads the row of a known type', () => {
		expect(paramTypeTraits('file')).toBe(PARAM_TYPE_TRAITS.file);
	});

	it('has nothing for a type this build does not know', () => {
		for (const type of [undefined, '', 'hologram', 'Number', 'constructor']) {
			expect(paramTypeTraits(type)).toBeUndefined();
		}
	});
});
