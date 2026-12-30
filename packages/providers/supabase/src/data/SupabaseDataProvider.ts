import type {
	IDataProvider,
	IEventSink,
	PurgeResult,
	RequestContext,
	RetentionCutoffs,
	SchemaVersionReport,
	UserErasureOptions
} from '@selvajs/platform';
import { ERASED_ACTOR_ID, NoopLogger, ProviderError, type ILogger } from '@selvajs/platform';
import { readAtRestKeys } from '@selvajs/platform/computeServer';
import { EXPECTED_MIGRATION_HEAD, REQUIRED_MIGRATION_HEAD } from './migrationHead.js';
import type { ClientBundle, BuildClientOptions } from './client.js';
import { buildClientBundle, clientBundleFromEnv } from './client.js';
import { SupabaseEventSink } from './SupabaseEventSink.js';
import { SupabaseSolveMetricSink } from './SupabaseSolveMetricSink.js';
import { SupabaseAuditQuery } from './SupabaseAuditQuery.js';
import { SupabaseOrgStore } from './SupabaseOrgStore.js';
import { SupabaseProjectStore } from './SupabaseProjectStore.js';
import { SupabaseDefinitionStore } from './SupabaseDefinitionStore.js';
import { SupabaseInviteStore } from './SupabaseInviteStore.js';
import { SupabaseComputeServerStore } from './SupabaseComputeServerStore.js';
import { SupabaseShareLinkStore } from './SupabaseShareLinkStore.js';
import { SupabaseApiTokenStore } from './SupabaseApiTokenStore.js';
import { SupabaseUserProfileProvider } from '../userProfile/SupabaseUserProfileProvider.js';
import { SupabasePlatformPermissionStore } from '../permissions/SupabasePlatformPermissionStore.js';
import { SupabasePlatformProjectGrantStore } from './SupabasePlatformProjectGrantStore.js';

/**
 * Composition of every data store for the Supabase backend. Builds one
 * `ClientBundle` and wires every store to it, so all stores in a process
 * share the same pooled clients.
 */
export class SupabaseDataProvider implements IDataProvider {
	readonly orgs: SupabaseOrgStore;
	readonly projects: SupabaseProjectStore;
	readonly definitions: SupabaseDefinitionStore;
	readonly invites: SupabaseInviteStore;
	readonly computeServer: SupabaseComputeServerStore;
	readonly shareLinks: SupabaseShareLinkStore;
	readonly apiTokens: SupabaseApiTokenStore;
	readonly userProfile: SupabaseUserProfileProvider;
	readonly permissions: SupabasePlatformPermissionStore;
	readonly platformProjectGrants: SupabasePlatformProjectGrantStore;
	readonly auditQuery: SupabaseAuditQuery;
	readonly events: IEventSink;
	/** Built from the same client bundle so wiring `SelvaConfig.solveMetrics` doesn't need a second Supabase client. */
	readonly solveMetrics: SupabaseSolveMetricSink;

	private constructor(
		private readonly clients: ClientBundle,
		events: IEventSink,
		secretKey?: Buffer,
		logger: ILogger = new NoopLogger(),
		previousSecretKey?: Buffer
	) {
		this.events = events;
		this.solveMetrics = new SupabaseSolveMetricSink(clients, { logger });
		this.orgs = new SupabaseOrgStore(clients, events);
		this.projects = new SupabaseProjectStore(clients, events);
		this.definitions = new SupabaseDefinitionStore(clients, events);
		this.invites = new SupabaseInviteStore(clients, events);
		this.computeServer = new SupabaseComputeServerStore(
			clients,
			secretKey,
			logger,
			previousSecretKey
		);
		this.shareLinks = new SupabaseShareLinkStore(clients, events);
		this.apiTokens = new SupabaseApiTokenStore(clients, events);
		this.userProfile = new SupabaseUserProfileProvider(clients);
		this.permissions = new SupabasePlatformPermissionStore(clients);
		this.platformProjectGrants = new SupabasePlatformProjectGrantStore(clients);
		this.auditQuery = new SupabaseAuditQuery(clients);
	}

