#!/usr/bin/env node

// ============================================================================
// PR changeset guard
// ============================================================================
//
// Releases are driven entirely by changesets: a change to a publishable
// package without one never ships, and its CHANGELOG never mentions it. This
// check fails a PR that modifies a publishable package's shipped surface
// without naming that package in a changeset.
//
// @selvajs/selva ships its workspace packages compiled in, and an installation
// updates only when selva itself gets a new version. So a change in one of them
// needs a changeset naming @selvajs/selva too, also when the package is private.
//
//   node scripts/release/check-changesets.mjs --base <ref>
//
// <ref> is the base to diff against (CI passes the PR base; the checkout is
// the PR merge ref, so a plain two-ref diff is exactly the PR's delta and
// needs no merge-base — shallow clones are fine).
//
// Escape hatch: an empty changeset (`pnpm changeset --empty`) in the PR
// declares "intentionally no release" and passes everything.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readWorkspacePackages } from './publishable-packages.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// ============================================================================
// Shared detection
// ============================================================================

// Files that don't ship: tests, cross-stack test fixtures, docs, and local
// tooling config. Everything else in a package dir counts — conservative on
// purpose, with the empty changeset as the explicit escape hatch.
function shipsToConsumers(pathInPackage) {
	return !(
		/(^|\/)__tests__\//.test(pathInPackage) ||
		/\.(test|spec)\.[cm]?[jt]sx?$/.test(pathInPackage) ||
		/^fixtures\//.test(pathInPackage) ||
		pathInPackage.endsWith('.md') ||
		/(^|\/)(vitest|playwright)\.config\./.test(pathInPackage) ||
		/(^|\/)e2e\//.test(pathInPackage)
	);
}

export function diffFiles(baseRef, headRef) {
	return execFileSync('git', ['diff', '--name-only', baseRef, headRef], {
		cwd: repoRoot,
		encoding: 'utf8'
	})
		.split('\n')
		.filter(Boolean);
}

const APP = '@selvajs/selva';

// In selva's devDependencies for its lint, build and test config. Nothing of it runs in the app.
const TOOLING = new Set(['@selvajs/config']);

// selva's workspace devDependencies and what those depend on: @selvajs/sketch arrives through
// @selvajs/ui. A library's own devDependencies are left out, they only test it.
export function bundledInApp(packages = readWorkspacePackages()) {
	const byName = new Map(packages.map((p) => [p.name, p]));
	const bundled = new Set();
	const queue = Object.keys(byName.get(APP)?.devDependencies ?? {});
	while (queue.length > 0) {
		const name = queue.pop();
		if (!byName.has(name) || TOOLING.has(name) || bundled.has(name)) continue;
		bundled.add(name);
		const { dependencies, peerDependencies } = byName.get(name);
		queue.push(...Object.keys(dependencies), ...Object.keys(peerDependencies));
	}
	return bundled;
}

// package name -> changed shipped files. The changeset guard and the Dependabot
// changeset author must agree on this set exactly: if the author writes a
// changeset for a different set than the guard demands, the PR deadlocks.
export function touchedPublishablePackages(changedFiles) {
	const packages = readWorkspacePackages();
	const bundled = bundledInApp(packages);
	// Longest prefix wins, so nested package dirs never misattribute.
	const byPrefixDesc = [...packages].sort((a, b) => b.relDir.length - a.relDir.length);

	const touched = new Map();
	const touch = (name, file) => touched.set(name, [...(touched.get(name) ?? []), file]);
	for (const file of changedFiles) {
		const pkg = byPrefixDesc.find((p) => file.startsWith(p.relDir + '/'));
		if (!pkg) continue;
		const inPackage = file.slice(pkg.relDir.length + 1);
		if (!shipsToConsumers(inPackage)) continue;
		if (!pkg.private) touch(pkg.name, file);
		if (bundled.has(pkg.name)) touch(APP, file);
	}
	return touched;
}

// ============================================================================
// Guard
// ============================================================================

/**
 * @param {string[]} changedFiles
 * @param {(file: string) => string | null} readChangeset null for a deleted file
 * @param {Set<string>} ignored package names `changeset version` skips
 */
