// `pnpm sandbox <provider> --docker`: a deployment as an operator gets it. This tree's packages
// go to a throwaway npm registry, the real CLI installs them into a Linux container, and the
// app runs under pm2 behind Caddy. `publish` offers the current tree as a self-update.

import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { renderCaddyfile } from '../../../packages/cli/src/caddyfile.js';
import { readWorkspacePackages } from '../../release/publishable-packages.mjs';
import { loadCompany, personaCaddyLines, personaPickerHtml } from './company.mjs';
import { printWelcome } from './dev.mjs';
import {
	DOCKER_PORT,
	FAKE_ENTRA_PORT,
	LOCAL_COMPUTE_PORT,
	SUPABASE_PORT,
	appEnv,
	mixLabel,
	parseEnv,
	parseMix,
	rootDir,
	usesSupabase
} from './mix.mjs';
import { seedCompany } from './seed.mjs';
import {
	answers,
	buildEntraTesting,
	ensureCompute,
	fail,
	localComputeKey,
	run,
	startSupabase,
	waitFor
} from './services.mjs';

const stageDir = path.join(rootDir, '.selva-data', 'sandbox-docker');
const statePath = path.join(stageDir, 'state.json');

const REGISTRY_PORT = Number(process.env.SELVA_SANDBOX_REGISTRY_PORT ?? 4873);
const NETWORK = 'selva-sandbox';
const REGISTRY = 'selva-sandbox-registry';
const HOST = 'selva-sandbox-host';
const DEPLOY_DIR = '/srv/selva';
const PICKER_DIR = '/home/node/sandbox';
// Unprivileged inside the container, so Caddy runs as the same user as pm2.
const PROXY_INNER_PORT = 8080;

// Every publish and dist-tag names this registry on the command line. The packages carry real
// names: falling back to npm's default would put a sandbox build on npmjs.org.
const REGISTRY_URL = `http://localhost:${REGISTRY_PORT}/`;
const REGISTRY_URL_IN_NETWORK = `http://${REGISTRY}:4873/`;

// ============================================================================
// Pure parts
// ============================================================================

/**
 * The nth sandbox version of a tree version. Always a prerelease that sorts after the one
 * before it, and reads as staged wherever a version is shown.
 */
export function stageVersion(base, round) {
	return base.includes('-') ? `${base}.stage.${round}` : `${base}-stage.${round}`;
}

/**
 * The production Caddyfile, served over plain HTTP on a port.
 *
 * `personaLines` fill the header-auth slot the way oauth2-proxy would. Each of `forwardPorts`
 * answers on the container's own loopback with the host's port, so one URL (Supabase, the fake
 * Entra) works for the app in the container and the browser outside it: a token's issuer has to
 * match from both.
 */
export function stageCaddyfile({ personaLines, forwardPorts = [] } = {}) {
	// Plain HTTP never asks ACME for a certificate; `.invalid` is reserved, so nothing is mailed.
	let text = renderCaddyfile({ domain: `:${PROXY_INNER_PORT}`, acmeEmail: 'stage@selva.invalid' });

	if (personaLines) {
		const slot = /\t# === HEADER AUTH SLOT ===\n\t#[^\n]*\n/;
		// A renamed slot would otherwise serve the app with no identity at all.
		if (!slot.test(text)) throw new Error('The Caddyfile no longer has a header-auth slot.');
		text = text.replace(slot, personaLines.map((l) => `\t${l}\n`).join(''));
	}

	for (const port of forwardPorts) {
		text += `\n:${port} {\n\tbind 127.0.0.1\n\treverse_proxy host.docker.internal:${port}\n}\n`;
	}
	return text;
}

/**
 * What a deployment installs, and the workspace packages those need at install time. `bump`
 * marks the ones the updater moves.
 */
export function packagesToPublish(supabase, workspace) {
	const roots = ['@selvajs/cli', '@selvajs/selva'];
	if (supabase) roots.push('@selvajs/supabase-provider');

	const byName = new Map(workspace.map((p) => [p.name, p]));
	const seen = new Map();
	const visit = (name) => {
		const pkg = byName.get(name);
		if (!pkg || seen.has(name)) return;
		seen.set(name, { ...pkg, bump: roots.includes(name) });
		for (const dep of Object.keys(pkg.dependencies)) visit(dep);
	};
	roots.forEach(visit);
	return [...seen.values()];
}

