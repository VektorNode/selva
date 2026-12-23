import type { ManagedTarget } from './types.js';

/** One string per target, unique across kinds: the key a store upserts by. */
export function managedTargetKey(target: ManagedTarget): string {
	switch (target.kind) {
		case 'org':
			return `org:${target.orgId}`;
		case 'project':
			return `project:${target.projectId}`;
		case 'platform':
			return `platform:${target.permission}`;
	}
}
