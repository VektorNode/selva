// The sandbox company (company.json) as each provider sees it: who signs in under which name,
// which org someone lands in, the Caddy persona switch for header auth, and the fake directory
// for Entra. Pure: no I/O beyond reading the roster.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadCompany() {
	return JSON.parse(fs.readFileSync(path.join(here, 'company.json'), 'utf8'));
}

export function person(company, key) {
	const found = company.people.find((p) => p.key === key);
	if (!found) throw new Error(`No one called "${key}" in company.json.`);
	return found;
}

/** The orgs that exist: all three multi-tenant, only the first single-tenant. */
export function orgsFor(company, tenancy) {
	return tenancy === 'multi' ? company.orgs : company.orgs.slice(0, 1);
}

/** Single-tenant, everyone works for the first org. */
export function orgOf(company, tenancy, key) {
	return tenancy === 'multi' ? key : company.orgs[0].key;
}

/** A second org's owner only administers when that org is folded into the first. */
export function orgRoleOf(company, tenancy, p) {
	if (p.orgRole !== 'owner') return p.orgRole;
	return orgOf(company, tenancy, p.org) === p.org ? 'owner' : 'admin';
}

export function ownerOf(company, orgKey) {
	return company.orgs.find((o) => o.key === orgKey).owner;
}

/** A guest's sign-in name in the tenant, as Entra writes it. */
export function guestUpn(company, p) {
	return `${p.email.replace('@', '_')}#EXT#@${company.tenant.guestDomain}`;
}

/** What the forward-auth proxy (or Entra) calls the person. */
export function signInName(company, p) {
	if (p.guest) return guestUpn(company, p);
	return p.upn ?? p.email;
}

/** The address Selva stores. Entra keeps a member's UPN and a guest's mail. */
export function selvaEmail(company, auth, p) {
	if (auth === 'entra' && !p.guest) return signInName(company, p);
	return p.email;
}

export function groupMembers(company, group) {
	return company.people.filter((p) =>
		Object.entries(group.match).every(([field, value]) => (p[field] ?? false) === value)
	);
}

// ============================================================================
// Header auth
// ============================================================================

/**
 * Header values travel as Latin-1, so a proxy passes "Tomás" as mojibake. The persona switch
 * sends ASCII; the display name in Selva then reads "Tomas".
 */
function ascii(text) {
	return text.normalize('NFKD').replace(/[^\x20-\x7e]/g, '');
}

function quoted(text) {
	return `"${ascii(text).replaceAll('"', '')}"`;
}

/**
 * Caddy lines for the header-auth slot: strip what the client sent, then set the identity the
 * `sandbox_persona` cookie names (default: the first org's owner). Site scope, strip first:
 * inside a `handle` Caddy reorders them and strips the injected values.
 */
export function personaCaddyLines(company, { pickerRoot }) {
	const fallback = person(company, company.orgs[0].owner);
	const row = (p) => [quoted(signInName(company, p)), quoted(p.email), quoted(p.name)].join(' ');
	return [
		'request_header -SELVA-UserPrincipalName',
		'request_header -SELVA-Email',
		'request_header -SELVA-DisplayName',
		'map {cookie.sandbox_persona} {sandbox_upn} {sandbox_email} {sandbox_name} {',
		...company.people.map((p) => `\t${p.key} ${row(p)}`),
		`\tdefault ${row(fallback)}`,
		'}',
		'request_header SELVA-UserPrincipalName {sandbox_upn}',
		'request_header SELVA-Email {sandbox_email}',
		'request_header SELVA-DisplayName {sandbox_name}',
		'handle /_sandbox/persona {',
		`\troot * ${pickerRoot}`,
		'\trewrite * /persona.html',
		'\tfile_server',
		'}'
	];
}

const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A page listing everyone. `href(p)` is where picking them goes; `script` runs on the page.
 * The header persona picker and the fake Entra's sign-in page share it.
 */
export function pickerHtml(company, { title, intro, href, script = '' }) {
	const byOrg = company.orgs.map((org) => {
		const people = company.people.filter((p) => p.org === org.key);
		const rows = people
			.map((p) => {
				const tags = [
					p.platform ? 'platform admin rights' : '',
					p.orgRole !== 'member' ? `org ${p.orgRole}` : '',
					p.guest ? 'guest' : '',
					p.disabled ? 'disabled' : ''
				].filter(Boolean);
				return `<li><a href="${escapeHtml(href(p))}"><strong>${escapeHtml(p.name)}</strong> <span>${escapeHtml(p.title)}${tags.length ? ` · ${escapeHtml(tags.join(', '))}` : ''}</span></a></li>`;
			})
			.join('\n');
		return `<section><h2>${escapeHtml(org.name)}</h2><ul>${rows}</ul></section>`;
	});
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
body{font:14px/1.4 system-ui,sans-serif;margin:2rem auto;max-width:60rem;padding:0 1rem;color:#1b1b1f}
h1{font-size:1.4rem}h2{font-size:1rem;margin-top:1.5rem}p{color:#555}
ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(17rem,1fr));gap:.4rem}
a{display:block;padding:.5rem .7rem;border:1px solid #ddd;border-radius:6px;text-decoration:none;color:inherit}
a:hover{border-color:#888}span{display:block;color:#666;font-size:12px}
</style></head><body>
<h1>${escapeHtml(title)}</h1><p>${intro}</p>
${byOrg.join('\n')}
${script ? `<script>${script}</script>` : ''}
</body></html>
`;
}

export function personaPickerHtml(company) {
	return pickerHtml(company, {
		title: 'Sandbox: be someone else',
		intro:
			'Header auth: the proxy signs every request in as whoever the <code>sandbox_persona</code> cookie names.',
		href: (p) => `#${p.key}`,
		script:
			"document.querySelectorAll('a').forEach((a)=>a.addEventListener('click',(e)=>{e.preventDefault();" +
			"document.cookie='sandbox_persona='+a.getAttribute('href').slice(1)+'; path=/; SameSite=Lax';" +
			"location.href='/library';}));"
	});
}

// ============================================================================
// Entra
// ============================================================================

/** The fake tenant's directory: every person, and one group per Selva group. */
export function entraDirectory(company) {
	const users = company.people.map((p) => ({
		externalId: p.oid,
		displayName: p.name,
		username: signInName(company, p),
		mail: p.email,
		acct: p.guest ? 1 : 0,
		...(p.guest ? { email: p.email } : {})
	}));
	const groups = company.groups.map((g) => ({
		externalId: g.directoryId,
		displayName: g.name,
		members: groupMembers(company, g).map((p) => p.oid)
	}));
	return { users, groups };
}
