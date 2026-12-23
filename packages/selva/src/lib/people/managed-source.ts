import type { ManagedView } from '@selvajs/server/provisioning';

/** "via group F&E, role Selva.Admin": why a managed row looks the way it does. */
export function managedSourceLabel(view: Pick<ManagedView, 'sources'>): string {
	const parts = view.sources.map((s) =>
		s.kind === 'group' ? `group ${s.label}` : `role ${s.label}`
	);
	return `via ${parts.join(', ')}`;
}
