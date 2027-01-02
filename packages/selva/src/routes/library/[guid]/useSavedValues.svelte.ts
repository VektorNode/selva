import { untrack } from 'svelte';
import { invalidate } from '$app/navigation';
import { toast } from '@selvajs/ui';
import type { UISchema } from '@selvajs/schemas';
import {
	SAVED_VALUES_DEPENDENCY,
	lateSavedValues,
	savedValuesRecheckMs
} from '#lib/saved-values.js';

const SAVED_VALUES_TOAST = 'saved-values';

interface SavedValuesData {
	schema: UISchema;
	currentDefinition: string;
	channel: string;
	versionId?: string | null;
	/** The schema still carries the stored defaults, not the values saved in the file. */
	defaultsPending: boolean;
	/** Compute is reading the saved values now, so a later load can have them. */
	defaultsReading: boolean;
}

interface FormApi {
	getSession(): { values: Readonly<Record<string, unknown>> };
	loadValues(values: Record<string, unknown>): void;
}

/**
 * Repeats the page's load until the values saved in the file have arrived, then puts them into
 * the inputs the user has not changed.
 */
export function useSavedValues(getData: () => SavedValuesData) {
	// A repeated load returns an equal schema as a new object. The form keeps the one it has
	// until the content changes, or every recheck would re-render it under the user's hands.
	let held: { json: string; schema: UISchema } | undefined;
	const formSchema = $derived.by(() => {
		const { schema } = getData();
		const json = JSON.stringify(schema);
		if (held?.json !== json) held = { json, schema };
		return held.schema;
	});

	let app: FormApi | undefined;

	// Set from the load, not only by the effect below, so the app's first render already holds.
	let reading = $state(untrack(() => getData().defaultsPending));

	// Revalidation replaces the data while polling. Only a different definition, channel or
	// version should restart the poll.
	const target = $derived.by(() => {
		const { currentDefinition, channel, versionId } = getData();
		return JSON.stringify([currentDefinition, channel, versionId]);
	});
	$effect(() => {
		void target;
		return untrack(watch);
	});

	function watch(): (() => void) | undefined {
		if (!getData().defaultsPending) return;
		const before = formSchema;
		let attempt = 0;
		let timer: ReturnType<typeof setTimeout>;
		let stopped = false;
		reading = true;

		async function recheck() {
			// `keepState`: an open dialog held in `page.state` must survive the recheck. A failed
			// recheck counts as "not yet".
			await invalidate(SAVED_VALUES_DEPENDENCY, true).catch(() => {});
			if (stopped) return;

			const data = getData();
			if (!data.defaultsPending) {
				reading = false;
				const late = app ? lateSavedValues(before, data.schema, app.getSession().values) : {};
				if (Object.keys(late).length === 0) {
					toast.dismiss(SAVED_VALUES_TOAST);
					return;
				}
				app?.loadValues(late);
				toast.success('Saved values loaded', {
					id: SAVED_VALUES_TOAST,
					description: 'Inputs you had not changed were updated.',
					duration: 5000
				});
				return;
			}

			attempt += 1;
			if (!data.defaultsReading) {
				reading = false;
				toast.warning('Saved values not loaded', {
					id: SAVED_VALUES_TOAST,
					description:
						'Rhino.Compute could not read them. The form shows stored defaults. Reload the page in a minute to try again.',
					duration: Infinity
				});
				return;
			}
			timer = setTimeout(recheck, savedValuesRecheckMs(attempt));
		}
		timer = setTimeout(recheck, savedValuesRecheckMs(0));

		return () => {
			stopped = true;
			reading = false;
			clearTimeout(timer);
			toast.dismiss(SAVED_VALUES_TOAST);
		};
	}

	return {
		get formSchema() {
			return formSchema;
		},
		/**
		 * True while the saved values can still arrive. A solve started now would run on the stored
		 * defaults, and the saved values would then replace them under a result that no longer
		 * matches the form.
		 */
		get reading() {
			return reading;
		},
		onReady(api: FormApi) {
			app = api;
		}
	};
}
