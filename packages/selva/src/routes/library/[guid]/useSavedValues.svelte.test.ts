import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UISchema } from '@selvajs/schemas';

const { invalidate, toast } = vi.hoisted(() => ({
	invalidate: vi.fn<(dependency: string, keepState?: boolean) => Promise<void>>(),
	toast: { success: vi.fn(), warning: vi.fn(), dismiss: vi.fn() }
}));
vi.mock('$app/navigation', () => ({ invalidate }));
vi.mock('@selvajs/ui', () => ({ toast }));

import { SAVED_VALUES_DEPENDENCY, savedValuesRecheckMs } from '#lib/saved-values.js';
import { useSavedValues } from './useSavedValues.svelte.js';

const schema = (width: number) =>
	({
		inputs: [{ id: 'width', paramType: 'number', default: width }],
		outputs: []
	}) as unknown as UISchema;

const pending = {
	schema: schema(1),
	currentDefinition: 'tower',
	channel: 'live',
	versionId: null as string | null,
	defaultsPending: true,
	defaultsReading: true
};
const arrived = { ...pending, schema: schema(1200), defaultsPending: false };

let destroy = () => {};

function open(initial: typeof pending, values: Record<string, unknown> = { width: 1 }) {
	let data = $state.raw(initial);
	const loadValues = vi.fn();
	let saved!: ReturnType<typeof useSavedValues>;
	destroy = $effect.root(() => {
		saved = useSavedValues(() => data);
	});
	saved.onReady({ getSession: () => ({ values }), loadValues });
	return {
		saved,
		loadValues,
		navigate(next: typeof pending) {
			data = next;
			flushSync();
		},
		/** What the page's load returns from the next recheck on. */
		loadReturns(next: typeof pending) {
			invalidate.mockImplementation(async () => {
				data = { ...next };
			});
		}
	};
}

const recheck = (attempt: number) => vi.advanceTimersByTimeAsync(savedValuesRecheckMs(attempt));

beforeEach(() => {
	vi.useFakeTimers();
	invalidate.mockReset().mockResolvedValue();
});

afterEach(() => {
	destroy();
	vi.useRealTimers();
	vi.clearAllMocks();
});

describe('useSavedValues', () => {
	it('holds from the first render, before any effect has run', () => {
		expect(open(pending).saved.reading).toBe(true);
	});

	it('neither holds nor repeats the load when the saved values are there', async () => {
		const { saved } = open(arrived);
		flushSync();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(saved.reading).toBe(false);
		expect(invalidate).not.toHaveBeenCalled();
	});

	it('loads the saved values once they arrive, and releases the hold', async () => {
		const { saved, loadValues, loadReturns } = open(pending);
		flushSync();
		loadReturns(pending);
		await recheck(0);
		expect(saved.reading).toBe(true);
		loadReturns(arrived);
		await recheck(1);

		expect(invalidate).toHaveBeenCalledTimes(2);
		// The second argument keeps an open dialog open.
		expect(invalidate).toHaveBeenCalledWith(SAVED_VALUES_DEPENDENCY, true);
		expect(loadValues).toHaveBeenCalledExactlyOnceWith({ width: 1200 });
		expect(toast.success).toHaveBeenCalledOnce();
		expect(saved.reading).toBe(false);
	});

	it('leaves an input the user changed, and says nothing', async () => {
		const { saved, loadValues, loadReturns } = open(pending, { width: 800 });
		flushSync();
		loadReturns(arrived);
		await recheck(0);
		expect(loadValues).not.toHaveBeenCalled();
		expect(toast.success).not.toHaveBeenCalled();
		expect(saved.reading).toBe(false);
	});

	it('warns and stops when Compute is no longer reading them', async () => {
		const { saved, loadReturns } = open(pending);
		flushSync();
		loadReturns({ ...pending, defaultsReading: false });
		await recheck(0);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(toast.warning).toHaveBeenCalledOnce();
		expect(saved.reading).toBe(false);
		expect(invalidate).toHaveBeenCalledOnce();
	});

	it('tries again after a recheck that failed', async () => {
		open(pending);
		flushSync();
		invalidate.mockRejectedValue(new Error('offline'));
		await recheck(0);
		await recheck(1);
		expect(invalidate).toHaveBeenCalledTimes(2);
	});

	it('gives the form the same schema object until its content changes', () => {
		const { saved, navigate } = open(pending);
		const first = saved.formSchema;
		navigate({ ...pending, schema: schema(1) });
		expect(saved.formSchema).toBe(first);
		navigate(arrived);
		expect(saved.formSchema).toEqual(schema(1200));
	});

	it('drops a recheck that returns after the page moved to another definition', async () => {
		const { saved, loadValues, navigate } = open(pending);
		flushSync();
		let finish = () => {};
		invalidate.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
		await recheck(0);
		navigate({ ...arrived, currentDefinition: 'bridge' });
		finish();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(loadValues).not.toHaveBeenCalled();
		expect(saved.reading).toBe(false);
		expect(invalidate).toHaveBeenCalledOnce();
	});

	it('stops when the page closes', async () => {
		open(pending);
		flushSync();
		destroy();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(invalidate).not.toHaveBeenCalled();
	});
});
