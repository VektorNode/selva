// Auth provider for Microsoft Entra ID. Pairs with @selvajs/local-provider data only.
export { EntraAuthProvider, CALLBACK_PATH, callbackUrls } from './EntraAuthProvider.js';
export type { EntraAuthProviderConfig } from './EntraAuthProvider.js';
export { EntraDirectory } from './directory.js';
export { EntraProvisioning } from './provisioning.js';
export { EntraLinkStore, EntraConfigStore, DEFAULT_ROLE_MAPPINGS } from './stores.js';
export type {
	StoredLink,
	PendingLink,
	LinkedVia,
	RoleMapping,
	LastRefresh,
	LastImport
} from './stores.js';
export type { NewUserDefaults } from '@selvajs/platform';
