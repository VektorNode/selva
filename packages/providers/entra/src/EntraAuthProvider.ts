import * as path from 'node:path';
import type {
	AuthUser,
	IAuthProvider,
	IOAuthAuth,
	ILogger,
	IPasswordAuth,
	ListOptions,
	OAuthAuthorizationRequest,
	OAuthCodeExchange,
	OAuthExchangeResult,
	Page,
	UserManagementResult
} from '@selvajs/platform';
import { ProviderError } from '@selvajs/platform';
import { LocalAuthProvider, signHmacToken, type LocalAuthUserStore } from '@selvajs/local-provider';
import { EntraAccounts } from './accounts.js';
import { EntraDirectory } from './directory.js';
import { GraphClient } from './graph.js';
import { EntraBearerAuth } from './bearer.js';
import { EntraKeys } from './keys.js';
import { EntraOidc, SIGN_IN_SCOPES, type IdTokenClaims } from './oidc.js';
import { EntraProvisioning } from './provisioning.js';
import { EntraConfigStore, EntraLinkStore } from './stores.js';
import { TokenStash } from './tokens.js';

export const CALLBACK_PATH = '/auth/oauth/callback';

export interface EntraAuthProviderConfig {
	tenantId: string;
	clientId: string;
	clientSecret: string;
	/**
	 * `<origin>/auth/oauth/callback` for each origin the instance answers on, e.g. the Application
	 * Proxy URL and an internal URL. The provider refuses any other redirect URI.
	 */
	redirectUris: readonly string[];
	hmacSecret: string;
	/** DATA_PATH: entra-links.json, entra-config.json, and the wrapped local auth-users.json. */
	dataPath: string;
	logger?: ILogger;
	/** Test seam; defaults to global fetch. */
	fetch?: typeof fetch;
	/** Test seam for the token endpoint's `Retry-After` wait. */
	sleep?: (ms: number) => Promise<void>;
	/**
	 * Resource prefix of the API scopes (`<id>/Selva.Mcp`). Default: the client id, which Entra
	 * accepts in place of the Application ID URI.
	 */
	apiIdentifier?: string;
	/** The wrapped local provider; `fromEnv` builds it so its key checks run. */
	local?: LocalAuthProvider;
}

/**
 * Sign-in with Microsoft Entra ID next to local password sign-in. Identities live in local's
 * `auth-users.json`; this provider keeps the Entra side (links, linked groups, role mapping)
 * beside it, and mints the same 8-hour HMAC sessions local does.
 */
export class EntraAuthProvider implements IAuthProvider {
	readonly name = 'Microsoft Entra ID';
	readonly passwordAuth: IPasswordAuth;
	readonly oauth: IOAuthAuth;
	readonly directory: EntraDirectory;
	readonly provisioning: EntraProvisioning;
	readonly bearer: EntraBearerAuth;

	/** For the import and refresh cores, which work on the same files. */
	readonly linkStore: EntraLinkStore;
	readonly configStore: EntraConfigStore;
	readonly userStore: LocalAuthUserStore;

	private readonly local: LocalAuthProvider;
	private readonly oidc: EntraOidc;
	private readonly tokens = new TokenStash();
	private readonly accounts: EntraAccounts;
	private readonly redirectUris: ReadonlySet<string>;
	private readonly log?: ILogger;

	static fromEnv(env: Record<string, string | undefined>, logger?: ILogger): EntraAuthProvider {
		const data = env.SELVA_DATA_PROVIDER || 'local';
		if (data !== 'local') {
			throw new Error(
				`SELVA_AUTH_PROVIDER=entra needs SELVA_DATA_PROVIDER=local (got "${data}"): its link and ` +
					'config files, the import and the password admin all sit next to local’s files.'
			);
		}
		const required = (key: string) => {
			const value = env[key]?.trim();
			if (!value) throw new Error(`Missing required env var: ${key}`);
			return value;
		};
		const dataPath = required('DATA_PATH');
		// Builds the wrapped provider first, so SELVA_HMAC_KEY passes local's placeholder and
		// length checks before Entra uses it.
		const local = LocalAuthProvider.fromEnv(env);
		return new EntraAuthProvider({
			tenantId: required('ENTRA_TENANT_ID'),
			clientId: required('ENTRA_CLIENT_ID'),
			clientSecret: required('ENTRA_CLIENT_SECRET'),
			redirectUris: callbackUrls(env),
			hmacSecret: required('SELVA_HMAC_KEY'),
			dataPath,
			apiIdentifier: env.ENTRA_API_IDENTIFIER?.trim() || undefined,
			logger,
			local
		});
	}

