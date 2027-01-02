import { vi } from 'vitest';
import type { UISchema } from '@selvajs/schemas';
import type { SolveDriver } from '@selvajs/solve/client';

export const schema = {
	id: 'test',
	name: 'Test',
	inputs: [{ id: 'a', paramId: 'a', paramType: 'text', default: 'x' }],
	outputs: [],
	layout: { type: 'flat', groups: [{ items: [] }] }
} as unknown as UISchema;

export function fakeDriver() {
	const stopEvents = vi.fn();
	return {
		isSolving: false as boolean,
		solve: vi.fn(),
		cancel: vi.fn(),
		reset: vi.fn(),
		onEvent: () => stopEvents,
		stopEvents
	} satisfies SolveDriver & Record<string, unknown>;
}
