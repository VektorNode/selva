import { createConfig } from './packages/config/eslint.config.js';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default [
	...createConfig(__dirname),
	{
		ignores: [
			'node_modules',
			'dist',
			'build',
			'.svelte-kit',
			'coverage',
			'packages/*/dist',
			'packages/*/build',
			'packages/*/.svelte-kit',
			'packages/*/*/dist',
			'packages/*/*/build',
			'examples/*/dist',
			'examples/*/.svelte-kit',
			'bin',
			'obj',
			'**/Generated/**',
			'**/generated/**',
			'**/*.d.ts',
			'Plugin/Selva.GH/EmbeddedAssets/web',
			// Generated typedoc output copied into static/ by build-api-docs.mjs.
			'packages/website/static/docs/api',
			// Config files at package root — not in any tsconfig include, and
			// they don't need application linting.
			'packages/*/vitest.config.ts',
			'packages/*/*/vitest.config.ts',
			'packages/*/playwright.config.ts',
			'packages/*/*/playwright.config.ts',
			// @selvajs/compute is a standalone package with its OWN tsconfig and
			// eslint.config.mjs. Type-aware linting from this root would see two
			// candidate tsconfig roots (repo root + compute) and error under
			// typescript-eslint 8.64+. It's linted by its own `lint` script,
			// invoked from the root `lint` command (see package.json).
			'packages/compute/**',
			// @selvajs/visualization — same story as compute: own tsconfig +
			// eslint.config.mjs, linted by its own `lint` script from the root command.
			'packages/visualization/**'
		]
	},
	{
		files: ['scripts/**/*.{js,ts}'],
		rules: {
			'no-console': 'off'
		}
	}
];