	constructor(config: EntraAuthProviderConfig) {
		if (config.redirectUris.length === 0) throw new Error('Entra needs at least one redirect URI');
		this.log = config.logger;
		this.redirectUris = new Set(config.redirectUris);
		this.local =
			config.local ??
			new LocalAuthProvider({
				hmacSecret: config.hmacSecret,
				usersFilePath: path.join(config.dataPath, 'auth-users.json')
			});
		const users = this.local.userStore;
		if (!users) throw new Error('Entra needs DATA_PATH for auth-users.json');
		this.userStore = users;
		this.passwordAuth = this.local.passwordAuth;

		this.linkStore = new EntraLinkStore(
			path.join(config.dataPath, 'entra-links.json'),
			config.tenantId
		);
		this.linkStore.assertTenant();
		this.configStore = new EntraConfigStore(path.join(config.dataPath, 'entra-config.json'));

		const fetchImpl = config.fetch ?? fetch;
		const keys = new EntraKeys(config.tenantId, fetchImpl);
		this.oidc = new EntraOidc(config, fetchImpl, this.log, keys);
		this.accounts = new EntraAccounts(users, this.linkStore);
		this.directory = new EntraDirectory({
			graph: new GraphClient(fetchImpl, this.log),
			tokens: this.tokens,
			links: this.linkStore,
			config: this.configStore,
			users,
			accounts: this.accounts,
			toAuthUser: (id) => this.local.getUser(id)
		});
		this.provisioning = new EntraProvisioning(this.linkStore, this.configStore);
		this.bearer = new EntraBearerAuth({
			tenantId: config.tenantId,
			clientId: config.clientId,
			clientSecret: config.clientSecret,
			apiIdentifier: config.apiIdentifier || config.clientId,
			redirectUris: this.redirectUris,
			links: this.linkStore,
			keys,
			tokens: this.tokens,
			fetch: fetchImpl,
			log: this.log,
			sleep: config.sleep
		});

		const hmacSecret = config.hmacSecret;
		this.oauth = {
			flow: 'oidc',
			listProviders: () => ['azure'],
			getOAuthAuthorizationUrl: async (provider, _redirectTo, request) =>
				this.authorizeUrl(provider, request),
			exchangeOAuthCode: (code, exchange) => this.exchange(code, exchange, hmacSecret)
		};
	}

	private authorizeUrl(provider: string, request: OAuthAuthorizationRequest | undefined): string {
		if (provider !== 'azure') throw new Error(`Entra signs in with azure only, not ${provider}`);
		if (!request) throw new Error('Entra needs state, nonce and PKCE on every sign-in');
		if (!this.redirectUris.has(request.redirectUri)) {
			throw new ProviderError('This address is not one of the instance’s sign-in addresses.', 400);
		}
		return this.oidc.authorizeUrl({
			...request,
			scopes: [...SIGN_IN_SCOPES, ...(request.extraScopes ?? [])]
		});
	}

