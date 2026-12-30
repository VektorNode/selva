import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// A real Node process: whether it exits is the behaviour under test, and a listener registered
// inside the Vitest worker would compete with Vitest's own.
const MODULE_URL = new URL('../processErrors.ts', import.meta.url).href;

const REPORT = `report: (origin, error) => console.log(origin + ':' + error.message)`;

function run(sink: string, body: string): Promise<{ code: number | null; stdout: string }> {
	const script = `
		import { installProcessErrorHooks } from ${JSON.stringify(MODULE_URL)};
		installProcessErrorHooks({ ${sink} });
		// Stands in for the listening server, which keeps the process alive.
		setInterval(() => {}, 1000);
		${body}
	`;
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
			timeout: 10_000
		});
		let stdout = '';
		child.stdout.on('data', (chunk) => (stdout += chunk));
		child.on('error', reject);
		child.on('close', (code) => resolve({ code, stdout }));
	});
}

const THROW = `setTimeout(() => { throw new Error('boom'); }, 0);`;

describe('installProcessErrorHooks', () => {
	it('exits with 1 after an uncaught exception, once the report is flushed', async () => {
		const { code, stdout } = await run(
			`${REPORT}, flush: async () => { await new Promise((r) => setTimeout(r, 50)); console.log('flushed'); }`,
			THROW
		);
		expect(stdout.trim().split(/\r?\n/)).toEqual(['uncaughtException:boom', 'flushed']);
		expect(code).toBe(1);
	});

	it.each([
		['never settles', `${REPORT}, flush: () => new Promise(() => {})`],
		['throws', `report: () => { throw new Error('reporter down'); }, flush: async () => {}`]
	])('still exits with 1 when reporting %s', async (_name, sink) => {
		expect((await run(sink, THROW)).code).toBe(1);
	});

	it('reports an unhandled rejection and keeps running', async () => {
		const { code, stdout } = await run(
			`${REPORT}, flush: async () => {}`,
			`Promise.reject(new Error('missed')); setTimeout(() => { console.log('alive'); process.exit(0); }, 200);`
		);
		expect(stdout.trim().split(/\r?\n/)).toEqual(['unhandledRejection:missed', 'alive']);
		expect(code).toBe(0);
	});
});