export function evaluate(changedFiles, readChangeset, ignored) {
	const touched = touchedPublishablePackages(changedFiles);

	// Which packages do the PR's changesets cover? A pre-release moves consumed changesets into
	// .changeset/pre/, where they stay as the stable changelog: an edit there covers its packages,
	// and a beta-to-main PR carries only those.
	const covered = new Set();
	let hasEmptyChangeset = false;
	const noOpChangesets = []; // { file, packages } — every package ignored
	for (const file of changedFiles) {
		if (!/^\.changeset\/(pre\/)?[^/]+\.md$/.test(file) || file.endsWith('README.md')) continue;
		const content = readChangeset(file);
		if (content === null) continue; // deleted in this PR (e.g. consumed by a version commit)
		const frontmatter = content.match(/^---\n([\s\S]*?)\n?---/);
		if (!frontmatter) continue;
		const entries = [...frontmatter[1].matchAll(/^\s*['"]?(@?[\w./-]+)['"]?\s*:/gm)];
		if (entries.length === 0) hasEmptyChangeset = true;
		const named = entries.map((e) => e[1]);
		for (const name of named) covered.add(name);
		// A changeset naming only ignored packages bumps nothing. `changeset
		// version` consumes it and writes no diff, so the release action opens a
		// PR with no commits and dies on "No commits between main and
		// changeset-release/main" — far from the PR that introduced it. Use an
		// empty changeset to say "no release" instead.
		if (named.length > 0 && named.every((name) => ignored.has(name))) {
			noOpChangesets.push({ file, packages: named });
		}
	}

	// A package whose CHANGELOG changes in this diff was versioned here, which consumed its
	// changesets: a PR carrying a version commit has the release but no changeset files left.
	for (const pkg of readWorkspacePackages()) {
		if (changedFiles.includes(`${pkg.relDir}/CHANGELOG.md`)) covered.add(pkg.name);
	}

	const missing = [...touched.entries()].filter(([name]) => !covered.has(name));
	return { touched, missing, noOpChangesets, hasEmptyChangeset };
}

// Imported for its exports by changed-publishable-packages.mjs — argv parsing
// and process.exit below must not run on import.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	runGuard();
}

function runGuard() {
	const baseIndex = process.argv.indexOf('--base');
	const baseRef = baseIndex !== -1 ? process.argv[baseIndex + 1] : null;
	const headIndex = process.argv.indexOf('--head');
	const headRef = headIndex !== -1 ? process.argv[headIndex + 1] : 'HEAD';
	if (!baseRef) {
		console.error('Usage: check-changesets.mjs --base <ref> [--head <ref>]');
		process.exit(1);
	}

	const changedFiles = diffFiles(baseRef, headRef);

	// `ignore` in .changeset/config.json, not the package.json `private` flag:
	// this is the list `changeset version` itself consults when deciding what to
	// bump, so it's the one that decides whether a changeset is a no-op.
	const ignored = new Set(
		JSON.parse(readFileSync(join(repoRoot, '.changeset', 'config.json'), 'utf8')).ignore ?? []
	);

	const readChangeset = (file) => {
		try {
			return execFileSync('git', ['show', `${headRef}:${file}`], {
				cwd: repoRoot,
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			});
		} catch {
			return null;
		}
	};
	const { touched, missing, noOpChangesets, hasEmptyChangeset } = evaluate(
		changedFiles,
		readChangeset,
		ignored
	);

	// Checked before the empty-changeset waiver: that waiver forgives a missing
	// version bump, but a no-op changeset still breaks the release job.
	if (noOpChangesets.length > 0) {
		console.error('✗ Changeset(s) naming only ignored packages:\n');
		for (const { file, packages } of noOpChangesets) {
			console.error(`  ${file}`);
			console.error(`    names only: ${packages.join(', ')}`);
		}
		console.error('');
		console.error(`  Ignored in .changeset/config.json: ${[...ignored].join(', ')}`);
		console.error('  These bump nothing, so `changeset version` writes no diff and the release');
		console.error('  job fails with "No commits between main and changeset-release/main".');
		console.error('');
		console.error('  Name the published package that actually changed, or, if this genuinely');
		console.error('  ships nothing, replace it with `pnpm changeset --empty`.');
		process.exit(1);
	}

	if (missing.length === 0 || hasEmptyChangeset) {
		if (missing.length > 0) {
			console.info(
				`✓ ${missing.length} package(s) changed without a changeset, waived by an empty changeset`
			);
		} else {
			console.info(`✓ changeset check passed (${touched.size} publishable package(s) changed)`);
		}
		process.exit(0);
	}

	console.error('✗ Publishable packages changed without a changeset:\n');
	for (const [name, files] of missing) {
		console.error(`  ${name}`);
		for (const f of files.slice(0, 5)) console.error(`    ${f}`);
		if (files.length > 5) console.error(`    … and ${files.length - 5} more`);
	}
	console.error('');
	console.error('  Add one with `pnpm changeset` — without it this change never releases.');
	if (missing.some(([name]) => name === APP)) {
		console.error(`  ${APP} bundles the workspace packages it uses, so a change in one of them`);
		console.error(`  reaches installations only through a changeset that names ${APP}.`);
	}
	console.error('  For changes that genuinely need no release: `pnpm changeset --empty`.');
	process.exit(1);
}