	private async exchange(
		code: string,
		exchange: OAuthCodeExchange | undefined,
		hmacSecret: string
	): Promise<OAuthExchangeResult | null> {
		// A code without its verifier and nonce is never redeemed.
		if (!exchange || !this.redirectUris.has(exchange.redirectUri)) return null;
		const extraScopes = exchange.extraScopes ?? [];
		const tokens = await this.oidc.redeem({
			code,
			codeVerifier: exchange.codeVerifier,
			redirectUri: exchange.redirectUri,
			scopes: [...SIGN_IN_SCOPES, ...extraScopes]
		});
		if (!tokens) return null;
		const claims = await this.oidc.verifyIdToken(tokens.idToken, exchange.nonce);
		if (!claims) return null;

		const kind = claims.acct === 0 ? 'member' : 'guest';
		const upn = claims.preferred_username?.trim();
		const email = kind === 'member' ? upn : claims.email?.trim() || upn;
		const { tid, oid } = claims;
		if (!email) {
			this.log?.warn('Entra sign-in without a usable address', { tid, oid });
			return null;
		}

		const outcome = await this.accounts.resolve({
			oid,
			kind,
			upn,
			email,
			mayMatchExisting: kind === 'member',
			via: 'signin'
		});
		if (!outcome.ok) {
			this.log?.warn('Entra sign-in refused', { tid, oid, reason: outcome.reason });
			return null;
		}
		const { userId, created } = outcome;

		await this.recordClaims(userId, kind, claims);
		if (kind === 'member' && upn) {
			if ((await this.directory.followAddress(userId, upn)) === 'conflict') {
				this.log?.warn('Entra address held by another account', {
					userId,
					reason: 'address_conflict'
				});
			}
		}

		if (tokens.accessToken) {
			if (extraScopes.length > 0) {
				this.tokens.putDirectory(userId, tokens.accessToken, tokens.expiresIn);
			} else {
				this.tokens.putSignIn(userId, tokens.accessToken);
			}
		}

		await this.local.touchLastLogin(userId).catch(() => {});
		const user = await this.local.getUser(userId);
		if (!user) return null;
		return {
			user: claims.name ? { ...user, metadata: { displayName: claims.name } } : user,
			sessionToken: signHmacToken(hmacSecret, userId),
			created,
			emailVerified: kind === 'member'
		};
	}

	/** Missing `roles` means no roles: a role without a value never shows up in the claim. */
	private async recordClaims(userId: string, kind: 'member' | 'guest', claims: IdTokenClaims) {
		await this.linkStore.update(userId, { kind });
		const roles = Array.isArray(claims.roles)
			? claims.roles.filter((r): r is string => typeof r === 'string')
			: [];
		await this.provisioning.recordRoles(userId, roles);
	}

	verifyToken(token: string): Promise<AuthUser | null> {
		return this.local.verifyToken(token);
	}

	getUser(id: string): Promise<AuthUser | null> {
		return this.local.getUser(id);
	}

	listUsers(opts?: ListOptions): Promise<Page<AuthUser> | null> {
		return this.local.listUsers(opts);
	}

	/** A passwordless local user with no link: the first Entra sign-in with this UPN takes it. */
	async createUser(email: string): Promise<AuthUser> {
		const created = await this.userStore.createUser(email, null);
		const user = await this.local.getUser(created.id);
		if (!user) throw new Error('Created user vanished');
		return user;
	}

	disableUser(id: string): Promise<UserManagementResult> {
		return this.local.disableUser(id);
	}

	enableUser(id: string): Promise<UserManagementResult> {
		return this.local.enableUser(id);
	}

	async deleteUser(id: string): Promise<UserManagementResult> {
		const result = await this.local.deleteUser(id);
		if (result === 'ok' || result === 'not_found') {
			await this.linkStore.eraseUser(id);
			await this.configStore.eraseUser(id);
			this.tokens.dropUser(id);
		}
		return result;
	}

	touchLastLogin(id: string): Promise<void> {
		return this.local.touchLastLogin(id);
	}
}

/** `<origin>/auth/oauth/callback` for each of `ENTRA_ORIGINS`, else for `ORIGIN`. */
export function callbackUrls(env: Record<string, string | undefined>): string[] {
	const listed = (env.ENTRA_ORIGINS ?? '')
		.split(',')
		.map((o) => o.trim())
		.filter(Boolean);
	const origins = listed.length > 0 ? listed : env.ORIGIN?.trim() ? [env.ORIGIN.trim()] : [];
	if (origins.length === 0) {
		throw new Error(
			'SELVA_AUTH_PROVIDER=entra needs ENTRA_ORIGINS or ORIGIN: the redirect URI Entra checks is built from it.'
		);
	}
	return origins.map((o) => {
		const url = new URL(o);
		if (url.origin !== o.replace(/\/$/, '')) {
			throw new Error(`ENTRA_ORIGINS entries are origins without a path: ${o}`);
		}
		return `${url.origin}${CALLBACK_PATH}`;
	});
}
