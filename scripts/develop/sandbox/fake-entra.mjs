#!/usr/bin/env node

// A fake Entra tenant on FAKE_ENTRA_PORT, holding everyone in company.json. The provider's own
// test double answers token, key and Graph calls; this adds the one page a browser sees, the
// sign-in, which lists the roster. `login_hint=<key or UPN>` skips the page, which is how the
// seed signs people in.
//
// Run by `pnpm sandbox entra`; also standalone: node scripts/develop/sandbox/fake-entra.mjs

import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { FakeEntra, devEndpoints } from '@selvajs/entra-provider/testing';
import { entraDirectory, loadCompany, pickerHtml, signInName } from './company.mjs';
import { FAKE_ENTRA_PORT, fakeEntraOrigin } from './mix.mjs';

export function createFakeTenant(company = loadCompany()) {
	const fake = new FakeEntra({
		endpoints: devEndpoints(fakeEntraOrigin),
		tenant: company.tenant.id,
		client: company.tenant.client
	});
	const { users, groups } = entraDirectory(company);
	users.forEach((u) => fake.addUser(u));
	groups.forEach((g) => fake.addGroup(g));
	return fake;
}

function findPerson(company, hint) {
	const wanted = hint.trim().toLowerCase();
	return company.people.find(
		(p) => p.key === wanted || signInName(company, p).toLowerCase() === wanted
	);
}

/** No PKCE or client check: this tenant exists to sign the sandbox in, not to test OAuth. */
function authorize(company, fake, url, res) {
	const redirectUri = url.searchParams.get('redirect_uri');
	if (!redirectUri) return send(res, 400, 'text/plain', 'redirect_uri is required');
	const hint = url.searchParams.get('login_hint');
	const chosen = hint ? findPerson(company, hint) : null;
	if (!chosen) {
		const html = pickerHtml(company, {
			title: 'Sandbox Entra: sign in',
			intro:
				'A fake Microsoft sign-in. Pick who you are; Selva gets a real signed ID token for them.',
			href: (p) => {
				const next = new URL(url);
				next.searchParams.set('login_hint', p.key);
				return next.pathname + next.search;
			}
		});
		return send(res, 200, 'text/html; charset=utf-8', html);
	}
	const code = fake.issueCode(chosen.oid, url.searchParams.get('nonce') ?? '');
	const back = new URL(redirectUri);
	back.searchParams.set('code', code);
	const state = url.searchParams.get('state');
	if (state) back.searchParams.set('state', state);
	res.writeHead(302, { location: back.toString() });
	res.end();
}

function send(res, status, type, body) {
	res.writeHead(status, { 'content-type': type });
	res.end(body);
}

async function readBody(req) {
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	return Buffer.concat(chunks).toString('utf8');
}

export function startFakeEntra({ port = FAKE_ENTRA_PORT, company = loadCompany() } = {}) {
	const fake = createFakeTenant(company);
	const server = http.createServer(async (req, res) => {
		try {
			const url = new URL(req.url, fakeEntraOrigin);
			if (url.pathname === '/_sandbox/health') return send(res, 200, 'text/plain', 'ok');
			if (url.pathname === `/${company.tenant.id}/oauth2/v2.0/authorize`) {
				return authorize(company, fake, url, res);
			}
			const body = req.method === 'POST' ? await readBody(req) : undefined;
			const answer = await fake.fetch(url.toString(), {
				method: req.method,
				headers: req.headers,
				body
			});
			res.writeHead(answer.status, Object.fromEntries(answer.headers));
			res.end(Buffer.from(await answer.arrayBuffer()));
		} catch (err) {
			send(res, 500, 'text/plain', String(err?.stack ?? err));
		}
	});
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		// Every family: the browser may resolve localhost to ::1, the app to 127.0.0.1.
		server.listen(port, () => resolve(server));
	});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await startFakeEntra();
	console.info(`Fake Entra tenant on ${fakeEntraOrigin}`);
}
