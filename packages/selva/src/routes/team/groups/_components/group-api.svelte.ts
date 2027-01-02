import { toast } from '@selvajs/ui';
import { refreshAll } from '$app/navigation';
import { apiRequest, type ApiRequestOptions } from '#lib/api-client.js';

/** Writes to `/api/v1/orgs/:orgId/groups`, toasts the outcome and reloads the page data. */
export class GroupApi {
	busy = $state(false);

	constructor(private readonly orgId: () => string | null) {}

	async send<T = unknown>(
		path: string,
		method: ApiRequestOptions['method'],
		body?: unknown,
		{ success, refresh = true }: { success?: string; refresh?: boolean } = {}
	): Promise<T | null> {
		this.busy = true;
		try {
			const res = await apiRequest<T | undefined>(`/api/v1/orgs/${this.orgId()}/groups${path}`, {
				method,
				body,
				fallback: 'Could not save the group'
			});
			if (!res.ok) {
				toast.error(res.message);
				return null;
			}
			if (success) toast.success(success);
			// A deleted group's page would 404 on reload: the caller navigates away instead.
			if (refresh) await refreshAll();
			return res.body ?? ({} as T);
		} finally {
			this.busy = false;
		}
	}
}

export const initialOf = (label: string) => label.trim().charAt(0).toUpperCase() || '?';
