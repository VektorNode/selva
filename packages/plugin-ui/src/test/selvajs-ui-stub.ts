// Test-only stand-in for @selvajs/ui, aliased in by vitest.config.ts. The real barrel
// re-exports `.svelte` components that need the kit pipeline this vitest doesn't run, so we
// expose only the non-UI helpers the pure logic under test actually needs. Re-exported from
// the source module (not duplicated) so it can't drift from @selvajs/ui.
export { getDefaultValue } from '../../../ui/src/lib/schema/defaults';
export { hiddenInputDefaults } from '../../../ui/src/lib/schema/visibility-rules';
export { reactiveSession } from '../../../ui/src/lib/compute/reactiveSession.svelte';
export { createSolveSession } from '../../../solve/src/client/session/solve-session';
export { valuelessInputIds, isGeometryParamType } from '../../../ui/src/lib/schema/host-support';