// ============================================================================
// Processes
// ============================================================================

function docker(args, options) {
	return run('docker', args, options);
}

/** Runs and reports success, for probes and cleanup that may find nothing. */
function dockerOk(args) {
	return spawnSync('docker', args, { stdio: 'ignore' }).status === 0;
}

/** A script inside the host, as the deployment's user. */
function inHost(script, { env = {}, cwd = DEPLOY_DIR, ...options } = {}) {
	const envArgs = Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
	return docker(['exec', ...envArgs, '-w', cwd, HOST, 'bash', '-c', script], options);
}

// ============================================================================
// State
// ============================================================================

function readState() {
	if (!fs.existsSync(statePath)) return null;
	return JSON.parse(fs.readFileSync(statePath, 'utf8'));
}

function requireState() {
	const state = readState();
	if (!state || !dockerOk(['inspect', HOST])) {
		fail('No docker sandbox. Start one with: pnpm sandbox <provider> --docker');
	}
	return state;
}

function writeState(state) {
	fs.writeFileSync(statePath, JSON.stringify(state, null, '\t') + '\n');
}

// ============================================================================
// Registry
// ============================================================================

const VERDACCIO_CONFIG = `storage: /verdaccio/storage/data
auth:
  htpasswd:
    file: /verdaccio/storage/htpasswd
uplinks:
  npmjs:
    url: https://registry.npmjs.org/
packages:
  # No uplink: a sandbox deployment must never resolve a Selva package from npm.
  '@selvajs/*':
    access: $all
    publish: $authenticated
  '**':
    access: $all
    proxy: npmjs
max_body_size: 200mb
log: { type: stdout, format: pretty, level: warn }
`;

async function startRegistry() {
	const configPath = path.join(stageDir, 'verdaccio.yaml');
	fs.writeFileSync(configPath, VERDACCIO_CONFIG);
	docker(
		[
			'run',
			'-d',
			'--name',
			REGISTRY,
			'--network',
			NETWORK,
			'-p',
			`127.0.0.1:${REGISTRY_PORT}:4873`,
			'-v',
			`${configPath}:/verdaccio/conf/config.yaml:ro`,
			'verdaccio/verdaccio:6'
		],
		{ quiet: true }
	);
	await waitFor('The registry', () => answers(`${REGISTRY_URL}-/ping`), 90);

	const response = await fetch(`${REGISTRY_URL}-/user/org.couchdb.user:stage`, {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ name: 'stage', password: randomUUID() })
	});
	const { token } = await response.json();
	if (!token) fail('The registry did not issue a publish token.');
	fs.writeFileSync(
		path.join(stageDir, 'npmrc'),
		`//localhost:${REGISTRY_PORT}/:_authToken=${token}\n`
	);
}

async function isPublished(name, version) {
	const url = `${REGISTRY_URL}${name.replaceAll('/', '%2F')}/${version}`;
	// The synchronous publishes block the event loop, so fetch has not seen the registry close
	// its idle socket and fails once on reusing it.
	const response = await fetch(url).catch(() => fetch(url));
	return response.ok;
}

function npmToRegistry(args) {
	run('npm', [...args, '--registry', REGISTRY_URL, '--userconfig', 'npmrc', '--loglevel=error'], {
		cwd: stageDir,
		quiet: true
	});
}

function pack(pkg) {
	const packs = path.relative(pkg.dir, path.join(stageDir, 'packs'));
	const out = run('pnpm', ['pack', '--pack-destination', packs], { cwd: pkg.dir, quiet: true });
	return path.basename(out.trim().split('\n').pop().trim());
}

