import type { LocalAuthUserStore } from '@selvajs/local-provider';
import { ProviderError } from '@selvajs/platform';
import type { EntraLinkStore, LinkedVia, StoredLink } from './stores.js';

export type ResolveOutcome =
	| { ok: true; userId: string; created: boolean }
	/** The address belongs to a password account or an already linked user. */
	| { ok: false; reason: 'email_taken' };

export interface ResolveInput {
	oid: string;
	kind: StoredLink['kind'];
	/** Sign-in name, used to match an import or an admin-created account. */
	upn?: string;
	/** The address a new user gets. */
	email: string;
	/** Only a tenant member may take over an existing account; a guest's names prove nothing. */
	mayMatchExisting: boolean;
	via: LinkedVia;
}

/**
 * Turns a directory account into a Selva user, one account at a time, so two first sign-ins of
 * one person don't both create. Identity is the `oid`; names only ever match an account that has
 * no password and no link, which nobody could otherwise sign in to.
 */
export class EntraAccounts {
	private readonly queues = new Map<string, Promise<unknown>>();

	constructor(
		private readonly users: LocalAuthUserStore,
		private readonly links: EntraLinkStore
	) {}

	resolve(input: ResolveInput): Promise<ResolveOutcome> {
		const previous = this.queues.get(input.oid) ?? Promise.resolve();
		const next = previous.catch(() => {}).then(() => this.resolveNow(input));
		const tail = next.catch(() => {});
		this.queues.set(input.oid, tail);
		void tail.then(() => {
			if (this.queues.get(input.oid) === tail) this.queues.delete(input.oid);
		});
		return next;
	}

	private async resolveNow(input: ResolveInput): Promise<ResolveOutcome> {
		const existing = await this.links.byOid(input.oid);
		if (existing) return { ok: true, userId: existing.userId, created: false };

		if (input.mayMatchExisting && input.upn) {
			const pending = await this.links.pendingByUpn(input.upn);
			if (pending && (await this.users.findById(pending.userId))) {
				await this.link(input, pending.userId, 'import');
				return { ok: true, userId: pending.userId, created: false };
			}
			const byEmail = await this.users.findByEmail(input.upn);
			if (byEmail && byEmail.passwordHash === null && !(await this.links.byUserId(byEmail.id))) {
				await this.link(input, byEmail.id, 'auto');
				return { ok: true, userId: byEmail.id, created: false };
			}
		}

		try {
			const user = await this.users.createUser(input.email, null);
			await this.link(input, user.id, input.via);
			return { ok: true, userId: user.id, created: true };
		} catch (err) {
			if (err instanceof ProviderError && err.statusCode === 409) {
				return { ok: false, reason: 'email_taken' };
			}
			throw err;
		}
	}

	private link(input: ResolveInput, userId: string, via: LinkedVia): Promise<void> {
		return this.links.add({
			oid: input.oid,
			userId,
			kind: input.kind,
			linkedAt: new Date().toISOString(),
			linkedVia: via,
			managed: false,
			disabledByDirectory: false,
			roles: []
		});
	}
}

/** A guest's UPN carries `#EXT#`; their address is `mail`. Everyone else's is the UPN. */
export function isGuestUpn(upn: string): boolean {
	return upn.toUpperCase().includes('#EXT#');
}
