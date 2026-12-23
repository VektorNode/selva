import { z } from 'zod';
import type { BearerClientKind } from '../auth/bearer.js';

/**
 * Platform-scope permissions. All but `manage_api_tokens` are reserved for
 * Selva staff and instance operators; regular users hold an empty array.
 *
 * - `instance_admin`        — superuser; implies every other permission
 * - `manage_compute`        — configure the instance-wide Rhino.Compute pool
 * - `manage_instance_users` — disable/enable any user on the instance
 * - `manage_updates`        — run system updates
 * - `manage_api_tokens`     — mint API tokens for yourself
 * - `use_mcp`               — let MCP clients act as you, under a provider that issues tokens
 * - `use_grasshopper`       — upload from Grasshopper as you, under the same
 */
export const PlatformPermissionSchema = z.enum([
	'instance_admin',
	'manage_compute',
	'manage_instance_users',
	'manage_updates',
	'manage_api_tokens',
	'use_mcp',
	'use_grasshopper'
]);
export type PlatformPermission = z.infer<typeof PlatformPermissionSchema>;

export const ALL_PLATFORM_PERMISSIONS: readonly PlatformPermission[] =
	PlatformPermissionSchema.options;

/** Held by ordinary users; none of them admits anyone to `/admin`. */
const USER_PLATFORM_PERMISSIONS: readonly PlatformPermission[] = [
	'manage_api_tokens',
	'use_mcp',
	'use_grasshopper'
];

/** The permissions that admit someone to the `/admin` operator surface. */
export const OPERATOR_PLATFORM_PERMISSIONS: readonly PlatformPermission[] =
	ALL_PLATFORM_PERMISSIONS.filter((p) => !USER_PLATFORM_PERMISSIONS.includes(p));

/** The option a client kind needs. `instance_admin` implies both (`hasPermission`). */
export const CLIENT_OPTION_PERMISSION = {
	mcp: 'use_mcp',
	grasshopper: 'use_grasshopper'
} as const satisfies Record<BearerClientKind, PlatformPermission>;