/** Publishes the tree as round `round`. Returns the version of `@selvajs/selva`. */
async function publishRound(supabase, round, { broken = false } = {}) {
	fs.mkdirSync(path.join(stageDir, 'packs'), { recursive: true });
	let selvaVersion;

	for (const pkg of packagesToPublish(supabase, readWorkspacePackages())) {
		if (!pkg.bump) {
			if (await isPublished(pkg.name, pkg.version)) continue;
			npmToRegistry(['publish', `./packs/${pack(pkg)}`, '--tag', 'latest']);
			console.info(`  ${pkg.name}@${pkg.version}`);
			continue;
		}

		// The version is rewritten inside the unpacked tarball, never in the tree.
		const tarball = pack(pkg);
		const unpacked = path.join(stageDir, 'publish', pkg.name.split('/')[1]);
		fs.rmSync(unpacked, { recursive: true, force: true });
		fs.mkdirSync(unpacked, { recursive: true });
		// Relative paths: GNU tar reads `C:\...` as a remote host.
		run('tar', ['-xzf', tarball, '-C', `../publish/${path.basename(unpacked)}`], {
			cwd: path.join(stageDir, 'packs'),
			quiet: true
		});

		const manifestPath = path.join(unpacked, 'package', 'package.json');
		const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
		manifest.version = stageVersion(pkg.version, round);
		fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, '\t') + '\n');

		if (pkg.name === '@selvajs/selva') {
			selvaVersion = manifest.version;
			if (broken) {
				const entry = path.join(unpacked, 'package', 'build', 'index.js');
				fs.writeFileSync(entry, `process.exit(1);\n${fs.readFileSync(entry, 'utf8')}`);
			}
		}

		const folder = `./publish/${pkg.name.split('/')[1]}/package`;
		npmToRegistry(['publish', folder, '--ignore-scripts', '--tag', 'latest']);
		// Both channels follow the sandbox line, so switching channel in the admin page still
		// lands on a sandbox build.
		npmToRegistry(['dist-tag', 'add', `${pkg.name}@${manifest.version}`, 'beta']);
		console.info(`  ${pkg.name}@${manifest.version}${broken ? '  (will not boot)' : ''}`);
	}

	fs.rmSync(path.join(stageDir, 'publish'), { recursive: true, force: true });
	fs.rmSync(path.join(stageDir, 'packs'), { recursive: true, force: true });
	return selvaVersion;
}

function build(supabase) {
	const filters = packagesToPublish(supabase, readWorkspacePackages())
		.filter((pkg) => pkg.bump)
		.map((pkg) => `--filter=${pkg.name}`);
	console.info('→ Building…');
	run('pnpm', ['build', ...filters], { cwd: rootDir });
}

// ============================================================================
// Host
// ============================================================================

const HOST_DOCKERFILE = `FROM node:24-bookworm
COPY --from=caddy:2 /usr/bin/caddy /usr/bin/caddy
RUN install -d -o node -g node ${DEPLOY_DIR} /var/log/caddy ${PICKER_DIR}
USER node
WORKDIR ${DEPLOY_DIR}
`;

function startHost() {
	docker(['build', '-q', '-t', HOST, '-'], { input: HOST_DOCKERFILE, quiet: true });
	docker(
		[
			'run',
			'-d',
			// pm2 daemonizes and the update runner orphans itself: something has to reap.
			'--init',
			'--name',
			HOST,
			'--network',
			NETWORK,
			'--add-host',
			'host.docker.internal:host-gateway',
			'-p',
			`127.0.0.1:${DOCKER_PORT}:${PROXY_INNER_PORT}`,
			HOST,
			'sleep',
			'infinity'
		],
		{ quiet: true }
	);
}

function writeCaddyfile(state) {
	const mix = state.mix;
	const company = loadCompany();
	const forwardPorts = [];
	if (usesSupabase(mix)) forwardPorts.push(SUPABASE_PORT);
	if (mix.auth === 'entra') forwardPorts.push(FAKE_ENTRA_PORT);
	let personaLines;
	if (mix.auth === 'header') {
		personaLines = personaCaddyLines(company, { pickerRoot: PICKER_DIR });
		const picker = path.join(stageDir, 'persona.html');
		fs.writeFileSync(picker, personaPickerHtml(company));
		docker(['cp', picker, `${HOST}:${PICKER_DIR}/persona.html`], { quiet: true });
	}
	const local = path.join(stageDir, 'Caddyfile');
	fs.writeFileSync(local, stageCaddyfile({ personaLines, forwardPorts }));
	docker(['cp', local, `${HOST}:/home/node/Caddyfile`], { quiet: true });
}

function caddy(verb) {
	return ['bash', '-c', `caddy ${verb} --config /home/node/Caddyfile --adapter caddyfile`];
}

