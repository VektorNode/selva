import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
	entraDirectory,
	groupMembers,
	loadCompany,
	orgRoleOf,
	personaCaddyLines,
	selvaEmail,
	signInName
} from './company.mjs';
import { packagesToPublish, stageCaddyfile, stageVersion } from './docker.mjs';
import { appEnv, mixLabel, parseEnv, parseMix, rootDir } from './mix.mjs';

const company = loadCompany();
const keys = new Set(company.people.map((p) => p.key));

// ============================================================================
// The roster
// ============================================================================

test('the roster is 70 people and 40 definitions, all fictional', () => {
	assert.equal(company.people.length, 70);
	assert.equal(company.definitions.length, 40);
	assert.equal(keys.size, 70, 'person keys are unique');
	for (const p of company.people) {
		assert.match(p.email, /\.example$/, `${p.name} must stay on a .example domain`);
	}
});

test('every reference in the roster names someone or something that exists', () => {
	const projects = new Set(company.projects.map((p) => p.key));
	for (const org of company.orgs) assert.ok(keys.has(org.owner), org.key);
	for (const pr of company.projects) {
		assert.ok(keys.has(pr.owner), pr.key);
		for (const member of Object.keys(pr.members))
			assert.ok(keys.has(member), `${pr.key}: ${member}`);
	}
	for (const g of company.groups) {
		for (const grant of g.grants.projects) assert.ok(projects.has(grant.project), g.key);
	}
	for (const d of company.definitions) {
		assert.ok(projects.has(d.project), d.name);
		assert.ok(keys.has(d.uploader), d.name);
		for (const k of [...(d.solves ?? []), ...(d.stars ?? [])])
			assert.ok(keys.has(k), `${d.name}: ${k}`);
		assert.ok(fs.existsSync(path.join(rootDir, 'examples', 'definitions', d.file)), d.file);
	}
	for (const inv of company.invites) assert.ok(keys.has(inv.invitedBy), inv.email);
});

test('nobody disabled is asked to act', () => {
	const disabled = new Set(company.people.filter((p) => p.disabled).map((p) => p.key));
	assert.ok(disabled.size > 0);
	for (const d of company.definitions) {
		for (const k of [d.uploader, ...(d.solves ?? []), ...(d.stars ?? [])]) {
			assert.ok(!disabled.has(k), `${k} is disabled but acts on ${d.name}`);
		}
	}
});

test('everyone is in a group, so an Entra refresh provisions everyone', () => {
	const grouped = new Set(
		company.groups.flatMap((g) => groupMembers(company, g).map((p) => p.key))
	);
	assert.deepEqual(
		[...keys].filter((k) => !grouped.has(k)),
		[]
	);
});

// The org owner edits the group, and a group grant takes managing every project it names. The
// first org's owner is the instance admin, who manages every project.
test('every project a group grants is owned by its org owner', () => {
	const projects = new Map(company.projects.map((p) => [p.key, p]));
	const owner = new Map(company.orgs.map((o) => [o.key, o.owner]));
	const missing = company.groups.flatMap((g) =>
		g.grants.projects
			.map((grant) => projects.get(grant.project))
			.filter((pr) => pr.org !== company.orgs[0].key)
			.filter((pr) => pr.owner !== owner.get(pr.org) && pr.members[owner.get(pr.org)] !== 'owner')
			.map((pr) => `${g.key} → ${pr.key}`)
	);
	assert.deepEqual(missing, []);
});

// Only the instance admin edits a platform project; other orgs reach it through a grant.
test('a platform project is the instance admin’s and shared by grant', () => {
	const admin = company.orgs[0].owner;
	const orgs = new Set(company.orgs.map((o) => o.key));
	for (const pr of company.projects.filter((p) => p.visibility === 'platform')) {
		assert.equal(pr.owner, admin);
		assert.ok(pr.platformGrants?.every((g) => orgs.has(g.org)));
		for (const d of company.definitions.filter((d) => d.project === pr.key)) {
			assert.equal(d.uploader, admin, d.name);
		}
		for (const g of company.groups) {
			assert.ok(!g.grants.projects.some((x) => x.project === pr.key), g.key);
		}
	}
});

test('a second org owner only administers once folded into a single tenant', () => {
	const hana = company.people.find((p) => p.key === 'hana');
	assert.equal(orgRoleOf(company, 'multi', hana), 'owner');
	assert.equal(orgRoleOf(company, 'single', hana), 'admin');
});

