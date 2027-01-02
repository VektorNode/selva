import { config } from '@selvajs/config/eslint';

export default [
	...config,
	{ ignores: ['dist/', 'coverage/'] },
	{
		// Console output is the CLI's interface.
		files: ['src/cli/**'],
		rules: { 'no-console': 'off' }
	}
];
