#!/usr/bin/env node

// ============================================================================
// Move each package's `beta` dist-tag up to a newer stable release
// ============================================================================
//
// A stable publish moves `latest` only. Until the next beta ships, `beta` still
// names the last prerelease, which is older than the stable release just cut
// from it: installs on the Beta channel stop updating, and one switching to Beta
// is offered a downgrade. After 4.21.0 that lasted three days.
//
// So after a stable publish, `beta` moves to the stable version wherever that is
// newer. Never backwards: a stable hotfix below the current beta line leaves it.
//
// Runs under trusted publishing (OIDC), which needs npm >= 11.21.0 and "Allow npm
// dist-tag" enabled per package on npmjs.com. A refused move warns and does not
// fail the run: the release itself has landed.
//
// Dependency-free: the release job runs it with the runner's node.

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readWorkspacePackages } from './publishable-packages.mjs';

/** Orders two versions by semver precedence, prereleases included. */
export function compareVersions(a, b) {
	const split = (v) => {
		const [, core, pre] = /^([^-+]*)(?:-([^+]*))?/.exec(String(v));
		return { core: core.split('.').map(Number), pre: pre ? pre.split('.') : [] };
	};
	const [x, y] = [split(a), split(b)];
	for (let i = 0; i < 3; i++) {
		if (x.core[i] !== y.core[i]) return x.core[i] > y.core[i] ? 1 : -1;
	}
	// A release outranks its own prereleases.
	if (!x.pre.length && !y.pre.length) return 0;
	if (!x.pre.length) return 1;
	if (!y.pre.length) return -1;
	for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
		const [m, n] = [x.pre[i], y.pre[i]];
		if (m === undefined) return -1;
		if (n === undefined) return 1;
		if (m === n) continue;
		const [mn, nn] = [/^\d+$/.test(m), /^\d+$/.test(n)];
		if (mn && nn) return Number(m) > Number(n) ? 1 : -1;
		if (mn !== nn) return mn ? -1 : 1;
		return m > n ? 1 : -1;
	}
	return 0;
}

/**
 * `npm(args)` returns `{ status, stdout, stderr }`. Returns the packages whose tag
 * could not be moved.
 */
export function advanceBetaTags(packages, npm, log = console.log) {
	const refused = [];
	for (const { name, version } of packages) {
		if (version.includes('-')) continue;
		const view = npm(['view', name, 'dist-tags', '--json']);
		if (view.status !== 0) {
			log(`${name}: could not read its dist-tags, skipped.`);
			continue;
		}
		const tags = JSON.parse(view.stdout || '{}');
		// Not published yet: nothing to point at.
		if (tags.latest !== version) {
			log(`${name}: latest is ${tags.latest ?? '(none)'}, not ${version}; skipped.`);
			continue;
		}
		if (tags.beta && compareVersions(version, tags.beta) <= 0) continue;
		const add = npm(['dist-tag', 'add', `${name}@${version}`, 'beta']);
		if (add.status === 0) {
			log(`${name}: beta ${tags.beta ?? '(none)'} → ${version}`);
		} else {
			refused.push(name);
			log(`${name}: could not move beta to ${version}: ${(add.stderr || add.stdout).trim()}`);
		}
	}
	return refused;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const packages = readWorkspacePackages().filter((p) => !p.private);
	const npm = (args) => spawnSync('npm', args, { encoding: 'utf8' });
	const refused = advanceBetaTags(packages, npm);
	if (refused.length) {
		console.log(
			`::warning::beta still trails the stable release for ${refused.join(', ')}. Enable ` +
				'"Allow npm dist-tag" in each package\'s trusted publishing settings on npmjs.com, ' +
				'then re-run this job, or move the tags by hand: npm dist-tag add <pkg>@<version> beta'
		);
	}
}