	static fromEnv(
		env: Record<string, string | undefined>,
		events?: IEventSink,
		logger: ILogger = new NoopLogger()
	): SupabaseDataProvider {
		const bundle = clientBundleFromEnv(env);
		// Same encryption-at-rest guarantee as the local provider's on-disk envelope.
		const keys = readAtRestKeys(env);
		return new SupabaseDataProvider(
			bundle,
			events ?? new SupabaseEventSink(bundle, { logger }),
			keys.current,
			logger,
			keys.previous
		);
	}

	static create(
		opts: BuildClientOptions,
		events?: IEventSink,
		secretKey?: Buffer,
		logger: ILogger = new NoopLogger()
	): SupabaseDataProvider {
		const bundle = buildClientBundle(opts);
		return new SupabaseDataProvider(
			bundle,
			events ?? new SupabaseEventSink(bundle, { logger }),
			secretKey,
			logger
		);
	}

	/**
	 * Build from a pre-existing `ClientBundle` — for tests or callers that need
	 * to inject a custom event sink or share a bundle externally. Omit
	 * `secretKey` only if the caller never touches compute-server apiKeys:
	 * writes without a key throw rather than persist plaintext.
	 */
	static fromBundle(
		bundle: ClientBundle,
		events?: IEventSink,
		secretKey?: Buffer,
		logger: ILogger = new NoopLogger()
	): SupabaseDataProvider {
		return new SupabaseDataProvider(
			bundle,
			events ?? new SupabaseEventSink(bundle, { logger }),
			secretKey,
			logger
		);
	}

	/** Lets other providers in this package (storage, user profile, auth) share one set of clients per process. */
	getClientBundle(): ClientBundle {
		return this.clients;
	}

	/**
	 * Calls `selva.migration_head()` (a SECURITY DEFINER RPC shipped in this
	 * package's migrations) and compares it to the head this build expects.
	 * Three failure shapes: the RPC is missing (handshake migration never
	 * applied), the head is empty (no migrations pushed), or the head is
	 * lexicographically behind {@link REQUIRED_MIGRATION_HEAD} (operator upgraded
	 * the app but skipped `supabase db push`). A head between that and the newest
	 * is ok, with a message naming what is pending. Never throws — boot health
	 * consumes the report.
	 */
	async verifySchemaVersion(): Promise<SchemaVersionReport> {
		const expected = EXPECTED_MIGRATION_HEAD;
		const pushHint =
			'Apply the pending Supabase migrations: run `npx selva-supabase` to copy them ' +
			'into your project, then `npx supabase db push --linked`.';
		try {
			const { data, error } = await this.clients.serviceClient.rpc('migration_head');
			if (error) {
				return {
					ok: false,
					expected,
					actual: null,
					message:
						`selva.migration_head() is not available (${error.message ?? error.code ?? 'unknown error'}) ` +
						`— the database schema is behind this app version. ${pushHint}`
				};
			}
			const actual = typeof data === 'string' ? data : '';
			if (!actual) {
				return {
					ok: false,
					expected,
					actual: '',
					message: `The database reports no applied migrations. ${pushHint}`
				};
			}
			// Timestamp prefixes are fixed-width, so string comparison is chronological.
			// A head ahead of the app (rolled-back app, newer DB) is tolerated — schema
			// changes are append-only by convention.
			if (actual < REQUIRED_MIGRATION_HEAD) {
				return {
					ok: false,
					expected,
					actual,
					message:
						`Database migration head ${actual} is behind ${REQUIRED_MIGRATION_HEAD}, ` +
						`the oldest this app runs on. ${pushHint}`
				};
			}
			return {
				ok: true,
				expected,
				actual,
				message:
					actual < expected
						? `Migrations after ${actual} are pending; the app runs without them. ${pushHint}`
						: undefined
			};
		} catch (err) {
			return {
				ok: false,
				expected,
				actual: null,
				message: `Schema handshake failed: ${err instanceof Error ? err.message : String(err)}`
			};
		}
	}

