#!/usr/bin/env node

// The one way to run Selva locally on throwaway data. scripts/develop/LOCAL.md has the guide.

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PROVIDERS, dataDir, mixLabel, parseMix, rootDir } from './mix.mjs';
import {
	computeAnswers,
	computeUrl,
	fail,
	readMarker,
	resetSupabase,
	stopSupabase
} from './services.mjs';

const USAGE = `Usage:
  pnpm sandbox <provider> [--docker] [--tenancy single|multi] [--empty]
                          [--data local|supabase] [--storage local|supabase] [--no-build]
      <provider> = ${PROVIDERS.join(' | ')}
  pnpm sandbox reset <provider> [same flags]   delete that sandbox's data, then start it
  pnpm sandbox status                          what exists and what runs
  pnpm sandbox down                            stop the docker sandbox, fake Entra and Supabase

  --docker only:
  pnpm sandbox publish [--broken] [--no-build] offer this tree as a self-update
  pnpm sandbox migrate entra                   move a header sandbox to Entra, as a customer would
  pnpm sandbox logs | sh`;

function mixFrom(argv) {
	try {
		return parseMix(argv[0], argv.slice(1));
	} catch (err) {
		fail(`${err.message}\n\n${USAGE}`);
	}
}

async function startSandbox(argv) {
	const mix = mixFrom(argv);
	const opts = { empty: argv.includes('--empty'), noBuild: argv.includes('--no-build') };
	if (argv.includes('--docker')) {
		const { up } = await import('./docker.mjs');
		return up(mix, opts);
	}
	const { dev } = await import('./dev.mjs');
	return dev(mix, opts);
}

async function reset(argv) {
	const mix = mixFrom(argv);
	fs.rmSync(dataDir(mix), { recursive: true, force: true });
	if (mix.auth === 'supabase' || mix.data === 'supabase') resetSupabase();
	console.info(`→ ${mixLabel(mix)} reset.`);
	return startSandbox(argv);
}

async function status() {
	const { status: dockerStatus } = await import('./docker.mjs');
	const lines = [];
	for (const name of fs.existsSync(`${rootDir}/.selva-data`)
		? fs.readdirSync(`${rootDir}/.selva-data`)
		: []) {
		if (!name.startsWith('sandbox-') || name === 'sandbox-docker' || name === 'sandbox-snapshots')
			continue;
		const marker = readMarker(`${rootDir}/.selva-data/${name}`);
		lines.push(
			`  ${name.slice('sandbox-'.length).padEnd(28)} ${marker ? `seeded ${marker.seededAt}` : 'not seeded'}`
		);
	}
	console.info(
		lines.length
			? `Dev sandboxes (data kept between runs):\n${lines.join('\n')}`
			: 'No dev sandboxes.'
	);
	const docker = dockerStatus();
	console.info(
		docker
			? `Docker sandbox: ${docker.mix} on ${docker.url}, round ${docker.round}`
			: 'No docker sandbox.'
	);
	console.info(`Compute (${computeUrl}): ${(await computeAnswers()) ? 'up' : 'down'}`);
}

async function main([command, ...argv]) {
	if (PROVIDERS.includes(command)) return startSandbox([command, ...argv]);
	if (command === 'reset') return reset(argv);
	if (command === 'status') return status();
	const docker = await import('./docker.mjs');
	if (command === 'down') {
		docker.down();
		stopSupabase();
		return console.info(
			'Compute keeps running; its children exit when idle. Stop it with: pnpm compute:local down'
		);
	}
	if (command === 'publish') {
		return docker.publish({
			broken: argv.includes('--broken'),
			noBuild: argv.includes('--no-build')
		});
	}
	if (command === 'migrate' && argv[0] === 'entra') return docker.migrateToEntra();
	if (command === 'logs') return docker.logs();
	if (command === 'sh') return docker.shell();
	fail(USAGE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await main(process.argv.slice(2));
}
