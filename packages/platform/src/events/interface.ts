import type { ApiTokenRevokeReason } from '../apiTokens/types.js';
import type { BearerClientKind } from '../auth/bearer.js';

type DomainEventBody =
	| { type: 'org.created'; orgId: string; actorId: string }
	| { type: 'org.deleted'; orgId: string; actorId: string }
	| { type: 'org_member.added'; orgId: string; userId: string; actorId: string }
	| { type: 'org_member.removed'; orgId: string; userId: string; actorId: string }
	// Offboarding that left projects with no owner. Removal doesn't wait for a new
	// owner, so this event is the only signal that someone needs to reclaim them.
	| {
			type: 'org_member.removed_orphaning_projects';
			orgId: string;
			userId: string;
			projectIds: readonly string[];
			actorId: string;
	  }
	| {
			type: 'org_member.role_changed';
			orgId: string;
			userId: string;
			role: string;
			actorId: string;
	  }
	| {
			type: 'org_member.permissions_changed';
			orgId: string;
			userId: string;
			permissions: readonly string[];
			actorId: string;
	  }
	| { type: 'project.created'; projectId: string; orgId: string; actorId: string }
	| { type: 'project.deleted'; projectId: string; actorId: string }
	| { type: 'project_member.added'; projectId: string; userId: string; actorId: string }
	// Org leadership forcing its way into a project it holds no membership in.
	// Distinct from `project_member.added` because the two are otherwise
	// indistinguishable in the log, and the escalation is permitted precisely
	// on the strength of being auditable afterwards.
	| {
			type: 'project.reclaimed';
			projectId: string;
			orgId: string;
			actorId: string;
			priorVisibility: string;
	  }
	| { type: 'project_member.removed'; projectId: string; userId: string; actorId: string }
	| {
			type: 'project_member.role_changed';
			projectId: string;
			userId: string;
			role: string;
			actorId: string;
	  }
	| { type: 'definition.created'; definitionId: string; projectId: string; actorId: string }
	| { type: 'definition.deleted'; definitionId: string; actorId: string }
	| { type: 'definition.published'; definitionId: string; versionId: string; actorId: string }
	| {
			type: 'definition_version.created';
			versionId: string;
			definitionId: string;
			actorId: string;
	  }
	| { type: 'definition_version.deleted'; versionId: string; actorId: string }
	| { type: 'share_link.minted'; linkId: string; definitionId: string; actorId: string }
	| { type: 'share_link.revoked'; linkId: string; actorId: string }
	| {
			type: 'invite.created';
			inviteId: string;
			orgId: string;
			/** Plain text, unlike every other identifier here — redacted on erasure via `redact_audit_event_email`. */
			email: string;
			actorId: string;
	  }
	| { type: 'invite.accepted'; inviteId: string; orgId: string; userId: string; actorId: string }
	| { type: 'invite.revoked'; inviteId: string; orgId: string; actorId: string }
	// Ids only: the token name is free text people fill with personal detail.
	| {
			type: 'api_token.created';
			apiTokenId: string;
			orgId: string;
			userId: string;
			actorId: string;
	  }
	// Ids and the kind only: a dynamically registered client's name is free text from anyone.
	| {
			type: 'oauth.client_authorized';
			userId: string;
			clientKind: BearerClientKind;
			/** False for a DCR or CIMD client, whose name nobody verified. */
			builtIn: boolean;
			actorId: string;
	  }
	| {
			type: 'api_token.revoked';
			apiTokenId: string;
			orgId: string;
			reason: ApiTokenRevokeReason;
			actorId: string;
	  }
	// Platform scope. `instance_admin` reaches every tenant's data, so a change
	// to it is the one grant whose history has to survive the admin who made it —
	// including the self-elevate/act/revoke sequence, which leaves no other trace.
	| { type: 'user.created'; userId: string; actorId: string }
	| { type: 'user.deleted'; userId: string; actorId: string }
	| { type: 'user.disabled'; userId: string; actorId: string }
	| { type: 'user.enabled'; userId: string; actorId: string }
	// Emitted beside `user.disabled`, so consumers of that event still see every disable.
	| { type: 'user.disabled_by_directory'; userId: string; actorId: string }
	| {
			type: 'platform_permissions.changed';
			userId: string;
			/** Post-change set. The prior set is not recorded — read the preceding event of this type. */
			permissions: readonly string[];
			actorId: string;
	  }
	// Groups and the reconcile. Identifiers only, never member lists or grant payloads.
	| { type: 'group.created'; groupId: string; orgId: string; actorId: string }
	| {
			type: 'group.updated';
			groupId: string;
			orgId: string;
			actorId: string;
			changed: readonly ('name' | 'grants' | 'directory')[];
	  }
	| { type: 'group.deleted'; groupId: string; orgId: string; actorId: string }
	| {
			type: 'group.members_changed';
			groupId: string;
			orgId: string;
			actorId: string;
			added: readonly string[];
			removed: readonly string[];
	  }
	// The membership stores also emit their own row event, so a reconcile write appears twice:
	// once as the row change, once here with the sources behind it.
	| {
			type: 'provisioned_access.changed';
			userId: string;
			target: 'org' | 'project' | 'platform';
			/** Org id, project id, or the platform permission. */
			targetId: string;
			from: string | null;
			to: string | null;
			/** Source ids only: `group:<id>` or `idp_role:<provider>:<role>`. */
			sources: readonly string[];
			actorId: string;
	  }
	| {
			type: 'directory.refreshed';
			actorId: string;
			scope: 'all' | 'group';
			created: number;
			disabled: number;
			enabled: number;
			heldBack: number;
	  }
	| {
			type: 'directory.group_linked' | 'directory.group_unlinked';
			externalId: string;
			actorId: string;
	  }
	| { type: 'directory.role_mappings_changed'; roles: readonly string[]; actorId: string }
	| { type: 'directory.defaults_changed'; actorId: string }
	// `started` is emitted by the process that launches the update; the app
	// restarts mid-update, so the terminal event comes from post-restart
	// reconciliation of the persisted update log, not the launching process.
	| { type: 'system.update.started'; channel: string; fromVersion?: string; actorId: string }
	| {
			type: 'system.update.finished';
			fromVersion?: string;
			toVersion?: string;
			detail?: string;
			actorId: string;
	  }
	| {
			type: 'system.update.rolled_back';
			fromVersion?: string;
			toVersion?: string;
			detail?: string;
			actorId: string;
	  }
	| {
			type: 'system.update.failed';
			fromVersion?: string;
			toVersion?: string;
			detail?: string;
			actorId: string;
	  };