/** Appends keys to the deployment's .env; a key already there is overwritten. */
function setDeployEnv(values, note) {
	const current = inHost('cat .env', { quiet: true });
	const kept = current
		.split('\n')
		.filter((line) => !Object.keys(values).some((key) => line.startsWith(`${key}=`)));
	const added = Object.entries(values).map(([key, value]) => `${key}=${value}`);
	docker(['exec', '-i', HOST, 'sh', '-c', `cat > ${DEPLOY_DIR}/.env`], {
		input: `${kept.join('\n').trimEnd()}\n\n# ${note}\n${added.join('\n')}\n`,
		quiet: true
	});
}

/** Scaffolds with the published CLI, exactly as `npx @selvajs/cli <dir>` on a server. */
function scaffold(state) {
	const env = appEnv(state.mix, `http://localhost:${DOCKER_PORT}`);
	console.info('→ Scaffolding with the published CLI…');
	inHost(`npm config set registry ${REGISTRY_URL_IN_NETWORK} && npx --yes @selvajs/cli@latest .`, {
		env: { CI: '1', ...env }
	});

	// What the scaffold doesn't ask for. NPM_CONFIG_REGISTRY points the update check at the
	// sandbox registry; npm reads the same variable for the install.
	const written = parseEnv(inHost('cat .env', { quiet: true }));
	const extra = {
		NPM_CONFIG_REGISTRY: REGISTRY_URL_IN_NETWORK,
		ADDRESS_HEADER: 'X-Forwarded-For',
		XFF_DEPTH: '1',
		...Object.fromEntries(Object.entries(env).filter(([key]) => !(key in written)))
	};
	setDeployEnv(extra, 'Added by pnpm sandbox');
}

async function startApp() {
	console.info('→ Starting under pm2…');
	inHost('npm start', { quiet: true });
	// Asked inside the container, past the proxy: in header mode a request through Caddy
	// carries a persona and would claim admin.
	await waitFor(
		'The app',
		() =>
			dockerOk([
				'exec',
				HOST,
				'curl',
				'-fsS',
				'-o',
				'/dev/null',
				'http://127.0.0.1:3000/api/health'
			]),
		90
	);
}

/** The fake tenant on the host, detached so it outlives this command. `down` stops it. */
function startFakeEntraDetached(state) {
	buildEntraTesting();
	const log = fs.openSync(path.join(stageDir, 'fake-entra.log'), 'a');
	const child = spawn(
		process.execPath,
		[path.join(rootDir, 'scripts', 'develop', 'sandbox', 'fake-entra.mjs')],
		{
			cwd: rootDir,
			detached: true,
			stdio: ['ignore', log, log]
		}
	);
	child.unref();
	state.fakeEntraPid = child.pid;
}

function stopFakeEntra(state) {
	if (!state?.fakeEntraPid) return;
	try {
		process.kill(state.fakeEntraPid);
	} catch {
		// Already gone.
	}
}

// ============================================================================
// Commands
// ============================================================================

export function down({ quiet = false } = {}) {
	stopFakeEntra(readState());
	for (const name of [HOST, REGISTRY]) dockerOk(['rm', '-f', name]);
	dockerOk(['network', 'rm', NETWORK]);
	fs.rmSync(stageDir, { recursive: true, force: true });
	if (!quiet) console.info('Docker sandbox removed.');
}

export async function up(mix, { empty = false, noBuild = false } = {}) {
	if (!dockerOk(['version'])) fail('Docker is not running.');
	down({ quiet: true });
	fs.mkdirSync(stageDir, { recursive: true });

	const supabase = usesSupabase(mix);
	if (!noBuild) build(supabase);
	if (supabase) startSupabase();

	const state = { mix, round: 1 };
	if (mix.auth === 'entra') startFakeEntraDetached(state);

	console.info('→ Starting the registry and publishing this tree…');
	docker(['network', 'create', NETWORK], { quiet: true });
	await startRegistry();
	const version = await publishRound(supabase, state.round);
	writeState(state);

	console.info('→ Starting the host…');
	startHost();
	writeCaddyfile(state);
	docker(['exec', '-d', HOST, ...caddy('run')], { quiet: true });

	scaffold(state);
	await startApp();
	if (!empty) await seed(state);

	console.info(`\nSelva ${version} (${mixLabel(mix)}) runs under pm2 behind Caddy.`);
	printWelcome(mix, `http://localhost:${DOCKER_PORT}`, { docker: true });
	console.info(`  pnpm sandbox publish     this tree as the next version; update at /admin/system
  pnpm sandbox logs        update log, pm2 and app output
  pnpm sandbox sh          a shell in the deployment (npx selva update, doctor, pm2 ls)
  pnpm sandbox down        remove everything
`);
}

