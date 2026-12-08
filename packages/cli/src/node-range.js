// Node version-range matching, used by `selva doctor` to check an installed
// runtime and by the scaffolder to refuse a too-old shell before writing files.

/**
 * Narrow `engines.node` range check — `>=X`, `^`, `~`, `||`, and bare/x-ranges.
 * Returns null when unparseable so a misread never reports a false failure.
 *
 * Mirrors `satisfiesRange` in @selvajs/server/ops. Duplicated because the CLI is
 * dependency-free by design (it scaffolds the deployment that installs the
 * runtime, so it cannot import from it).
 */
export function satisfiesNodeRange(version, range) {
	const core = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(version).trim());
	if (!core) return null;
	const v = [Number(core[1]), Number(core[2]), Number(core[3])];

	let anyParsed = false;
	for (const alt of String(range).split('||')) {
		const clauses = alt.trim().split(/\s+/).filter(Boolean);
		if (!clauses.length) continue;
		// Parse every clause before judging any: an unparseable one (a hyphen
		// range's `-`) must make the whole alternative unknown, not false.
		const parsed = clauses.map(parseClause);
		if (parsed.includes(null)) continue;
		anyParsed = true;
		if (parsed.every((c) => matches(v, c))) return true;
	}
	return anyParsed ? false : null;
}

const isWild = (s) => s == null || s === 'x' || s === '*';

function parseClause(clause) {
	const m = /^(>=|<=|>|<|\^|~|=)?\s*v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?$/.exec(clause);
	if (!m) return null;
	const t = [Number(m[2]), isWild(m[3]) ? 0 : Number(m[3]), isWild(m[4]) ? 0 : Number(m[4])];
	// How many leading parts were given: `22` is 1, `22.4` is 2, `22.4.1` is 3.
	const given = isWild(m[3]) ? 1 : isWild(m[4]) ? 2 : 3;
	return { op: m[1] ?? '=', t, given };
}

function compare(a, b) {
	for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
	return 0;
}

// The first version past a partial: `22` → 23.0.0, `22.4` → 22.5.0.
function nextAfter(t, given) {
	return given === 1 ? [t[0] + 1, 0, 0] : [t[0], t[1] + 1, 0];
}

function matches(v, { op, t, given }) {
	const cmp = compare(v, t);
	const partial = given < 3;
	if (op === '>=') return cmp >= 0;
	if (op === '<') return cmp < 0;
	// Semver reads a partial as its whole span: `<=22` admits 22.9.9, `>22` starts at 23.
	if (op === '<=') return partial ? compare(v, nextAfter(t, given)) < 0 : cmp <= 0;
	if (op === '>') return partial ? compare(v, nextAfter(t, given)) >= 0 : cmp > 0;
	if (op === '^') return cmp >= 0 && v[0] === t[0];
	if (op === '~') return cmp >= 0 && v[0] === t[0] && (given === 1 || v[1] === t[1]);
	return v[0] === t[0] && (given < 2 || v[1] === t[1]) && (given < 3 || v[2] === t[2]);
}
