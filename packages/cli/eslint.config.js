import { config } from '@selvajs/config/eslint';

export default [
	...config,
	{ ignores: ['src/generated/'] },
	{
		// Console output is the CLI's interface.
		rules: { 'no-console': 'off' }
	}
];
