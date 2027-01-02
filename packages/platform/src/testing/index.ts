export type { SeedUserFn, SeedUserResult } from './suites/helpers.js';

export {
	runAuthCoreConformance,
	runAuthProviderConformance,
	runPasswordAuthConformance,
	runEnableUserConformance
} from './suites/authProviderSuite.js';
export type {
	AuthProviderConformanceOptions,
	EnableUserConformanceOptions
} from './suites/authProviderSuite.js';

export { runDirectoryConformance } from './suites/directorySuite.js';
export type {
	DirectoryConformanceOptions,
	DirectoryFixture,
	FakeDirectoryGroup,
	FakeDirectoryUser
} from './suites/directorySuite.js';

export { runBearerAuthConformance } from './suites/bearerAuthSuite.js';
export type { BearerAuthConformanceOptions, BearerAuthFixture } from './suites/bearerAuthSuite.js';
export { runProvisioningConformance } from './suites/provisioningSuite.js';
export type {
	ProvisioningConformanceOptions,
	ProvisioningFixture,
	ProvisioningRoleMapping
} from './suites/provisioningSuite.js';

export { runGroupStoreConformance } from './suites/groupStoreSuite.js';
export type { GroupStoreConformanceOptions } from './suites/groupStoreSuite.js';

export { runProvenanceStoreConformance } from './suites/provenanceStoreSuite.js';
export type { ProvenanceStoreConformanceOptions } from './suites/provenanceStoreSuite.js';

export { runOAuthAuthConformance } from './suites/oauthAuthSuite.js';
export type { OAuthAuthConformanceOptions } from './suites/oauthAuthSuite.js';

export { runAuditQueryConformance } from './suites/auditQuerySuite.js';
export type { AuditQueryConformanceOptions } from './suites/auditQuerySuite.js';

export { runEmailLinkAuthConformance } from './suites/emailLinkAuthSuite.js';
export type { EmailLinkAuthConformanceOptions } from './suites/emailLinkAuthSuite.js';

export { runDefinitionStoreConformance } from './suites/definitionStoreSuite.js';
export type {
	DefinitionStoreConformanceOptions,
	DefinitionTestScope
} from './suites/definitionStoreSuite.js';

export { runOrgStoreConformance } from './suites/orgStoreSuite.js';
export type { OrgStoreConformanceOptions } from './suites/orgStoreSuite.js';

export { runProjectStoreConformance } from './suites/projectStoreSuite.js';
export type { ProjectStoreConformanceOptions } from './suites/projectStoreSuite.js';

export { runStorageProviderConformance } from './suites/storageProviderSuite.js';
export type { StorageProviderConformanceOptions } from './suites/storageProviderSuite.js';

export { runUserProfileStoreConformance } from './suites/userProfileStoreSuite.js';
export type { UserProfileStoreConformanceOptions } from './suites/userProfileStoreSuite.js';

export { runInviteStoreConformance } from './suites/inviteStoreSuite.js';
export type { InviteStoreConformanceOptions, InviteTestScope } from './suites/inviteStoreSuite.js';

export { runComputeServerStoreConformance } from './suites/computeServerStoreSuite.js';
export type { ComputeServerStoreConformanceOptions } from './suites/computeServerStoreSuite.js';

export { runShareLinkStoreConformance } from './suites/shareLinkStoreSuite.js';
export type {
	ShareLinkStoreConformanceOptions,
	ShareLinkTestScope
} from './suites/shareLinkStoreSuite.js';

export { runEventSinkConformance, RecordingEventSink } from './suites/eventSinkSuite.js';
export type { EventSinkConformanceOptions } from './suites/eventSinkSuite.js';

export { runSolveMetricSinkConformance } from './suites/solveMetricSinkSuite.js';
export type {
	SolveMetricSinkConformanceOptions,
	RecordedSolveMetric
} from './suites/solveMetricSinkSuite.js';

export { runPlatformPermissionStoreConformance } from './suites/platformPermissionStoreSuite.js';
export type { PlatformPermissionStoreConformanceOptions } from './suites/platformPermissionStoreSuite.js';

export { runPlatformProjectGrantStoreConformance } from './suites/platformProjectGrantStoreSuite.js';
export type { PlatformProjectGrantStoreConformanceOptions } from './suites/platformProjectGrantStoreSuite.js';

export { runUserErasureConformance } from './suites/userErasureSuite.js';
export type { UserErasureConformanceOptions } from './suites/userErasureSuite.js';

export { runApiTokenStoreConformance } from './suites/apiTokenStoreSuite.js';
export type {
	ApiTokenStoreConformanceOptions,
	ApiTokenTestScope
} from './suites/apiTokenStoreSuite.js';

export { runStoredFieldsConformance } from './suites/storedFieldsSuite.js';
export type { StoredFieldsConformanceOptions } from './suites/storedFieldsSuite.js';
