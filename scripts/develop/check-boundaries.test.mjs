import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findViolations, packageOf, readImports } from './check-boundaries.mjs';

const pkg = (relDir, name, dependencies = {}) => ({ relDir, manifest: { name, dependencies } });
const file = (path, source) => ({ path, read: () => source });

const packages = [
	pkg('packages/compute', '@selvajs/compute', { fflate: 'catalog:' }),
	pkg('packages/schemas', '@selvajs/schemas'),
	pkg('packages/ui', '@selvajs/ui', { '@selvajs/schemas': 'workspace:*', rhino3dm: 'catalog:' }),
	pkg('packages/providers/local', '@selvajs/local-provider', { '@selvajs/schemas': 'workspace:*' })
];
const edges = {
	'@selvajs/ui': { '@selvajs/schemas': 'value' },
	'@selvajs/local-provider': { '@selvajs/schemas': 'types' }
};
const violations = (...files) => findViolations(packages, files, edges);

test('allowed, declared imports pass', () => {
	assert.deepEqual(
		violations(
			file('packages/ui/src/a.ts', "import { x } from '@selvajs/schemas';\nimport fs from 'fs';"),
			file('packages/ui/src/b.ts', "import '#lib/x.js'; import './c.js'; import '$app/state';"),
			file('packages/compute/src/a.ts', "import { unzip } from 'fflate'; import '@/core';")
		),
		[]
	);
});

test('an edge missing from the list fails, and says where', () => {
	const [edge, undeclared] = violations(
		file('packages/schemas/src/a.ts', "\nexport * from '@selvajs/ui/forms';")
	);
	assert.match(
		edge,
		/^packages\/schemas\/src\/a\.ts:2: @selvajs\/schemas may not import @selvajs\/ui/
	);
	assert.match(edge, /ALLOWED_EDGES/);
	assert.match(undeclared, /"@selvajs\/ui" is imported but not declared/);
});

test('a types edge rejects a value import', () => {
	const at = 'packages/providers/local/src/a.ts';
	assert.deepEqual(violations(file(at, "import type { A } from '@selvajs/schemas';")), []);
	assert.match(violations(file(at, "import { A } from '@selvajs/schemas';"))[0], /only types/);
	// `verbatimModuleSyntax` keeps this one in the output.
	assert.match(violations(file(at, "import { type A } from '@selvajs/schemas';"))[0], /only types/);
});

test('compute has no three in any form', () => {
	for (const source of [
		"import * as THREE from 'three';",
		"import type { Mesh } from 'three';",
		"import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';",
		"import { MeshBVH } from 'three-mesh-bvh';",
		"type M = import('three').Mesh;",
		"const t = await import('three');",
		'/// <reference types="three" />'
	]) {
		for (const path of ['src/a.ts', 'src/__tests__/a.test.ts', 'examples/a.ts']) {
			const found = violations(file(`packages/compute/${path}`, source));
			assert.equal(found.length, 1, `${path}: ${source}`);
			assert.match(found[0], /must not import "three/);
		}
	}
	for (const dependency of ['three', '@types/three', 'three-mesh-bvh']) {
		const found = findViolations(
			[
				{
					relDir: 'packages/compute',
					manifest: { name: '@selvajs/compute', peerDependencies: { [dependency]: '*' } }
				}
			],
			[]
		);
		assert.match(found[0], /must not depend on/);
	}
});

test('ui takes rhino3dm as a type only', () => {
	const at = 'packages/ui/src/A.svelte';
	const script = (code) => `<script lang="ts">\n${code}\n</script>\n<p>hi</p>`;
	assert.deepEqual(
		violations(file(at, script("import type { RhinoModule } from 'rhino3dm';"))),
		[]
	);
	for (const code of ["import rhino from 'rhino3dm';", "const r = () => import('rhino3dm');"]) {
		assert.match(violations(file(at, script(code)))[0], /A\.svelte:2: .*must not load rhino3dm/);
	}
	assert.match(
		violations(file(at, "<p></p>\n{#await import('rhino3dm') then r}{/await}"))[0],
		/A\.svelte:2: .*must not load rhino3dm/
	);
});

test('an undeclared package is reported once, with a count', () => {
	const found = violations(
		file('packages/ui/src/a.ts', "import { onMount } from 'svelte';"),
		file('packages/ui/src/b.ts', "import type { Snippet } from 'svelte';"),
		file('packages/ui/src/__tests__/c.test.ts', "import { test } from 'vitest';")
	);
	assert.equal(found.length, 1);
	assert.match(found[0], /^packages\/ui\/package\.json: "svelte".*src\/a\.ts:1 and 1 more/);
});

test('imports in comments and strings do not count', () => {
	assert.deepEqual(readImports('a.ts', "// import 'three';\nconst s = \"import 'three'\";"), []);
});

test('css imports count', () => {
	assert.deepEqual(readImports('a.css', "@import 'tailwindcss';"), [
		{ specifier: 'tailwindcss', typeOnly: false, line: 1 }
	]);
});

test('packageOf', () => {
	assert.equal(packageOf('@selvajs/ui/styles/app.css'), '@selvajs/ui');
	assert.equal(packageOf('rhino3dm/rhino3dm.wasm?url'), 'rhino3dm');
	assert.equal(packageOf('node:fs'), null);
	assert.equal(packageOf('@/core'), null);
});
