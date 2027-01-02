import type { SupportedTypes } from '@selvajs/schemas';
import type { LiveSolveState, SolveSession, SolveSettlement } from '@selvajs/solve/client';

/** The solve as single props. Each one a host sets wins over the session's. */
export interface SolveProps {
	/**
	 * Overrides the session's. True labels the button "Press to calculate"; false keeps the plain
	 * "Calculate" on a first solve too.
	 */
	hasNeverSolved?: boolean;
	/** @deprecated Pass `session`. */
	meshes?: any[];
	/** @deprecated Pass `session`. */
	isSolving?: boolean;
	/** @deprecated Pass `session`. The live channel: step and count for the slow state. */
	live?: LiveSolveState;
	/** @deprecated Pass `session`. Without either, the solve status has no Abort. */
	onabort?: () => void;
	/** @deprecated Pass `session`. */
	hasPendingChanges?: boolean;
	/** @deprecated Pass `session`. */
	oncalculate?: () => void;
	/**
	 * @deprecated Pass `session`. Needed by `solvesFirst` actions; without either they run
	 * straight away.
	 */
	ensureSolved?: () => Promise<SolveSettlement>;
	/** @deprecated Pass `session`. */
	values?: Record<string, unknown>;
	/** @deprecated Pass `session`. */
	onValueChange?: (id: string, val: SupportedTypes, forceSolve?: boolean) => void | Promise<void>;
	/** @deprecated Pass `session`. */
	onLoadValues?: (values: Record<string, unknown>) => void | Promise<void>;
}

const NO_MESHES: unknown[] = [];

/**
 * What a layout shows and does about the solve: `props` where the host sets them, the session
 * otherwise. `getSession` may return null, for a host that builds its session late.
 *
 * Getters, and no `$derived` over `values`: see `reactiveSession`.
 */
export function layoutSolve(getSession: () => SolveSession | null | undefined, props: SolveProps) {
	// Not shared between layouts: the layout writes into the values it is given.
	const noValues: Record<string, unknown> = {};
	const abort = () => getSession()?.abort();
	const ensureSolved = () => getSession()!.ensureSolved();

	// Derived, unlike the rest: every session update re-runs what reads a getter, and the viewer
	// rebuilds its scene. A solve always brings a new array.
	const meshes = $derived(props.meshes ?? getSession()?.meshes ?? NO_MESHES);

	return {
		get meshes() {
			return meshes;
		},
		get isSolving() {
			return props.isSolving ?? getSession()?.isSolving ?? false;
		},
		get live() {
			return props.live ?? getSession()?.live;
		},
		get hasPendingChanges() {
			return props.hasPendingChanges ?? getSession()?.hasPendingChanges ?? false;
		},
		get hasNeverSolved() {
			return props.hasNeverSolved ?? getSession()?.hasNeverSolved ?? false;
		},
		get values() {
			return props.values ?? getSession()?.values ?? noValues;
		},
		get abort() {
			return props.onabort ?? (getSession() ? abort : undefined);
		},
		get ensureSolved() {
			return props.ensureSolved ?? (getSession() ? ensureSolved : undefined);
		},
		calculate() {
			if (props.oncalculate) props.oncalculate();
			else void getSession()?.solve();
		},
		setValue(id: string, value: SupportedTypes, forceSolve?: boolean) {
			if (props.onValueChange) return props.onValueChange(id, value, forceSolve);
			getSession()?.setValue(id, value, forceSolve);
		},
		async loadValues(loaded: Record<string, unknown>) {
			Object.assign(this.values, loaded);
			if (props.onLoadValues) await props.onLoadValues(loaded);
			else getSession()?.loadValues({});
		}
	};
}
