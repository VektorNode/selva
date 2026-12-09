import { appendFile } from 'node:fs/promises';
import adapterNode from '@sveltejs/adapter-node';
import type { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const adapter = adapterNode({ out: 'build', precompress: true });

// Shared by vite.config.ts and vitest.config.ts so tests resolve and compile like the app.
export const kit: Parameters<typeof sveltekit>[0] = {
	preprocess: vitePreprocess(),
	compilerOptions: {
		runes: true
	},
	adapter: {
		...adapter,
		async adapt(builder) {
			await adapter.adapt(builder);
			// Adapter-node serves static files before SvelteKit's response hook.
			await appendFile(
				'build/index.js',
				`
import { server } from './server/adapter-index.js';
server.prependListener('request', (_request, response) => {
	response.setHeader('X-Content-Type-Options', 'nosniff');
});
`
			);
			await appendFile(
				'build/handler.js',
				`
import { handler as adapterHandler } from './server/handler.js';
export function handler(request, response, next) {
	response.setHeader('X-Content-Type-Options', 'nosniff');
	return adapterHandler(request, response, next);
}
`
			);
		}
	},
	csp: {
		mode: 'auto',
		directives: {
			'base-uri': ['self'],
			'object-src': ['none'],
			// Rhino3dm's Emscripten bindings generate JavaScript functions at runtime.
			// ChartOutput loads Plotly from cdn.plot.ly, pinned by an integrity hash.
			'script-src': ['self', 'unsafe-eval', 'https://cdn.plot.ly'],
			'worker-src': ['self', 'blob:']
		}
	},
	// The form-CSRF check runs in hooks.server.ts instead, which can exempt the
	// OAuth token endpoint and bearer-authenticated uploads. `*` turns this one off.
	csrf: { trustedOrigins: ['*'] }
};