async function seed(state) {
	await ensureCompute();
	const deployEnv = parseEnv(inHost('cat .env', { quiet: true }));
	const summary = await seedCompany({
		appUrl: `http://localhost:${DOCKER_PORT}`,
		mix: state.mix,
		hmacKey: deployEnv.SELVA_HMAC_KEY,
		computeUrl: `http://host.docker.internal:${LOCAL_COMPUTE_PORT}`,
		computeKey: localComputeKey()
	});
	console.info(`  ${JSON.stringify(summary)}`);
}

export async function publish({ broken = false, noBuild = false } = {}) {
	const state = requireState();
	const supabase = usesSupabase(state.mix);
	if (!noBuild) build(supabase);

	state.round += 1;
	console.info('→ Publishing this tree…');
	const version = await publishRound(supabase, state.round, { broken });
	writeState(state);

	console.info(`\n${version} is in the registry. Update to it:`);
	console.info(`  in the browser   http://localhost:${DOCKER_PORT}/admin/system`);
	console.info('  on the server    pnpm sandbox sh, then: npx selva update');
	if (broken) console.info('This build exits at boot: the updater should roll back.');
}

/**
 * The move a customer makes from header auth to Entra, on this deployment: stop, import the
 * allowlist, switch the provider, start against the fake tenant. Same people, same data.
 */
export async function migrateToEntra() {
	const state = requireState();
	if (state.mix.auth !== 'header' || state.mix.tenancy !== 'single' || state.mix.data !== 'local') {
		fail('migrate entra starts from a single-tenant header sandbox: pnpm sandbox header --docker');
	}
	const next = parseMix('entra');
	const entraEnv = appEnv(next, `http://localhost:${DOCKER_PORT}`);
	const entraKeys = Object.fromEntries(
		Object.entries(entraEnv).filter(([key]) => key.startsWith('ENTRA_'))
	);

	console.info('→ Stopping the app…');
	inHost('npx selva stop', { quiet: true });
	// The import writes entra-links.json for this tenant, so its id goes in first.
	setDeployEnv(
		{ ENTRA_TENANT_ID: entraKeys.ENTRA_TENANT_ID },
		'Added by pnpm sandbox migrate entra'
	);
	console.info('→ selva entra import-header-auth');
	inHost('npx selva entra import-header-auth');
	setDeployEnv(
		{ ...entraKeys, SELVA_AUTH_PROVIDER: 'entra' },
		'Switched by pnpm sandbox migrate entra'
	);

	state.mix = next;
	startFakeEntraDetached(state);
	writeState(state);
	writeCaddyfile(state);
	docker(['exec', HOST, ...caddy('reload')], { quiet: true });
	inHost('npx selva start', { quiet: true });
	await startApp();
	console.info(
		'\nNow on Entra. Everyone signs in through the fake tenant and lands on their old account.'
	);
	printWelcome(next, `http://localhost:${DOCKER_PORT}`, { docker: true });
}

export function logs() {
	requireState();
	// -F: the update log does not exist until the first update.
	spawnSync(
		'docker',
		[
			'exec',
			HOST,
			'bash',
			'-c',
			`tail -n 20 -F ${DEPLOY_DIR}/selva-update.log ~/.pm2/pm2.log ~/.pm2/logs/*.log 2>/dev/null`
		],
		{ stdio: 'inherit' }
	);
}

export function shell() {
	requireState();
	spawnSync('docker', ['exec', '-it', HOST, 'bash'], { stdio: 'inherit' });
}

export function status() {
	const state = readState();
	if (!state || !dockerOk(['inspect', HOST])) return null;
	return { mix: mixLabel(state.mix), url: `http://localhost:${DOCKER_PORT}`, round: state.round };
}
