// Run: node --test scripts/release/advance-beta-tags.test.mjs
//
// After 4.21.0 shipped, `beta` named 4.21.0-beta.31 for three days: Beta installs
// stopped updating, and switching to Beta offered a downgrade.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceBetaTags, compareVersions } from './advance-beta-tags.mjs';

/** A registry stand-in: `tags` per package, recording every dist-tag move. */
function registry(tags, { refuse = [] } = {}) {
	const moves = [];
	const npm = ([cmd, ...args]) => {
		if (cmd === 'view') return { status: 0, stdout: JSON.stringify(tags[args[0]] ?? {}) };
		const [spec] = args.slice(1);
		const name = spec.slice(0, spec.lastIndexOf('@'));
		if (refuse.includes(name))
			return { status: 1, stdout: '', stderr: 'E403 cannot manage dist-tags' };
		moves.push(`${spec} ${args[2]}`);
		return { status: 0, stdout: '', stderr: '' };
	};
	return { npm, moves };
}

const quiet = () => {};

test('moves beta up to the stable release cut from it', () => {
	const { npm, moves } = registry({
		'@selvajs/selva': { latest: '4.21.0', beta: '4.21.0-beta.31' }
	});
	advanceBetaTags([{ name: '@selvajs/selva', version: '4.21.0' }], npm, quiet);
	assert.deepEqual(moves, ['@selvajs/selva@4.21.0 beta']);
});

test('leaves beta alone when it is already ahead of a stable hotfix', () => {
	const { npm, moves } = registry({
		'@selvajs/selva': { latest: '4.21.4', beta: '4.22.0-beta.3' }
	});
	advanceBetaTags([{ name: '@selvajs/selva', version: '4.21.4' }], npm, quiet);
	assert.deepEqual(moves, []);
});

test('gives a package with no beta tag one', () => {
	const { npm, moves } = registry({ '@selvajs/compute': { latest: '5.0.1' } });
	advanceBetaTags([{ name: '@selvajs/compute', version: '5.0.1' }], npm, quiet);
	assert.deepEqual(moves, ['@selvajs/compute@5.0.1 beta']);
});

test('skips prereleases and versions npm does not list as latest yet', () => {
	const { npm, moves } = registry({
		'@selvajs/selva': { latest: '4.21.3', beta: '4.21.0-beta.31' },
		'@selvajs/cli': { latest: '4.21.3', beta: '4.22.0-beta.0' }
	});
	advanceBetaTags(
		[
			{ name: '@selvajs/selva', version: '4.22.0' },
			{ name: '@selvajs/cli', version: '4.22.0-beta.1' }
		],
		npm,
		quiet
	);
	assert.deepEqual(moves, []);
});

test('reports a refused move instead of failing', () => {
	const { npm } = registry(
		{ '@selvajs/selva': { latest: '4.21.0', beta: '4.21.0-beta.31' } },
		{ refuse: ['@selvajs/selva'] }
	);
	assert.deepEqual(advanceBetaTags([{ name: '@selvajs/selva', version: '4.21.0' }], npm, quiet), [
		'@selvajs/selva'
	]);
});

test('orders a release above its own prereleases', () => {
	assert.equal(compareVersions('4.21.0', '4.21.0-beta.31'), 1);
	assert.equal(compareVersions('4.21.0-beta.10', '4.21.0-beta.9'), 1);
	assert.equal(compareVersions('4.21.4', '4.22.0-beta.3'), -1);
	assert.equal(compareVersions('4.22.0', '4.22.0'), 0);
});
