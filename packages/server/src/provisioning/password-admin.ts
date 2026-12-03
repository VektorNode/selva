import {
	DEFAULT_ORG_PERMISSIONS,
	listAll,
	SYSTEM_CONTEXT,
	type IDataProvider
} from '@selvajs/platform';

/** The slice of the local user store this needs; the CLI passes `auth-users.json`'s store. */
export interface PasswordUserStore {
	createUser(email: string, password: string): Promise<{ id: string }>;
}

export interface PasswordAdminDeps {
	users: PasswordUserStore;
	data: Pick<IDataProvider, 'ensureUser' | 'permissions' | 'orgs'>;
}

export type PasswordAdminOutcome =
	| { kind: 'ok'; userId: string; orgId: string }
	/** `orgId` names no org, the instance has none, or it has several and none was named. */
	| { kind: 'org_required' | 'org_not_found' | 'no_org' };

/**
 * The way in when the identity provider is misconfigured: a password account that is
 * `instance_admin` and owner of an org. The org is settled before the account is created, so a
 * refusal writes nothing. An existing address throws the store's 409, also before any write.
 */
export async function createPasswordAdmin(
	deps: PasswordAdminDeps,
	input: { email: string; password: string; orgId?: string }
): Promise<PasswordAdminOutcome> {
	const orgs = await listAll((p) => deps.data.orgs.listOrgs(SYSTEM_CONTEXT, p));
	let orgId: string;
	if (input.orgId) {
		if (!orgs.some((o) => o.id === input.orgId)) return { kind: 'org_not_found' };
		orgId = input.orgId;
	} else if (orgs.length === 1) {
		orgId = orgs[0].id;
	} else {
		return { kind: orgs.length === 0 ? 'no_org' : 'org_required' };
	}

	const user = await deps.users.createUser(input.email, input.password);
	await deps.data.ensureUser(SYSTEM_CONTEXT, user.id);
	await deps.data.permissions.set(SYSTEM_CONTEXT, user.id, ['instance_admin']);
	const now = new Date().toISOString();
	await deps.data.orgs.addOrgMember(SYSTEM_CONTEXT, {
		orgId,
		userId: user.id,
		role: 'owner',
		permissions: [...DEFAULT_ORG_PERMISSIONS.owner],
		joinedAt: now,
		updatedAt: now,
		updatedBy: user.id
	});
	return { kind: 'ok', userId: user.id, orgId };
}
