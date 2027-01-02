/**
 * `undefined` leaves a field alone, `null` clears it. A field that is not in `patchable` is
 * ignored, whatever the caller sent.
 */
export function applyPatch<R extends object, P extends object>(
	record: R,
	patch: P,
	patchable: Record<keyof P, true>
): R {
	const changes = Object.entries(patch)
		.filter(([field, value]) => Object.hasOwn(patchable, field) && value !== undefined)
		.map(([field, value]) => [field, value ?? undefined]);
	return { ...record, ...Object.fromEntries(changes) };
}
