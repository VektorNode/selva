import { toast } from '@selvajs/ui';
import { refreshAll } from '$app/navigation';

/** Writes to `/api/v1/orgs/:orgId/groups`, toasts the outcome and reloads the page data. */
export class GroupApi {
	busy = $state(false);

	constructor(private readonly orgId: () => string | null) {}

	async send<T = unknown>(
		path: string,
		method: string,
		body?: unknown,
		{ success, refresh = true }: { success?: string; refresh?: boolean } = {}
	): Promise<T | null> {
		this.busy = true;
		try {
			const res = await fetch(`/api/v1/orgs/${this.orgId()}/groups${path}`, {
				method,
				headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				toast.error(err.message || 'Could not save the group');
				return null;
			}
			if (success) toast.success(success);
			const data = res.status === 204 ? ({} as T) : ((await res.json().catch(() => ({}))) as T);
			// A deleted group's page would 404 on reload: the caller navigates away instead.
			if (refresh) await refreshAll();
			return data;
		} catch {
			toast.error('Could not save the group');
			return null;
		} finally {
			this.busy = false;
		}
	}
}

export const initialOf = (label: string) => label.trim().charAt(0).toUpperCase() || '?';
