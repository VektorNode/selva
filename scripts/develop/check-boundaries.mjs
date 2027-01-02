#!/usr/bin/env node

// ============================================================================
// Package boundaries
// ============================================================================
//
// Checks the production imports of every workspace package:
//
// - An import of another workspace package is listed in ALLOWED_EDGES.
// - @selvajs/compute has no `three`, not even as a type, a test or a manifest entry.
// - @selvajs/ui imports rhino3dm only as a type.
// - Every imported package is declared in the importing package's package.json.
//   The root manifest hides a missing one here, and it breaks elsewhere.
//
// Reads what git tracks plus untracked files that aren't ignored, so a file
// added but not yet committed is checked too.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { readWorkspacePackages } from '../release/publishable-packages.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SELF = 'scripts/develop/check-boundaries.mjs';

// 'types' allows only `import type`: nothing of the target reaches the importer's bundle.
export const ALLOWED_EDGES = {
	'@selvajs/schemas': {},
	'@selvajs/compute': {},
	'@selvajs/visualization': {},
	'@selvajs/config': {},
	'@selvajs/cli': {},
	'@selvajs/platform': { '@selvajs/schemas': 'types' },
	'@selvajs/notifications': { '@selvajs/platform': 'types' },
	'@selvajs/sketch': { '@selvajs/visualization': 'value' },
	'@selvajs/solve': { '@selvajs/compute': 'value', '@selvajs/schemas': 'value' },
	'@selvajs/mcp': { '@selvajs/visualization': 'value' },
	'@selvajs/server': {
		'@selvajs/compute': 'value',
		'@selvajs/notifications': 'value',
		'@selvajs/platform': 'value',
		'@selvajs/schemas': 'value'
	},
	'@selvajs/local-provider': { '@selvajs/platform': 'value' },
	'@selvajs/supabase-provider': { '@selvajs/platform': 'value' },
	'@selvajs/header-auth-provider': { '@selvajs/platform': 'value' },
	'@selvajs/entra-provider': { '@selvajs/local-provider': 'value', '@selvajs/platform': 'value' },
	'@selvajs/ui': {
		'@selvajs/compute': 'value',
		'@selvajs/schemas': 'value',
		'@selvajs/sketch': 'value',
		'@selvajs/solve': 'value',
		'@selvajs/visualization': 'value'
	},
	'@selvajs/plugin-ui': {
		'@selvajs/schemas': 'value',
		'@selvajs/ui': 'value',
		'@selvajs/visualization': 'value'
	},
	'@selvajs/selva': {
		'@selvajs/compute': 'value',
		'@selvajs/entra-provider': 'value',
		'@selvajs/header-auth-provider': 'value',
		'@selvajs/local-provider': 'value',
		'@selvajs/mcp': 'value',
		'@selvajs/platform': 'value',
		'@selvajs/schemas': 'value',
		'@selvajs/server': 'value',
		'@selvajs/solve': 'value',
		'@selvajs/supabase-provider': 'value',
		'@selvajs/ui': 'value',
		'@selvajs/visualization': 'value'
	},
	'@selvajs/website': { '@selvajs/ui': 'value' }
};

const SOURCE_FILE = /\.(svelte|css|[cm]?[jt]sx?)$/;
const NOT_PRODUCTION = [
	/(^|\/)(__tests__|__mocks__)\//,
	/\.(test|spec|bench)\.[cm]?[jt]sx?$/,
	/^(tests|e2e|examples|dev|lab|evals|scripts|static)\//,
	/(^|\/)[^/]+\.config\.[cm]?[jt]s$/
];
const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'peerDependencies',
	'optionalDependencies'
];
const THREE = /^(@types\/)?three($|-)/;

// ============================================================================
// Reading imports
// ============================================================================

const SCRIPT_BLOCK = /(<script\b[^>]*>)([\s\S]*?)<\/script\b[^>]*>/gi;
const blank = (text) => text.replace(/[^\n]/g, ' ');

