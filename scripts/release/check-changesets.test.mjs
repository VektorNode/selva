import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundledInApp, evaluate, touchedPublishablePackages } from './check-changesets.mjs';

const ignored = new Set(['@selvajs/header-auth-provider']);
const changeset = (...names) =>
	`---\n${names.map((n) => `'${n}': patch\n`).join('')}---\n\nText.\n`;

/** Runs the guard on source files plus changesets given as `{ name: content }`. */
function missingFor(files, changesets = {}) {
	const paths = Object.fromEntries(
		Object.entries(changesets).map(([name, content]) => [`.changeset/${name}.md`, content])
	);
	const result = evaluate(
		[...files, ...Object.keys(paths)],
		(file) => paths[file] ?? null,
		ignored
	);
	return { ...result, missing: result.missing.map(([name]) => name).sort() };
}

test('the bundled set follows selva devDependencies, and what those depend on', () => {
	const pkg = (name, dependencies = {}, devDependencies = {}, peerDependencies = {}) => ({
		name,
		dependencies,
		devDependencies,
		peerDependencies
	});
	const bundled = bundledInApp([
		pkg('@selvajs/selva', { zod: '1' }, { a: '*', '@selvajs/config': '*', vitest: '1' }),
		pkg('@selvajs/config'),
		pkg('a', { b: '*' }, { testonly: '*' }, { c: '*' }),
		pkg('b', { a: '*' }),
		pkg('c'),
		pkg('testonly')
	]);
	assert.deepEqual([...bundled].sort(), ['a', 'b', 'c']);
});

test('this workspace: providers and sketch are bundled, config and website are not', () => {
	const bundled = bundledInApp();
	for (const name of ['entra-provider', 'header-auth-provider', 'sketch', 'solve', 'ui']) {
		assert.ok(bundled.has(`@selvajs/${name}`), name);
	}
	for (const name of ['config', 'website', 'plugin-ui', 'cli', 'selva']) {
		assert.ok(!bundled.has(`@selvajs/${name}`), name);
	}
});

test('a bundled package needs a changeset for itself and for selva', () => {
	const files = ['packages/solve/src/client/index.ts'];
	assert.deepEqual(missingFor(files).missing, ['@selvajs/selva', '@selvajs/solve']);
	assert.deepEqual(missingFor(files, { a: changeset('@selvajs/solve') }).missing, [
		'@selvajs/selva'
	]);
	assert.deepEqual(
		missingFor(files, { a: changeset('@selvajs/solve'), b: changeset('@selvajs/selva') }).missing,
		[]
	);
});

test('a private provider needs a selva changeset', () => {
	for (const provider of ['header-auth', 'entra']) {
		const files = [`packages/providers/${provider}/src/index.ts`];
		assert.deepEqual(missingFor(files).missing, ['@selvajs/selva']);
		assert.deepEqual(missingFor(files, { a: changeset('@selvajs/selva') }).missing, []);
	}
});

test('files that do not ship, and packages selva does not bundle, need none', () => {
	assert.deepEqual(
		missingFor([
			'packages/providers/entra/src/__tests__/a.test.ts',
			'packages/providers/header-auth/README.md',
			'packages/plugin-ui/src/app.css',
			'packages/website/src/app.css',
			'packages/config/vite.config.js'
		]).missing,
		[]
	);
	assert.deepEqual(missingFor(['packages/cli/src/env.js']).missing, ['@selvajs/cli']);
});

test('an empty changeset is still the way out', () => {
	assert.equal(missingFor(['packages/ui/src/a.ts'], { a: '---\n---\n' }).hasEmptyChangeset, true);
	assert.equal(
		missingFor(['packages/ui/src/a.ts'], { a: changeset('@selvajs/ui') }).hasEmptyChangeset,
		false
	);
});

test('a changeset naming only ignored packages is reported', () => {
	const { noOpChangesets } = missingFor([], { a: changeset('@selvajs/header-auth-provider') });
	assert.equal(noOpChangesets.length, 1);
});

test('a versioned package is covered by its changelog', () => {
	assert.deepEqual(
		missingFor([
			'packages/solve/src/a.ts',
			'packages/solve/CHANGELOG.md',
			'packages/selva/CHANGELOG.md'
		]).missing,
		[]
	);
});

test('the Dependabot author sees selva too', () => {
	assert.deepEqual(
		[...touchedPublishablePackages(['packages/providers/entra/package.json']).keys()],
		['@selvajs/selva']
	);
});
