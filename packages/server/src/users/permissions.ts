import type {
	IEventSink,
	IPlatformPermissionStore,
	PlatformPermission,
	RequestContext,
	UserManagementResult
} from '@selvajs/platform';
import { actorFrom } from '@selvajs/platform';

/**
 * Every platform permission write goes through here. Neither permission store takes an
 * event sink, so this is where `platform_permissions.changed` gets written: a write that
 * skips it leaves no audit row for the one grant whose history must outlive its admin.
 */
export async function setPlatformPermissions(
	deps: { permissions: IPlatformPermissionStore; events: IEventSink },
	ctx: RequestContext,
	userId: string,
	permissions: readonly PlatformPermission[]
): Promise<UserManagementResult> {
	const result = await deps.permissions.set(ctx, userId, permissions);
	// A `last_admin` refusal or a missing user changed nothing.
	if (result === 'ok') {
		await deps.events.emit({
			type: 'platform_permissions.changed',
			userId,
			permissions: [...permissions],
			actorId: actorFrom(ctx)
		});
	}
	return result;
}
