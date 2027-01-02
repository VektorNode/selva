import { createConfig } from '@selvajs/config/eslint';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const READ_ENV =
	"Read env through `import { env } from '#lib/server/env.js'`, not `process.env`: tests swap that module for a stub, which a direct read bypasses. `process.env.NODE_ENV` is exempt. `$env/dynamic/private` is no substitute: it leaves out every variable not declared in src/env.ts.";

export default [
	...createConfig(__dirname),
	{
		// No unknown classes left here, so a new one fails the lint.
		files: ['**/*.svelte', '**/*.ts'],
		rules: { 'shadcn/no-unknown-classes': 'error' }
	},
	{
		files: ['src/**/*.{js,ts,svelte}'],
		ignores: ['src/lib/server/env.ts', '**/__tests__/**', '**/*.{test,spec}.ts'],
		rules: {
			'no-restricted-syntax': [
				'error',
				{
					selector:
						':not(MemberExpression[computed=false][property.name="NODE_ENV"]) > MemberExpression[object.name="process"][property.name="env"]',
					message: READ_ENV
				},
				{
					selector:
						'VariableDeclarator[init.name="process"] > ObjectPattern > Property[key.name="env"]',
					message: READ_ENV
				}
			]
		}
	}
];