	/** No-op: the `handle_new_auth_user` trigger seeds `user_profiles` on every `auth.users` insert. */
	async ensureUser(): Promise<void> {
		// no-op
	}

	/**
	 * FK cascade against `auth.users` already removes the profile, memberships,
	 * and owned rows. Four classes of personal data aren't reachable by those
	 * FKs and get scrubbed here explicitly, with the RLS-bypassing service client:
	 *
	 *  1. `audit_events` keyed by a plain-text `actor_id` (no FK) — deleted.
	 *  2. The user's email in `invites.email` and in `invite.created` audit
	 *     payloads (`data->>'email'`). Invite rows are deleted; the audit email
	 *     is redacted in place — the fact that an invite was created stays, only
	 *     the PII goes.
	 *  3. `solve_metrics.actor_id`, deliberately not FK-cascaded (retention
	 *     telemetry) — tombstoned to {@link ERASED_ACTOR_ID} so the row's
	 *     aggregate value survives without identifying the person.
	 *  4. `platform_project_grants`, whose grantee has no FK: grants to the user
	 *     are deleted, and those they created lose `created_by`.
	 *
	 * Each step tolerates missing rows, so retrying is safe. Email scrubs are
	 * skipped when `opts.email` is absent — the caller must capture it before
	 * `deleteUser`.
	 */
	async onUserDeleted(
		_ctx: RequestContext,
		userId: string,
		opts?: UserErasureOptions
	): Promise<void> {
		const client = this.clients.serviceClient;
		// Invites, and the `invite.created` payloads that copy them, hold the address lowercased.
		const email = opts?.email?.trim().toLowerCase();

		const deletedActions = await client.from('audit_events').delete().eq('actor_id', userId);
		if (deletedActions.error) {
			throw new ProviderError(
				`Failed to erase audit_events for user: ${deletedActions.error.message}`,
				500
			);
		}

		const tombstoned = await client
			.from('solve_metrics')
			.update({ actor_id: ERASED_ACTOR_ID })
			.eq('actor_id', userId);
		if (tombstoned.error) {
			throw new ProviderError(
				`Failed to anonymize solve_metrics for user: ${tombstoned.error.message}`,
				500
			);
		}

		await this.platformProjectGrants.eraseUser(userId);

		if (!email) return;

		// `invited_by` FK cascade only removes invites this user SENT, not ones addressed to them.
		const deletedInvites = await client.from('invites').delete().eq('email', email);
		if (deletedInvites.error) {
			throw new ProviderError(
				`Failed to erase invites for user email: ${deletedInvites.error.message}`,
				500
			);
		}

		const redacted = await client.rpc('redact_audit_event_email', { p_email: email });
		if (redacted.error) {
			throw new ProviderError(
				`Failed to redact audit_events email payloads: ${redacted.error.message}`,
				500
			);
		}
	}

	async purgeExpired(_ctx: RequestContext, cutoffs: RetentionCutoffs): Promise<PurgeResult> {
		const client = this.clients.serviceClient;
		const purge = async (table: 'audit_events' | 'solve_metrics', before?: Date) => {
			if (!before) return 0;
			// Both tables carry an `occurred_at` index, so this is a range delete, not a scan.
			const { error, count } = await client
				.from(table)
				.delete({ count: 'exact' })
				.lt('occurred_at', before.toISOString());
			if (error) throw new ProviderError(`Failed to purge ${table}: ${error.message}`, 500);
			return count ?? 0;
		};
		return {
			auditEvents: await purge('audit_events', cutoffs.auditEventsBefore),
			solveMetrics: await purge('solve_metrics', cutoffs.solveMetricsBefore)
		};
	}
}
