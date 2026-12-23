import * as crypto from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { ProviderError } from '@selvajs/platform';
import { CachedJsonFile } from '../data/fsJson.js';

/**
 * Identity-only on-disk shape. Per-user app state (permissions, profile,
 * starred definitions, recent runs) lives in `user-data.json`, owned by
 * `LocalDataProvider`. The split lets `LocalAuthProvider` pair with any data
 * provider, and any auth provider pair with `LocalDataProvider`, without one
 * stepping on the other.
 */
export interface StoredAuthUser {
	id: string;
	email: string;
	/**
	 * "pbkdf2:sha256:<iterations>:<salt>:<hash>", binary values base64url encoded.
	 * Null for OAuth-only users (allowlisted email, no password stored).
	 */
	passwordHash: string | null;
	createdAt: string; // ISO 8601
	/** ISO 8601, most recent successful login. */
	lastLoginAt?: string;
	/** True means the provider refuses to authenticate this user. */
	disabled?: boolean;
}

/** Debounce window for lastLoginAt writes — skip if prior stamp is newer than this. */
const LAST_LOGIN_DEBOUNCE_MS = 60_000;

export interface AuthUsersFile {
	users: StoredAuthUser[];
}

// ============================================================================
// PBKDF2 password hashing
// ============================================================================
const PBKDF2_ITERATIONS = 600_000;
const PBKDF2_KEYLEN = 32;
const PBKDF2_DIGEST = 'sha256';
const dummySalt = crypto.randomBytes(16).toString('base64url');

function derivePasswordKey(password: string, salt: string, iterations: number, digest: string) {
	return new Promise<Buffer>((resolve, reject) =>
		crypto.pbkdf2(password, salt, iterations, PBKDF2_KEYLEN, digest, (err, key) =>
			err ? reject(err) : resolve(key)
		)
	);
}

export async function hashPassword(password: string): Promise<string> {
	const salt = crypto.randomBytes(16).toString('base64url');
	const hash = await derivePasswordKey(password, salt, PBKDF2_ITERATIONS, PBKDF2_DIGEST);
	return `pbkdf2:${PBKDF2_DIGEST}:${PBKDF2_ITERATIONS}:${salt}:${hash.toString('base64url')}`;
}

export async function verifyPasswordHash(password: string, storedHash?: string): Promise<boolean> {
	const [format, digest, iterStr, salt, encoded, ...extra] = storedHash?.split(':') ?? [];
	const iterations = Number(iterStr);
	if (
		format !== 'pbkdf2' ||
		!digest ||
		!salt ||
		!encoded ||
		extra.length ||
		!Number.isSafeInteger(iterations) ||
		iterations <= 0
	) {
		await derivePasswordKey(password, dummySalt, PBKDF2_ITERATIONS, PBKDF2_DIGEST);
		return false;
	}

	const expected = Buffer.from(encoded, 'base64url');
	const actual = await derivePasswordKey(password, salt, iterations, digest);
	const matches = actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
	if (!matches && iterations < PBKDF2_ITERATIONS) {
		await derivePasswordKey(password, dummySalt, PBKDF2_ITERATIONS - iterations, PBKDF2_DIGEST);
	}
	return matches;
}

// ============================================================================
// CRUD
// ============================================================================
// Fresh object per call — `readJsonFile` returns its fallback by reference
// when the file is missing, so a shared singleton would let one test (or
// one process write) mutate state visible to the next read.
const empty = (): AuthUsersFile => ({ users: [] });

export interface LocalAuthUserStore {
	findByEmail(email: string): Promise<StoredAuthUser | null>;
	findById(id: string): Promise<StoredAuthUser | null>;
	listUsers(): Promise<Omit<StoredAuthUser, 'passwordHash'>[]>;
	/** password null = OAuth allowlist entry (no password stored) */
	createUser(email: string, password: string | null): Promise<StoredAuthUser>;
	/**
	 * Inserts a user with a given id and no password, for an import that must keep the id every
	 * other row points at. 409 when the id or the email exists: it never overwrites.
	 */
	importUser(user: {
		id: string;
		email: string;
		createdAt: string;
		lastLoginAt?: string;
		disabled?: boolean;
	}): Promise<StoredAuthUser>;
	/** Changes a user's address. 404 for an unknown id; 409 when another user holds it. */
	setEmail(id: string, email: string): Promise<void>;
	setDisabled(id: string, disabled: boolean): Promise<void>;
	touchLastLogin(id: string): Promise<void>;
	upgradePasswordHash(id: string, previous: string, password: string): Promise<void>;
	deleteUser(id: string): Promise<void>;
}

