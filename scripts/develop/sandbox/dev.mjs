// `pnpm sandbox <provider>`: the Vite dev server with hot reload on throwaway data, filled with
// the sandbox company. The browser always opens APP_PORT: under header Caddy takes it and Vite
// moves one port up, so the proxy can sign every request in.

import fs from 'node:fs';
import path from 'node:path';
import {
	loadCompany,
	person,
	personaCaddyLines,
	personaPickerHtml,
	selvaEmail
} from './company.mjs';
import {
	APP_PORT,
	FAKE_ENTRA_PORT,
	SANDBOX_KEYS,
	appEnv,
	dataDir,
	fakeEntraOrigin,
	mixArgs,
	mixLabel,
	rootDir,
	usesSupabase
} from './mix.mjs';
import { seedCompany } from './seed.mjs';
import {
	answers,
	assertPortFree,
	buildEntraTesting,
	computeUrl,
	ensureCompute,
	fail,
	has,
	localComputeKey,
	readMarker,
	restoreSnapshot,
	saveSnapshot,
	start,
	startSupabase,
	waitFor,
	writeMarker
} from './services.mjs';

const workDir = path.join(rootDir, '.selva-data', 'sandbox');

export async function dev(mix, { empty = false } = {}) {
	const url = `http://localhost:${APP_PORT}`;
	const viaCaddy = mix.auth === 'header';
	const vitePort = viaCaddy ? APP_PORT + 1 : APP_PORT;
	const dir = dataDir(mix);

	// Before anything is spawned: a failure here should leave nothing running.
	await assertPortFree(APP_PORT, 'app');
	if (viaCaddy) await assertPortFree(vitePort, 'vite');
	if (mix.auth === 'entra') await assertPortFree(FAKE_ENTRA_PORT, 'fake Entra');
	if (viaCaddy && !has('caddy')) {
		fail('Header auth needs Caddy on PATH to sign requests in: winget install CaddyServer.Caddy');
	}

	const restored = !readMarker(dir) && !empty && mix.data === 'local' && restoreSnapshot(mix, dir);
	if (restored) console.info('→ Restored the seeded company from its snapshot.');

	const children = [];
	const stopAll = (code = 0) => {
		for (const child of children) if (!child.killed) child.kill();
		process.exit(code);
	};
	process.on('SIGINT', () => stopAll(0));
	process.on('SIGTERM', () => stopAll(0));

	if (usesSupabase(mix)) startSupabase();
	if (mix.auth === 'entra') {
		buildEntraTesting();
		const { startFakeEntra } = await import('./fake-entra.mjs');
		await startFakeEntra();
		console.info(`→ Fake Entra tenant on ${fakeEntraOrigin}`);
	}
	if (viaCaddy) children.push(startCaddy(vitePort));

	console.info(
		`→ ${mixLabel(mix)}: auth ${mix.auth}, data ${mix.data}, storage ${mix.storage}, ${mix.tenancy}-tenant`
	);
	const vite = start(
		'pnpm',
		[
			'--filter',
			'@selvajs/selva',
			'exec',
			'vite',
			'dev',
			'--port',
			String(vitePort),
			'--strictPort'
		],
		{
			cwd: rootDir,
			env: {
				...process.env,
				...appEnv(mix, url),
				// Absolute: Vite runs from packages/selva, and a relative path would land there.
				DATA_PATH: dir,
				// vite.config.ts skips packages/selva/.env: a personal setup must not leak in.
				SELVA_SANDBOX: '1'
			}
		}
	);
	children.push(vite);
	vite.on('exit', (code) => stopAll(code ?? 0));

	// Vite answers its first request only after compiling the app.
	await waitFor('The app', () => answers(`http://localhost:${vitePort}/api/health`), 180);

	if (!empty && !readMarker(dir)) {
		await ensureCompute();
		try {
			const summary = await seedCompany({
				appUrl: url,
				mix,
				hmacKey: SANDBOX_KEYS.SELVA_HMAC_KEY,
				computeUrl,
				computeKey: localComputeKey()
			});
			writeMarker(dir, summary);
			if (mix.data === 'local') saveSnapshot(mix, dir);
		} catch (err) {
			console.error(
				`\nSeeding failed: ${err.message}\nStart over with: pnpm sandbox reset ${mixArgs(mix)}\n`
			);
		}
	}
	printWelcome(mix, url);
}

function startCaddy(vitePort) {
	const company = loadCompany();
	fs.mkdirSync(workDir, { recursive: true });
	fs.writeFileSync(path.join(workDir, 'persona.html'), personaPickerHtml(company));
	const caddyfile = path.join(workDir, 'Caddyfile');
	// Forward slashes: Caddy reads a Windows backslash as an escape.
	const pickerRoot = workDir.replaceAll('\\', '/');
	const lines = personaCaddyLines(company, { pickerRoot: `"${pickerRoot}"` });
	fs.writeFileSync(
		caddyfile,
		[
			'{',
			'\tadmin off',
			'}',
			`:${APP_PORT} {`,
			...lines.map((l) => `\t${l}`),
			// localhost, not 127.0.0.1: on Windows Vite binds ::1 only.
			`\treverse_proxy localhost:${vitePort}`,
			'}',
			''
		].join('\n')
	);
	return start('caddy', ['run', '--config', caddyfile, '--adapter', 'caddyfile']);
}

/** `docker`: the deployment keeps its data in the container, and `down` stops it, not Ctrl+C. */
export function printWelcome(mix, url, { docker = false } = {}) {
	const company = loadCompany();
	const admin = person(company, company.orgs[0].owner);
	const lines = [`\nSandbox ${mixLabel(mix)} is running: ${url}\n`];
	if (mix.auth === 'header') {
		lines.push(`  You are ${admin.name}. Be someone else: ${url}/_sandbox/persona`);
	} else if (mix.auth === 'entra') {
		lines.push(
			`  Sign in with Microsoft: the fake tenant lists all ${company.people.length} people.`
		);
		lines.push('  Sign out to switch person.');
	} else {
		lines.push(
			`  Sign in as anyone in scripts/develop/sandbox/company.json, password ${company.password}`
		);
		lines.push(`  Admin: ${selvaEmail(company, mix.auth, admin)}`);
	}
	if (docker) {
		lines.push(`  Compute: ${computeUrl}`);
		lines.push(`  pnpm sandbox ${mixArgs(mix)} --docker starts over.\n`);
	} else {
		lines.push(`  Compute: ${computeUrl}   Data: ${path.relative(rootDir, dataDir(mix))}`);
		lines.push(`  Ctrl+C stops it. pnpm sandbox reset ${mixArgs(mix)} starts over.\n`);
	}
	console.info(lines.join('\n'));
}