/**
 * `tokenId` is set on any event written during an API-token request, so a
 * key's actions can be told apart from the same person's browser actions.
 * Spread {@link actorOf} rather than setting it by hand.
 */
export type DomainEvent = DomainEventBody & { tokenId?: string };

export type DomainEventType = DomainEvent['type'];

/**
 * What every event a sink accepts carries. A host writes its own events beside Selva's
 * through an `IEventSink<DomainEvent | HostEvent>`, which still satisfies Selva's
 * `IEventSink`. Prefix host `type`s so they can't collide with a later Selva event.
 */
export interface BaseEvent {
	type: string;
	actorId: string;
	tokenId?: string;
}

/**
 * A durable sink (e.g. Supabase `audit_events.event_version`) stamps every row
 * with this so a reader dispatches on an explicit version instead of
 * inferring the shape. Bump when the union's persisted form changes in a
 * non-additive way.
 */
export const AUDIT_EVENT_VERSION = 1;

export interface IEventSink<E extends BaseEvent = DomainEvent> {
	/**
	 * Stores call this AFTER a successful mutation; a failed write does not
	 * emit.
	 *
	 * MUST NOT throw — an exception here would surface as a failed write even
	 * though the mutation already committed. Implementations must catch
	 * network errors, queue overflows, and other failures internally and log
	 * them; the caller only ever sees a fulfilled promise.
	 *
	 * MAY be fire-and-forget: the contract is best-effort durable recording,
	 * not synchronous persistence. Adapters that queue and flush
	 * asynchronously are fine as long as they preserve event ordering per
	 * `actorId`.
	 */
	emit(event: E): Promise<void>;
}

/**
 * `ctx.userId === ''` is the `SYSTEM_CONTEXT` convention for a server-internal
 * caller (bootstrap, janitors, migrations), which resolves to `'system'` here.
 */
export function actorFrom(ctx: {
	userId: string;
	/** @deprecated Never read: an empty `userId` alone marks a system caller. */
	system?: boolean;
}): string {
	return ctx.userId || 'system';
}

/** `actorId` plus, for an API-token request, `tokenId`. Spread into an event. */
export function actorOf(ctx: {
	userId: string;
	/** @deprecated Never read: an empty `userId` alone marks a system caller. */
	system?: boolean;
	apiScope?: { tokenId: string };
}): { actorId: string; tokenId?: string } {
	const actorId = actorFrom(ctx);
	return ctx.apiScope ? { actorId, tokenId: ctx.apiScope.tokenId } : { actorId };
}

/** Discards every event. Used when `SelvaConfig.events` is omitted. */
export class NoopEventSink<E extends BaseEvent = DomainEvent> implements IEventSink<E> {
	async emit(_event: E): Promise<void> {}
}
