import { describe, expect, it } from 'vitest';
import type { TextWidgetConfig } from '@selvajs/schemas';
import { createDefaultWidgetConfig } from '../widget-config';

const placeholder = (param: Parameters<typeof createDefaultWidgetConfig>[1]) =>
	(createDefaultWidgetConfig('text', param, 'input') as TextWidgetConfig).placeholder;

describe('createDefaultWidgetConfig — text input', () => {
	it('asks for the input by name', () => {
		expect(placeholder({ type: 'text', nickname: 'Label' })).toBe('Enter Label');
	});

	it('has no placeholder for an input discovery has not reported', () => {
		expect(placeholder({ type: 'text' })).toBeUndefined();
	});
});