// Both halves keep the file's line count, so reported line numbers stay right.
function splitSvelte(source) {
	const markup = source.replace(SCRIPT_BLOCK, blank);
	let script = '';
	let end = 0;
	for (const match of source.matchAll(SCRIPT_BLOCK)) {
		const start = match.index + match[1].length;
		script += blank(source.slice(end, start)) + match[2];
		end = start + match[2].length;
	}
	return { script, markup };
}

function matchImports(source, pattern) {
	return [...source.matchAll(pattern)].map((match) => ({
		specifier: match[1],
		typeOnly: false,
		line: source.slice(0, match.index).split('\n').length
	}));
}

/**
 * Every module a file names, as `{ specifier, typeOnly, line }`. `import { type X }` counts as a
 * value import: under `verbatimModuleSyntax` it still loads the module.
 */
export function readImports(path, source) {
	if (path.endsWith('.css')) {
		return matchImports(source, /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g);
	}

	const imports = [];
	let code = source;
	if (path.endsWith('.svelte')) {
		const { script, markup } = splitSvelte(source);
		code = script;
		imports.push(...matchImports(markup, /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g));
	}

	const scriptPath = path.endsWith('.svelte') ? `${path}.ts` : path;
	const file = ts.createSourceFile(scriptPath, code, ts.ScriptTarget.Latest, true);
	const add = (node, specifier, typeOnly) =>
		imports.push({
			specifier,
			typeOnly,
			line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
		});

	for (const reference of file.typeReferenceDirectives) {
		imports.push({
			specifier: reference.fileName,
			typeOnly: true,
			line: file.getLineAndCharacterOfPosition(reference.pos).line + 1
		});
	}

	const visit = (node) => {
		if (ts.isImportDeclaration(node)) {
			add(node, node.moduleSpecifier.text, node.importClause?.isTypeOnly === true);
		} else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
			add(node, node.moduleSpecifier.text, node.isTypeOnly);
		} else if (
			ts.isImportEqualsDeclaration(node) &&
			ts.isExternalModuleReference(node.moduleReference)
		) {
			add(node, node.moduleReference.expression.text, node.isTypeOnly);
		} else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
			add(node, node.argument.literal.text, true);
		} else if (
			ts.isCallExpression(node) &&
			node.arguments.length > 0 &&
			ts.isStringLiteralLike(node.arguments[0]) &&
			(node.expression.kind === ts.SyntaxKind.ImportKeyword ||
				(ts.isIdentifier(node.expression) && node.expression.text === 'require'))
		) {
			add(node, node.arguments[0].text, false);
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return imports;
}