export function createLocalAuthUserStore(usersFilePath: string): LocalAuthUserStore {
	// Load-once, write-through cache, same pattern as `LocalOrgStoreLoader`:
	// reading and parsing the whole file on every call is the hot-path cost,
	// since `auth-users.json` is read on every authenticated request. The
	// provider is the sole writer in single-process local mode, so the
	// in-memory copy stays authoritative — every mutation updates the cache and
	// persists via temp+rename. Concurrent first callers share one in-flight
	// load so writes stack on the same array.
	const store = new CachedJsonFile<AuthUsersFile>(usersFilePath, empty);
	const load = () => store.get();
	const persist = (file: AuthUsersFile) => store.write(file);

	return {
		async upgradePasswordHash(id, previous, password) {
			if (Number(previous.split(':')[2]) >= PBKDF2_ITERATIONS) return;
			const hash = await hashPassword(password);
			const file = await load();
			const user = file.users.find((candidate) => candidate.id === id);
			if (user?.passwordHash !== previous) return;
			user.passwordHash = hash;
			await persist(file);
		},
		async findByEmail(email) {
			const { users } = await load();
			return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
		},

		async findById(id) {
			const { users } = await load();
			return users.find((u) => u.id === id) ?? null;
		},

		async listUsers() {
			const { users } = await load();
			return users.map(({ passwordHash: _ph, ...rest }) => rest);
		},

		async createUser(email, password) {
			// Hash first: nothing may await between the uniqueness check and the push, or
			// a double submit gets past the check twice.
			const passwordHash = password !== null ? await hashPassword(password) : null;
			const file = await load();
			if (file.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
				throw new ProviderError(`User with email "${email}" already exists`, 409);
			}
			const user: StoredAuthUser = {
				id: randomUUID(),
				email,
				passwordHash,
				createdAt: new Date().toISOString()
			};
			file.users.push(user);
			await persist(file);
			return user;
		},

		async importUser({ id, email, createdAt, lastLoginAt, disabled }) {
			const file = await load();
			if (file.users.some((u) => u.id === id)) {
				throw new ProviderError(`User "${id}" already exists`, 409);
			}
			if (file.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
				throw new ProviderError(`User with email "${email}" already exists`, 409);
			}
			const user: StoredAuthUser = {
				id,
				email,
				passwordHash: null,
				createdAt,
				...(lastLoginAt ? { lastLoginAt } : {}),
				...(disabled ? { disabled: true } : {})
			};
			file.users.push(user);
			await persist(file);
			return user;
		},

		async setEmail(id, email) {
			const file = await load();
			const user = file.users.find((u) => u.id === id);
			if (!user) throw new ProviderError(`User "${id}" not found`, 404);
			if (user.email === email) return;
			const taken = file.users.some(
				(u) => u.id !== id && u.email.toLowerCase() === email.toLowerCase()
			);
			if (taken) throw new ProviderError(`User with email "${email}" already exists`, 409);
			user.email = email;
			await persist(file);
		},

		async setDisabled(id, disabled) {
			const file = await load();
			const user = file.users.find((u) => u.id === id);
			if (!user) throw new ProviderError(`User "${id}" not found`, 404);
			user.disabled = disabled;
			await persist(file);
		},

		async touchLastLogin(id) {
			const file = await load();
			const user = file.users.find((u) => u.id === id);
			if (!user) return;
			const now = Date.now();
			if (user.lastLoginAt) {
				const prev = Date.parse(user.lastLoginAt);
				if (Number.isFinite(prev) && now - prev < LAST_LOGIN_DEBOUNCE_MS) return;
			}
			user.lastLoginAt = new Date(now).toISOString();
			await persist(file);
		},

		async deleteUser(id) {
			const file = await load();
			const before = file.users.length;
			file.users = file.users.filter((u) => u.id !== id);
			if (file.users.length === before) throw new ProviderError(`User "${id}" not found`, 404);
			await persist(file);
		}
	};
}
