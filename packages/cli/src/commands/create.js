// Scaffolds a fresh deployment: package.json, node_modules, .env (merged from
// template + prompts), and ecosystem.config.cjs.

import { writeFileSync, existsSync, mkdirSync, readFileSync, cpSync, statSync } from 'node:fs';
import { resolve, join, basename, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { collectConfig, collectConfigFromEnv } from '../prompts.js';
import { readEnvFile, writeEnvFile, writeEnvText } from '../env.js';
import { setupUrlFor } from './setup-url.js';
import { rootKeysFor } from './init.js';
import { backupPathFor, freeBackupStamp } from './migrate.js';
import { isEmptyOrMissing, requiredNodeRange, runtimeTemplatePath } from '../paths.js';
import {
	buildDeploymentPackageJson,
	needsSupabaseProvider,
	npmDistTagVersion,
	resolveSelvaPins
} from '../deployment-package.js';
import { satisfiesNodeRange } from '../node-range.js';

export async function runCreate(argv) {
	const args = parseArgs(argv);
	if (args.help) {
		console.info(USAGE);
		return;
	}
	if (args.version) {
		console.info(cliVersion());
		return;
	}
	const { dir: rawDir, force, skipInstall, yes } = args;

	// Scaffolding under too old a Node installs and passes the health check,
	// then fails only under real traffic — npm treats an engine mismatch as a
	// warning, not an error, unless engine-strict is set, which no deployment
	// sets. Refuse now, while the operator is still choosing their environment.
	const required = requiredNodeRange();
	if (required && satisfiesNodeRange(process.versions.node, required) === false) {
		console.error(
			`${pc.red('✗')} Selva requires Node ${required}, but this shell runs ` +
				`v${process.versions.node}.\n` +
				`  A deployment scaffolded here would install and start, then fail once real\n` +
				`  requests hit newer Node APIs. Upgrade Node first (nvm, fnm, or your package\n` +
				`  manager), then re-run this command.`
		);
		process.exit(1);
	}

	const targetDir = resolve(rawDir);
	if (existsSync(targetDir) && !statSync(targetDir).isDirectory()) {
		console.error(`${pc.red('✗')} ${targetDir} is a file, not a directory.`);
		process.exit(1);
	}
	if (!isEmptyOrMissing(targetDir) && !force) {
		console.error(
			`${pc.red('✗')} ${targetDir} already exists and isn't empty. ` +
				`Pass --force to overwrite, or choose another directory.`
		);
		process.exit(1);
	}

	// An existing .env seeds the prompts and keeps its root keys: new ones would
	// leave everything the old ones encrypted or signed unreadable.
	const envPath = join(targetDir, '.env');
	const existing = readEnvFile(envPath);

	const nonInteractive = yes || envBool(process.env.CI);
	const values = nonInteractive
		? collectConfigFromEnv(process.env)
		: await collectConfig({ defaults: existing, mode: 'create' });

	const { keys, generated } = rootKeysFor(existing);
	// Settings the prompts don't cover (SMTP, limits) survive a --force re-scaffold.
	for (const [key, value] of Object.entries(existing)) {
		if (!Object.hasOwn(values, key)) values[key] = value;
	}
	Object.assign(values, keys);

	mkdirSync(targetDir, { recursive: true });
	if (existsSync(envPath)) {
		const backup = backupPathFor(envPath, freeBackupStamp([envPath]));
		writeEnvText(backup, readFileSync(envPath, 'utf8'));
		const kept = Object.keys(keys).filter((name) => !generated.includes(name));
		p.log.info(
			`Backed up the existing .env to ${backup}.` +
				(kept.length ? ` Keeping its ${kept.join(' and ')}.` : '')
		);
	}

	// The runtime's template is only on disk after npm install, but .env needs
	// none to be written. Writing it now means the keys survive a failed or
	// skipped install, and the install step below can be re-run on its own.
	writeEnvFile(envPath, '', values);
	writeGitignore(targetDir);

	const deployName = basename(targetDir);

	// Resolve the dist-tags to concrete versions before writing. A stored
	// `"latest"` re-resolves on every later `npm install`, so the deployment
	// would follow the tag instead of the version it was scaffolded against —
	// and `selva doctor` reports a floating pin as drift.
	const supabase = needsSupabaseProvider(values);
	const { pins, notes } = resolveSelvaPins(
		{},
		npmDistTagVersion,
		supabase ? ['@selvajs/supabase-provider'] : []
	);
	for (const note of notes) {
		p.log.warn(
			`Could not pin ${note.name}: ${note.reason}. Wrote "${pins[note.name]}", which follows ` +
				`the dist-tag on every install. Run \`npx selva migrate\` once online to pin it.`
		);
	}

	// package.json first: npm install needs it, and the runtime templates below
	// only exist once @selvajs/selva is installed into node_modules.
	const pkgJson = JSON.stringify(
		buildDeploymentPackageJson({ name: deployName, dependencies: pins, supabase }),
		null,
		2
	);
	writeFileSync(join(targetDir, 'package.json'), pkgJson + '\n', 'utf8');

	if (!skipInstall) {
		try {
			await runNpmInstall(targetDir);
		} catch (err) {
			p.log.warn(`.env is saved, keys included. Once npm install works:\n${finishSteps(rawDir)}`);
			throw err;
		}
	}

	const envTemplatePath = runtimeTemplatePath(targetDir, '.env.example');
	const ecosystemTemplatePath = runtimeTemplatePath(targetDir, 'ecosystem.config.cjs');
	if (!existsSync(envTemplatePath) || !existsSync(ecosystemTemplatePath)) {
		p.log.warn(
			`Couldn't read runtime templates from ${dirname(envTemplatePath)}` +
				`${skipInstall ? ' (--skip-install)' : ''}. ` +
				`.env is saved, keys included. To finish:\n${finishSteps(rawDir)}`
		);
		p.outro(`Partial scaffold at ${pc.cyan(targetDir)}.`);
		return;
	}

	writeEnvFile(envPath, readFileSync(envTemplatePath, 'utf8'), values);

	cpSync(ecosystemTemplatePath, join(targetDir, 'ecosystem.config.cjs'));

	p.outro(nextSteps({ rawDir, values, supabase }).join('\n'));
}

// Re-running create over the partial scaffold keeps its root keys, so --force loses nothing.
function finishSteps(rawDir) {
	return [
		`  cd ${shellArg(rawDir)}`,
		'  npm install',
		'  npx @selvajs/cli . --force --skip-install'
	].join('\n');
}

// Quoted for the shell the operator will paste it into.
function shellArg(arg) {
	if (/^[\w@%+=:,./~-]+$/.test(arg)) return arg;
	return process.platform === 'win32' ? `"${arg}"` : `'${arg.replaceAll("'", `'\\''`)}'`;
}

/**
 * The remaining work, in the order it has to happen.
 *
 * Ordered by dependency, not by importance: the schema has to exist before the
 * app can serve a request, and the proxy has to terminate TLS before a browser
 * will keep the session cookie. A list that mentioned them in any other order
 * would have the operator debugging a 503 or a login loop that the next step
 * was about to fix.
 */
function nextSteps({ rawDir, values, supabase }) {
	const lines = [
		pc.green('Scaffolded ' + pc.cyan(targetDirLabel(rawDir))),
		'',
		pc.bold('Next steps:')
	];
	let n = 1;

	lines.push(`  ${n++}. cd ${shellArg(rawDir)}`);

	if (supabase) {
		lines.push(
			`  ${n++}. Apply the database schema (once per Supabase project):`,
			pc.dim('       npx supabase login          # or: export SUPABASE_ACCESS_TOKEN=sbp_...'),
			pc.dim('       npx selva-supabase          # copy migrations into ./supabase'),
			pc.dim('       npx supabase link --project-ref <ref>'),
			pc.dim('       npx supabase db push --linked'),
			// `link` fails without an ACCOUNT credential, which is none of the three
			// project keys the prompts just collected — the distinction is the most
			// common first-run stall, so name it here rather than only in the docs.
			pc.dim('       (login is a Supabase account credential — not the keys in .env)')
		);
	}

	lines.push(
		`  ${n++}. npm run doctor${pc.dim('       # verify config, schema, and boot persistence')}`
	);
	lines.push(`  ${n++}. npm start${pc.dim('            # start under pm2')}`);

	if (values.ORIGIN?.startsWith('https://')) {
		lines.push(
			`  ${n++}. npx selva setup-proxy${pc.dim(' # Caddy + TLS for ' + hostOf(values.ORIGIN))}`
		);
	}

	lines.push(
		'',
		...claimAdminLines(values),
		'',
		pc.dim('`npx selva doctor --fix` repairs what it can, including pm2 boot persistence.')
	);
	return lines;
}

/**
 * A password form cannot prove the email typed into it, so it takes the token
 * in this link. Proxy sign-in proves the email, and has no form.
 */
function claimAdminLines(values) {
	if (values.SELVA_AUTH_PROVIDER === 'header') {
		return [
			`Then sign in through your proxy as ${pc.cyan(values.BOOTSTRAP_INSTANCE_ADMIN_EMAIL ?? 'the admin')} to claim admin.`
		];
	}
	const { url } = setupUrlFor(values);
	return [
		'Then open the setup link to claim admin:',
		`  ${pc.cyan(url)}`,
		pc.dim('  `npx selva setup-url` prints it again. It stops working once an admin exists.')
	];
}

function targetDirLabel(rawDir) {
	return resolve(rawDir);
}

function hostOf(origin) {
	try {
		return new URL(origin).host;
	} catch {
		return origin;
	}
}

function runNpmInstall(cwd) {
	return new Promise((resolveP, rejectP) => {
		const s = p.spinner();
		s.start('Installing dependencies (this can take a minute)');

		const tail = [];
		const remember = (line) => {
			tail.push(line);
			if (tail.length > 80) tail.shift();
		};

		const updateProgress = (line) => {
			const trimmed = line.trim();
			if (!trimmed) return;
			if (/^added \d+ packages/.test(trimmed)) {
				s.message('Finalizing installation');
				return;
			}
			const reify = trimmed.match(/^reify:([^:]+):/);
			if (reify) {
				s.message(`Installing ${pc.cyan(reify[1])}`);
				return;
			}
			if (/^npm (WARN|error|notice)/.test(trimmed)) return;
		};

		// One command string, not an args array: Node deprecates args with `shell`
		// (DEP0190), and on Windows `npm` is a .cmd that needs the shell.
		// --loglevel=info is what makes npm print the reify: lines updateProgress matches on.
		const child = spawn('npm install --loglevel=info', {
			cwd,
			stdio: ['ignore', 'pipe', 'pipe'],
			shell: true
		});

		const handleStream = (stream) => {
			let buf = '';
			stream.setEncoding('utf8');
			stream.on('data', (chunk) => {
				buf += chunk;
				const lines = buf.split('\n');
				buf = lines.pop() ?? '';
				for (const line of lines) {
					remember(line);
					updateProgress(line);
				}
			});
			stream.on('end', () => {
				if (buf) {
					remember(buf);
					updateProgress(buf);
				}
			});
		};
		handleStream(child.stdout);
		handleStream(child.stderr);

		child.on('error', (err) => {
			s.stop(pc.red('npm install could not start'));
			rejectP(err);
		});

		child.on('close', (code) => {
			if (code === 0) {
				s.stop(pc.green('Dependencies installed'));
				resolveP();
				return;
			}
			s.stop(pc.red(`npm install failed (exit ${code})`));

			// Without this the operator has to dig through ~/.npm/_logs/*-debug-0.log
			// to find out what actually went wrong.
			console.error('');
			console.error(pc.dim('── last lines of npm output ──'));
			for (const line of tail) console.error(line);
			console.error(pc.dim('──────────────────────────────'));

			// A stale npm cache resolves versions that no longer exist on the
			// registry, and the error it produces names the package rather than the
			// cache — so this is worth suggesting on any install failure.
			console.error('');
			console.error(
				pc.yellow(
					'If the output above names a version that cannot be resolved, the local\n' +
						'npm cache is stale. Clear it and retry:\n\n' +
						'  npm cache clean --force\n' +
						'  rm -rf node_modules package-lock.json\n' +
						'  npm install --prefer-online'
				)
			);

			rejectP(new Error(`npm install exited with code ${code}`));
		});
	});
}

// `npx @selvajs/cli` resolves to the `cli` bin — the scaffolder — while every
// operate command lives on the sibling `selva` bin. So `npx @selvajs/cli doctor
// --fix` lands here, where "doctor" is just a directory name and `--fix` an
// unknown flag. Name the bin split rather than letting the operator conclude
// their CLI is too old for a flag it has shipped for releases.
const OPERATE_COMMANDS = new Set([
	'doctor',
	'start',
	'stop',
	'restart',
	'logs',
	'update',
	'migrate',
	'keys',
	'init',
	'setup-proxy',
	'setup-url',
	'config',
	'entra',
	'help'
]);

const USAGE_LINE = 'Usage: npx @selvajs/cli <directory> [--force] [--skip-install] [--yes]';

const USAGE = [
	USAGE_LINE,
	'',
	'  --force          Scaffold into a non-empty directory. An existing .env is backed up',
	'                   and keeps its SELVA_HMAC_KEY and SELVA_AT_REST_KEY.',
	'  --skip-install   Write package.json and .env, skip npm install.',
	'  -y, --yes        Read the configuration from environment variables, no prompts.',
	'  -v, --version    Print the CLI version.',
	'  -h, --help       Print this help.'
].join('\n');

function cliVersion() {
	return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
}

function parseArgs(argv) {
	let dir;
	let force = false;
	let skipInstall = false;
	let yes = false;

	if (OPERATE_COMMANDS.has(argv[0])) {
		throw new Error(
			`\`${argv[0]}\` is an operate command, but \`npx @selvajs/cli\` runs the scaffolder.\n` +
				`  Run it through the deployment's own CLI instead:\n` +
				`    npx selva ${argv.join(' ')}`
		);
	}

	for (const arg of argv) {
		if (arg === '--help' || arg === '-h') return { help: true };
		if (arg === '--version' || arg === '-v') return { version: true };
		if (arg === '--force') force = true;
		else if (arg === '--skip-install') skipInstall = true;
		else if (arg === '--yes' || arg === '-y') yes = true;
		else if (arg.startsWith('-')) {
			throw new Error(`Unknown flag: ${arg}`);
		} else if (!dir) {
			dir = arg;
		} else {
			throw new Error(`Unexpected argument: ${arg}`);
		}
	}
	if (!dir) throw new Error(USAGE_LINE);
	return { dir, force, skipInstall, yes };
}

function envBool(v) {
	if (!v) return false;
	return ['1', 'true', 'yes'].includes(String(v).toLowerCase());
}

const GITIGNORE_ENTRIES = [
	'node_modules/',
	'.env',
	'.env.*',
	'.selva-data/',
	'logs/',
	'*.log',
	'*.bak'
];

// Adds what's missing rather than skipping an existing file: an older scaffold's
// .gitignore predates the `.env.<stamp>.bak` backups, which hold both root keys.
function writeGitignore(dir) {
	const path = join(dir, '.gitignore');
	const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
	const present = new Set(current.split(/\r?\n/).map((line) => line.trim()));
	const missing = GITIGNORE_ENTRIES.filter((entry) => !present.has(entry));
	if (missing.length === 0) return;
	const lead = current === '' || current.endsWith('\n') ? current : current + '\n';
	writeFileSync(path, lead + missing.join('\n') + '\n', 'utf8');
}
