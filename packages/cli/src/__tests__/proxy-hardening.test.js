// `selva setup-proxy` writes the deployment's network edge as root. These cover what it
// must refuse to write or overwrite, and the flag parsing around it.
//
// Run by `pnpm test` via node's built-in runner.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	CADDYFILE_MARKER,
	isServableDomain,
	isValidAcmeEmail,
	renderCaddyfile
} from '../caddyfile.js';
import { runPrivileged } from '../checks/privileged.js';
import { parseAddPasswordAdminArgs } from '../commands/entra.js';
import { isSafeToReplace, resolveAcmeEmail, resolveDomain } from '../commands/proxy.js';
import { keepExitCode } from './fake-tools.js';

test('an IP address is not a domain Caddy can get a certificate for', () => {
	for (const ip of ['1.2.3.4', '10.0.0.1', '123.456', '1.2.3.4.5', '::1', '2001:db8::1']) {
		assert.equal(isServableDomain(ip), false, ip);
	}
});

test('a numeric label inside a name is fine', () => {
	for (const name of ['123.example.com', 'a1.example.dev', 'xn--bcher-kva.example']) {
		assert.equal(isServableDomain(name), true, name);
	}
});

test('the domain is lowercased where it is accepted', async () => {
	assert.equal(await resolveDomain(['--domain', 'App.Example.COM'], {}), 'app.example.com');
	assert.equal(await resolveDomain(['--domain=EXAMPLE.dev'], {}), 'example.dev');
});

test('a bad --domain is a failure, not a quiet exit', async (t) => {
	keepExitCode(t);
	process.exitCode = 0;
	assert.equal(await resolveDomain(['--domain', '1.2.3.4'], {}), null);
	assert.equal(process.exitCode, 1);
});

test('an ACME email that could add directives is refused', () => {
	for (const good of ['ops@example.dev', 'a.b+c@sub.example.co.uk']) {
		assert.equal(isValidAcmeEmail(good), true, good);
	}
	for (const bad of [
		'notanemail',
		'a@b',
		'',
		undefined,
		' a@b.dev',
		'a@b.dev\n',
		'x@y.dev\n}\nevil.example { respond "owned" }\n{',
		'x@y.dev }',
		'x@{y}.dev',
		'x"@y.dev'
	]) {
		assert.equal(isValidAcmeEmail(bad), false, JSON.stringify(bad));
	}
});

test('--acme-email is checked, and a bad one is a failure', async (t) => {
	keepExitCode(t);
	process.exitCode = 0;
	assert.equal(
		await resolveAcmeEmail(['--acme-email', 'ops@example.dev'], {}, 'example.dev'),
		'ops@example.dev'
	);
	assert.equal(await resolveAcmeEmail(['--acme-email=a@b.dev}'], {}, 'example.dev'), null);
	assert.equal(process.exitCode, 1);
});

test('the renderer refuses an email that would inject directives', () => {
	assert.throws(
		() =>
			renderCaddyfile({
				domain: 'a.example.dev',
				acmeEmail: 'x@y.dev\n}\nevil.example { respond "owned" }\n{'
			}),
		/Invalid ACME email/
	);
});

test('only an empty file or one Selva wrote is overwritten without asking', () => {
	const ours = renderCaddyfile({ domain: 'app.example.dev', acmeEmail: 'ops@example.dev' });
	assert.ok(ours.includes(CADDYFILE_MARKER));
	assert.equal(isSafeToReplace(ours), true);
	assert.equal(isSafeToReplace(''), true);
	assert.equal(isSafeToReplace('  \n'), true);
	// Someone else's proxy to the same port used to count as ours.
	assert.equal(isSafeToReplace('other.example {\n\treverse_proxy 127.0.0.1:3000\n}\n'), false);
	// A file this user cannot read cannot be told from someone else's.
	assert.equal(isSafeToReplace(null), false);
});

test('a command that could not be spawned says why', () => {
	const env = {
		platform: () => 'linux',
		isTTY: () => true,
		geteuid: () => 0,
		run: () => ({ status: null, error: new Error('spawn cp ENOENT') })
	};
	const result = runPrivileged('cp', ['a', 'b'], { env });
	assert.equal(result.ok, false);
	assert.match(result.stderr, /spawn cp ENOENT/);
});

test('add-password-admin takes --org in both forms, in any position', () => {
	assert.deepEqual(parseAddPasswordAdminArgs(['a@b.co', '--org', 'org_2']), {
		email: 'a@b.co',
		orgId: 'org_2'
	});
	assert.deepEqual(parseAddPasswordAdminArgs(['a@b.co', '--org=org_2']), {
		email: 'a@b.co',
		orgId: 'org_2'
	});
	assert.deepEqual(parseAddPasswordAdminArgs(['--org=org_2', 'a@b.co']), {
		email: 'a@b.co',
		orgId: 'org_2'
	});
	assert.deepEqual(parseAddPasswordAdminArgs(['--org', 'org_2', 'a@b.co']), {
		email: 'a@b.co',
		orgId: 'org_2'
	});
});

test('a flag never becomes the email', () => {
	assert.deepEqual(parseAddPasswordAdminArgs(['--org=org_2']), {
		email: undefined,
		orgId: 'org_2'
	});
	assert.deepEqual(parseAddPasswordAdminArgs(['--org']), { email: undefined, orgId: undefined });
	assert.deepEqual(parseAddPasswordAdminArgs(['--org', '--other', 'a@b.co']), {
		email: 'a@b.co',
		orgId: undefined
	});
});
