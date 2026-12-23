/**
 * Login rate limiting: two buckets per attempt, because neither dimension
 * covers the other.
 *
 *   - **Per-address** bounds one client hammering the form. It is only
 *     meaningful when the host resolves a real client address. Behind a reverse
 *     proxy that is not configured to forward one, every request reports the
 *     socket peer — `127.0.0.1` for all of them — which collapses the whole key
 *     space into a single bucket: five failed logins from anywhere lock out the
 *     entire instance, and only a success clears it, which nobody can now
 *     reach. That failure is completely silent, hence
 *     {@link addressKeysCollapsed}.
 *   - **Per-account** bounds a targeted guessing attack, which address limiting
 *     does not: an attacker spread across many source IPs contends with no
 *     shared counter at all, leaving password-hash cost as the only real bound
 *     on online guessing.
 *
 * An attempt must clear both and a failure charges both. A success clears the
 * account bucket and the calling address's — a *different* address that failed
 * against the same account keeps its own penalty.
 *
 * Password verification reserves capacity until it finishes. Failed attempts
 * consume budget, and a success forgives prior failures without releasing
 * capacity reserved by other requests.
 */

import { createComputeRateLimiter } from '../compute/rate-limit.js';
import type { RateLimitResult } from '../compute/rate-limit.js';

/** Loopback in the three spellings a Node server actually reports. */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export interface LoginRateLimiterConfig {
	/** Window for both buckets. Default 15 minutes. */
	windowMs?: number;
	/** Failed logins per address per window. Default 5. */
	maxPerAddress?: number;
	/**
	 * Failed logins per account per window. Default 20 — deliberately looser
	 * than the address cap, because this bucket is reachable by an attacker who
	 * wants to lock a known user out of their own account. It trades a little
	 * brute-force headroom for not being a cheap denial of service on a named
	 * victim.
	 */
	maxPerAccount?: number;
}

export interface LoginRateLimiter {
	/**
	 * Gate one attempt without spending budget.
	 *
	 * `email` may be absent — a password-only login against a provider with no
	 * user store has no account to key on — in which case only the address
	 * bucket applies.
	 */
	check(address: string, email?: string): RateLimitResult;
	reserve(
		address: string,
		email?: string
	):
		| { allowed: false; retryAfter?: number }
		| { allowed: true; finish(outcome: 'failed' | 'success' | 'aborted'): void };
	/** Charge a failed attempt to both buckets. */
	recordFailure(address: string, email?: string): void;
	/** Forgive on success. */
	clear(address: string, email?: string): void;
	/** Drop all state. For tests. */
	reset(): void;
}

/** Normalized so case tricks (`Alice@` vs `alice@`) share one bucket. */
function accountKey(email: string): string {
	return `account:${email.trim().toLowerCase()}`;
}

export function createLoginRateLimiter(config: LoginRateLimiterConfig = {}): LoginRateLimiter {
	const windowMs = config.windowMs ?? 15 * 60 * 1000;
	const byAddress = createComputeRateLimiter({
		windowMs,
		maxPerWindow: config.maxPerAddress ?? 5
	});
	const byAccount = createComputeRateLimiter({
		windowMs,
		maxPerWindow: config.maxPerAccount ?? 20
	});
	let pending = new Map<string, number>();

	function changePending(key: string, delta: number): void {
		const count = (pending.get(key) ?? 0) + delta;
		if (count > 0) pending.set(key, count);
		else pending.delete(key);
	}

	const limiter: LoginRateLimiter = {
		check(address, email) {
			const address_ = byAddress.peek(address);
			if (!address_.allowed || !email) return address_;
			return byAccount.peek(accountKey(email));
		},
		reserve(address, email) {
			const account = email ? accountKey(email) : undefined;
			const reservations = pending;
			const buckets = [{ key: address, pendingKey: `address:${address}`, limiter: byAddress }];
			if (account) buckets.push({ key: account, pendingKey: account, limiter: byAccount });
			for (const bucket of buckets) {
				const verdict = bucket.limiter.peek(bucket.key);
				if (!verdict.allowed) return { ...verdict, allowed: false };
				const used = bucket.limiter.count(bucket.key) + (reservations.get(bucket.pendingKey) ?? 0);
				if (used >= bucket.limiter.config.maxPerWindow) return { allowed: false, retryAfter: 1 };
			}
			for (const { pendingKey } of buckets) changePending(pendingKey, 1);
			let finished = false;
			return {
				allowed: true,
				finish(outcome) {
					if (finished || reservations !== pending) return;
					finished = true;
					for (const { pendingKey } of buckets) changePending(pendingKey, -1);
					if (outcome === 'failed') limiter.recordFailure(address, email);
					if (outcome === 'success') limiter.clear(address, email);
				}
			};
		},
		recordFailure(address, email) {
			byAddress.check(address);
			if (email) byAccount.check(accountKey(email));
		},
		clear(address, email) {
			byAddress.clear(address);
			if (email) byAccount.clear(accountKey(email));
		},
		reset() {
			byAddress.reset();
			byAccount.reset();
			pending = new Map();
		}
	};
	return limiter;
}

/**
 * Whether per-address limiting has degenerated into one shared bucket.
 *
 * True when the host reports a loopback address for a request it did not
 * originate — which means it sits behind a proxy and is reading the socket peer
 * instead of a forwarded client address. The host decides what to do about it;
 * warning once at startup is enough, and warning per request is not.
 *
 * `addressHeaderConfigured` is the host's answer to "am I reading a forwarded
 * header at all", since which header and how many hops to trust are deployment
 * config that no package can resolve for it.
 */
export function addressKeysCollapsed(address: string, addressHeaderConfigured: boolean): boolean {
	if (addressHeaderConfigured) return false;
	return LOOPBACK.has(address);
}