test('Entra keeps a member’s UPN and a guest’s mail', () => {
	const rafael = company.people.find((p) => p.upn);
	const guest = company.people.find((p) => p.guest);
	assert.equal(selvaEmail(company, 'entra', rafael), rafael.upn);
	assert.equal(selvaEmail(company, 'local', rafael), rafael.email);
	assert.equal(selvaEmail(company, 'entra', guest), guest.email);
	assert.match(signInName(company, guest), /#EXT#@/);

	const { users, groups } = entraDirectory(company);
	assert.equal(users.length, 70);
	assert.equal(users.find((u) => u.externalId === guest.oid).acct, 1);
	assert.equal(groups.length, company.groups.length);
});

// ============================================================================
// Header auth persona switch
// ============================================================================

test('persona lines strip the inbound headers before setting them from the cookie', () => {
	const lines = personaCaddyLines(company, { pickerRoot: '/srv/picker' });
	const strip = lines.indexOf('request_header -SELVA-Email');
	const set = lines.indexOf('request_header SELVA-Email {sandbox_email}');
	assert.ok(strip !== -1 && set > strip);
	assert.ok(lines.some((l) => l.startsWith('map {cookie.sandbox_persona}')));
	assert.ok(lines.some((l) => /^\tdefault "ada\.lindqvist@kestrel\.example"/.test(l)));
});

test('persona values are ASCII, since header values travel as Latin-1', () => {
	const lines = personaCaddyLines(company, { pickerRoot: '/srv/picker' });
	const tomas = lines.find((l) => l.startsWith('\ttomas '));
	assert.match(tomas, /"Tomas Silva"$/);
	for (const line of lines) assert.match(line, /^[\t -~]*$/);
});

// ============================================================================
// Provider mix
// ============================================================================

test('data and storage follow the provider; header and entra keep local', () => {
	assert.deepEqual(parseMix('supabase'), {
		auth: 'supabase',
		data: 'supabase',
		storage: 'supabase',
		tenancy: 'single'
	});
	assert.equal(parseMix('header').data, 'local');
	assert.equal(
		mixLabel(parseMix('header', ['--data', 'supabase', '--tenancy', 'multi'])),
		'header+data-supabase+multi'
	);
});

test('entra refuses a shape it does not support, and a typo fails', () => {
	assert.throws(() => parseMix('entra', ['--tenancy', 'multi']), /single-tenant/);
	assert.throws(() => parseMix('entra', ['--data', 'supabase']), /single-tenant/);
	assert.throws(() => parseMix('locla'), /provider/);
	assert.throws(() => parseMix('local', ['--tenancy', 'mutli']), /--tenancy/);
});

test('the entra environment points the provider at the loopback fake', () => {
	const env = appEnv(parseMix('entra'), 'http://localhost:5273');
	assert.equal(env.ENTRA_DEV_AUTHORITY, 'http://localhost:5280');
	assert.equal(env.ENTRA_TENANT_ID, company.tenant.id);
	assert.equal(env.BOOTSTRAP_INSTANCE_ADMIN_EMAIL, 'ada.lindqvist@kestrel.example');
	assert.equal(appEnv(parseMix('local'), 'x').ENTRA_DEV_AUTHORITY, undefined);
});

test('parseEnv reads assignments and drops comments and quotes', () => {
	assert.deepEqual(parseEnv('# note\nA=1\r\nB="two words"\n\nnot a line'), {
		A: '1',
		B: 'two words'
	});
});

// ============================================================================
// Docker
// ============================================================================

test('a docker version keeps the tree version and names the round', () => {
	assert.equal(stageVersion('4.21.0', 1), '4.21.0-stage.1');
	assert.equal(stageVersion('4.21.0-beta.9', 2), '4.21.0-beta.9.stage.2');
});

test('the Caddyfile serves plain http and proxies to the app on loopback', () => {
	const text = stageCaddyfile();
	assert.match(text, /^:8080 \{$/m);
	assert.match(text, /reverse_proxy 127\.0\.0\.1:3000/);
	assert.doesNotMatch(text, /SELVA-/);
});

test('persona lines go into the header-auth slot, before the proxy', () => {
	const text = stageCaddyfile({ personaLines: personaCaddyLines(company, { pickerRoot: '/p' }) });
	assert.doesNotMatch(text, /HEADER AUTH SLOT/);
	assert.ok(
		text.indexOf('request_header SELVA-Email {sandbox_email}') < text.indexOf('reverse_proxy')
	);
});

test('forwarded ports answer on loopback only', () => {
	const text = stageCaddyfile({ forwardPorts: [54421, 5280] });
	assert.match(
		text,
		/:54421 \{\n\tbind 127\.0\.0\.1\n\treverse_proxy host\.docker\.internal:54421/
	);
	assert.match(text, /:5280 \{\n\tbind 127\.0\.0\.1\n\treverse_proxy host\.docker\.internal:5280/);
});

const workspace = [
	{ name: '@selvajs/cli', dependencies: {} },
	{ name: '@selvajs/selva', dependencies: { zod: '^4' } },
	{ name: '@selvajs/supabase-provider', dependencies: { '@selvajs/platform': '^1' } },
	{ name: '@selvajs/platform', dependencies: { '@selvajs/schemas': '^5' } },
	{ name: '@selvajs/schemas', dependencies: {} },
	{ name: '@selvajs/ui', dependencies: {} }
];

test('a deployment publishes the app and the CLI', () => {
	const names = packagesToPublish(false, workspace).map((pkg) => pkg.name);
	assert.deepEqual(names, ['@selvajs/cli', '@selvajs/selva']);
});

test('a supabase deployment adds the provider and what it installs', () => {
	assert.deepEqual(
		packagesToPublish(true, workspace).map((pkg) => [pkg.name, pkg.bump]),
		[
			['@selvajs/cli', true],
			['@selvajs/selva', true],
			['@selvajs/supabase-provider', true],
			['@selvajs/platform', false],
			['@selvajs/schemas', false]
		]
	);
});