/** The npm package a specifier resolves to, or null for relative, aliased and built-in modules. */
export function packageOf(specifier) {
	// `#x` is a package's own imports map, `$x` is SvelteKit's, `@/x` a tsconfig path.
	if (/^([./#$]|@\/|[a-z]+:)/.test(specifier) || isBuiltin(specifier)) return null;
	const parts = specifier.split('?')[0].split('/');
	return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

// ============================================================================
// Rules
// ============================================================================

function declaredIn(manifest) {
	return new Set(DEPENDENCY_FIELDS.flatMap((field) => Object.keys(manifest[field] ?? {})));
}

/**
 * @param {{ relDir: string, manifest: object }[]} packages
 * @param {{ path: string, read: () => string }[]} files paths relative to the repo root
 * @returns {string[]} one message per violation
 */
export function findViolations(packages, files, allowedEdges = ALLOWED_EDGES) {
	const workspace = new Set(packages.map((pkg) => pkg.manifest.name));
	const byLongestDir = [...packages].sort((a, b) => b.relDir.length - a.relDir.length);
	const declared = new Map(packages.map((pkg) => [pkg, declaredIn(pkg.manifest)]));
	const problems = [];
	const undeclared = new Map();

	for (const pkg of packages) {
		if (pkg.manifest.name !== '@selvajs/compute') continue;
		for (const dependency of declared.get(pkg)) {
			if (THREE.test(dependency)) {
				problems.push(
					`${pkg.relDir}/package.json: @selvajs/compute must not depend on "${dependency}". Remove it; code that needs three belongs in @selvajs/visualization.`
				);
			}
		}
	}

	for (const { path, read } of files) {
		const pkg = byLongestDir.find((candidate) => path.startsWith(`${candidate.relDir}/`));
		if (!pkg || !SOURCE_FILE.test(path)) continue;
		const name = pkg.manifest.name;
		const inPackage = path.slice(pkg.relDir.length + 1);
		const production = !NOT_PRODUCTION.some((pattern) => pattern.test(inPackage));
		if (!production && name !== '@selvajs/compute') continue;

		for (const { specifier, typeOnly, line } of readImports(path, read())) {
			const target = packageOf(specifier);
			if (!target || target === name) continue;
			const at = `${path}:${line}`;

			if (name === '@selvajs/compute' && THREE.test(target)) {
				problems.push(
					`${at}: @selvajs/compute must not import "${specifier}", not even as a type. Move this code to @selvajs/visualization.`
				);
				continue;
			}
			if (!production) continue;

			if (name === '@selvajs/ui' && target === 'rhino3dm' && !typeOnly) {
				problems.push(
					`${at}: @selvajs/ui must not load rhino3dm, or its wasm lands in every host's bundle. Use \`import type\`, and take the module from the host's \`loadRhino\`.`
				);
			}

			if (workspace.has(target)) {
				const allowed = allowedEdges[name]?.[target];
				if (!allowed) {
					problems.push(
						`${at}: ${name} may not import ${target}. Move the code to a package that may, or, if the new dependency is intended, add it to ALLOWED_EDGES in ${SELF}.`
					);
				} else if (allowed === 'types' && !typeOnly) {
					problems.push(
						`${at}: ${name} may import only types from ${target}. Use \`import type\`, or, if the runtime dependency is intended, change the edge to 'value' in ALLOWED_EDGES in ${SELF}.`
					);
				}
			}

			if (!declared.get(pkg).has(target) && !declared.get(pkg).has(typesPackage(target))) {
				const key = `${pkg.relDir}/package.json: "${target}"`;
				undeclared.set(key, [...(undeclared.get(key) ?? []), at]);
			}
		}
	}

	for (const [key, places] of undeclared) {
		const more = places.length > 1 ? ` and ${places.length - 1} more` : '';
		problems.push(
			`${key} is imported but not declared (${places[0]}${more}). Add it (\`catalog:\` if pnpm-workspace.yaml lists it, \`workspace:\` for a Selva package) and run \`pnpm install\`.`
		);
	}
	return problems;
}

function typesPackage(target) {
	return `@types/${target.replace(/^@/, '').replace('/', '__')}`;
}

// ============================================================================
// Entry
// ============================================================================

function readRepo() {
	const packages = readWorkspacePackages().map(({ dir, relDir }) => ({
		relDir,
		manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
	}));
	const files = execFileSync(
		'git',
		['ls-files', '--cached', '--others', '--exclude-standard', 'packages'],
		{ cwd: repoRoot, encoding: 'utf8' }
	)
		.split('\n')
		.filter(Boolean)
		// Deleted but not yet staged: git still lists it.
		.filter((path) => existsSync(join(repoRoot, path)))
		.map((path) => ({ path, read: () => readFileSync(join(repoRoot, path), 'utf8') }));
	return { packages, files };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	const { packages, files } = readRepo();
	const problems = findViolations(packages, files);
	if (problems.length > 0) {
		console.error(`✗ ${problems.length} package boundary violation(s):`);
		for (const problem of problems) console.error(`  ${problem}`);
		process.exit(1);
	}
	console.log('✓ Package boundaries hold');
}
