// Fills a fresh sandbox with the company in company.json: orgs, 70 people with their roles,
// groups, projects, 40 definitions with versions and drafts, share links, stars, solves and
// open invites.
//
// Driven over HTTP as a browser would, signed in as whoever would really do each step, so it
// works on every provider, in dev and in a container, and can't build a state the app would
// refuse. Not resumable: a failure leaves a half-seeded instance, which `pnpm sandbox reset`
// clears. Uploads extract the schema through Compute, so `pnpm compute:local` must be up.

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sessions, setupToken } from './client.mjs';
import {
	groupMembers,
	orgOf,
	orgRoleOf,
	orgsFor,
	ownerOf,
	person,
	selvaEmail
} from './company.mjs';
import { rootDir } from './mix.mjs';

const examplesDir = path.join(rootDir, 'examples', 'definitions');

/**
 * @param {object} opts
 * @param {string} opts.appUrl Where a browser opens the app.
 * @param {{auth: string, tenancy: string}} opts.mix
 * @param {string} opts.hmacKey The instance's SELVA_HMAC_KEY, to claim it through /setup.
 * @param {string} opts.computeUrl `pnpm compute:local` as the app reaches it.
 * @param {string|null} opts.computeKey
 * @param {(line: string) => void} [opts.log]
 */
export async function seedCompany(opts) {
	const seeder = new Seeder(opts);
	await seeder.run();
	return seeder.summary();
}

class Seeder {
	constructor({ appUrl, mix, hmacKey, computeUrl, computeKey, log = console.info }) {
		this.mix = mix;
		this.auth = mix.auth;
		this.tenancy = mix.tenancy;
		this.hmacKey = hmacKey;
		this.computeUrl = computeUrl;
		this.computeKey = computeKey;
		this.log = log;
		this.s = sessions({ appUrl, auth: mix.auth });
		this.company = this.s.company;
		this.admin = this.company.orgs[0].owner;
		/** person key → Selva user id */
		this.userIds = new Map();
		/** org key → Selva org id */
		this.orgIds = new Map();
		/** project key → id */
		this.projectIds = new Map();
		/** group key → { id, orgKey } */
		this.groupIds = new Map();
		this.counts = { definitions: 0, versions: 0, solves: 0, failedSolves: 0, shareLinks: 0 };
	}

	summary() {
		return {
			people: this.userIds.size,
			orgs: this.orgIds.size,
			projects: this.projectIds.size,
			groups: this.groupIds.size,
			...this.counts
		};
	}

	async run() {
		const started = Date.now();
		await this.claim();
		await this.ensureCompute();
		if (this.auth === 'entra') {
			await this.provisionFromDirectory();
		} else {
			await this.inviteEveryone();
			await this.createGroups();
		}
		await this.grantPlatformPermissions();
		await this.createProjects();
		await this.grantGroupsProjects();
		await this.uploadDefinitions();
		await this.activity();
		if (this.auth !== 'entra') await this.openInvites();
		await this.disable();
		this.log(`  done in ${Math.round((Date.now() - started) / 1000)} s`);
	}

	// ==========================================================================
	// The instance and its first admin
	// ==========================================================================

	async claim() {
		const ada = person(this.company, this.admin);
		const firstOrg = this.company.orgs[0];
		this.log(`→ Claiming the instance as ${ada.name}…`);
		if (this.auth === 'local' || this.auth === 'supabase') {
			const api = this.s.anonymous();
			const setup = await api.action('/setup', {
				token: setupToken(this.hmacKey),
				...(this.tenancy === 'single' ? { companyName: firstOrg.name } : {}),
				displayName: ada.name,
				email: ada.email,
				password: this.company.password,
				confirm: this.company.password
			});
			if (setup.type !== 'redirect') {
				throw new Error(
					`/setup refused: ${JSON.stringify(setup)}. Is this instance already seeded?`
				);
			}
			this.s.adopt(this.admin, api);
		}
		// Header and Entra: the first sign-in with BOOTSTRAP_INSTANCE_ADMIN_EMAIL becomes admin.
		const api = await this.s.as(this.admin);
		if (this.auth === 'entra') await this.s.directoryConsent(api, this.admin);
		this.userIds.set(this.admin, (await api.json('/api/v1/me')).userId);

		if (this.tenancy === 'single') {
			const { orgs } = await api.json('/api/admin/orgs');
			const org = orgs[0];
			// Header and Entra name the bootstrapped org after the admin.
			if (org.slug !== firstOrg.slug || org.name !== firstOrg.name) {
				await api.json(`/api/admin/orgs/${org.id}`, {
					method: 'PATCH',
					body: { name: firstOrg.name, slug: firstOrg.slug }
				});
			}
			this.orgIds.set(firstOrg.key, org.id);
		}
	}

	async ensureCompute() {
		const api = await this.s.as(this.admin);
		const config = await api.json('/api/admin/compute');
		if (config.servers.length > 0) return;
		if (!this.computeKey) {
			throw new Error(
				'No Compute server is set and `pnpm compute:local` has not run: start it first.'
			);
		}
		const id = randomUUID();
		await api.json('/api/admin/compute', {
			method: 'PUT',
			body: {
				servers: [
					{
						id,
						label: 'Local Compute',
						serverUrl: this.computeUrl,
						apiKey: this.computeKey,
						sharedWith: 'all'
					}
				],
				defaultServerId: id
			}
		});
		this.log(`  registered Compute at ${this.computeUrl}`);
	}

	// ==========================================================================
	// People
	// ==========================================================================

	peopleOf(orgKey) {
		return this.company.people.filter((p) => orgOf(this.company, this.tenancy, p.org) === orgKey);
	}

	/**
	 * A user acts in their first org only, so the admin seeds another org while it is their only
	 * membership: create it, invite its people (its owner as owner), then leave it.
	 */
	async inviteEveryone() {
		const api = await this.s.as(this.admin);
		const orgs = orgsFor(this.company, this.tenancy);
		// The admin's own org last: they stay in it.
		const order = [...orgs.slice(1), orgs[0]];
		for (const org of order) {
			if (!this.orgIds.has(org.key)) {
				const created = await api.json('/api/admin/orgs', {
					method: 'POST',
					body: { name: org.name, slug: org.slug }
				});
				this.orgIds.set(org.key, created.id);
			}
			const orgId = this.orgIds.get(org.key);
			const people = this.peopleOf(org.key).filter((p) => p.key !== this.admin);
			this.log(`→ ${org.name}: inviting ${people.length} people…`);
			for (const p of people) await this.invite(api, orgId, p);
			if (org.key !== orgs[0].key) {
				await api.json(`/api/v1/orgs/${orgId}/members/${this.userIds.get(this.admin)}`, {
					method: 'DELETE'
				});
			}
		}
		await this.readUserIds();
	}

	async invite(api, orgId, p) {
		const role = orgRoleOf(this.company, this.tenancy, p);
		const invite = await api.json(`/api/v1/orgs/${orgId}/invites`, {
			method: 'POST',
			body: {
				email: selvaEmail(this.company, this.auth, p),
				orgRole: role,
				permissions: role === 'member' ? (p.orgPermissions ?? []) : []
			}
		});
		const token = new URL(invite.acceptUrl).searchParams.get('token');
		const accepted = await this.s.anonymous().action('/accept-invite', {
			token,
			password: this.company.password,
			confirm: this.company.password,
			displayName: p.name
		});
		if (accepted.type !== 'redirect') {
			throw new Error(`${p.name} could not accept their invite: ${JSON.stringify(accepted)}`);
		}
	}

	async readUserIds() {
		const api = await this.s.as(this.admin);
		const { users } = await api.json('/api/admin/users');
		const byEmail = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));
		for (const p of this.company.people) {
			const id = byEmail.get(selvaEmail(this.company, this.auth, p).toLowerCase());
			if (id) this.userIds.set(p.key, id);
		}
		const missing = this.company.people.filter((p) => !this.userIds.has(p.key));
		if (missing.length > 0) {
			throw new Error(`No account for: ${missing.map((p) => p.name).join(', ')}`);
		}
	}

	groupBody(g, withProjects) {
		return {
			name: g.name,
			grants: {
				orgRole: g.grants.orgRole,
				projects: withProjects
					? g.grants.projects.map((pr) => ({
							projectId: this.projectIds.get(pr.project),
							role: pr.role
						}))
					: []
			}
		};
	}

	/** Groups are created with their org role only: the projects they open don't exist yet. */
	async createGroups() {
		const admin = await this.s.as(this.admin);
		const probe = await admin.request(
			`/api/v1/orgs/${this.orgIds.get(this.company.orgs[0].key)}/groups`
		);
		// Supabase has no group store: its groups' project grants become direct memberships instead.
		if (probe.status === 404) {
			this.groupsAvailable = false;
			this.log('  no groups on this provider: their members join projects directly');
			return;
		}
		for (const g of this.company.groups) {
			const orgKey = orgOf(this.company, this.tenancy, g.org);
			const api = await this.s.as(ownerOf(this.company, orgKey));
			const orgId = this.orgIds.get(orgKey);
			const created = await api.json(`/api/v1/orgs/${orgId}/groups`, {
				method: 'POST',
				body: this.groupBody(g, false)
			});
			this.groupIds.set(g.key, { id: created.id, orgKey });
			await api.json(`/api/v1/orgs/${orgId}/groups/${created.id}/members`, {
				method: 'PUT',
				body: { userIds: groupMembers(this.company, g).map((p) => this.userIds.get(p.key)) }
			});
		}
		this.log(`  ${this.company.groups.length} groups`);
	}

	/**
	 * The way a customer sets Entra up: link each directory group to a Selva group, then refresh.
	 * The refresh makes everyone in a linked group a member; roles beyond a group's go on after.
	 */
	async provisionFromDirectory() {
		const api = await this.s.as(this.admin);
		const orgKey = this.company.orgs[0].key;
		const orgId = this.orgIds.get(orgKey);
		this.log('→ Linking directory groups and refreshing…');
		for (const g of this.company.groups) {
			await api.json('/api/admin/directory/groups', {
				method: 'POST',
				body: { externalId: g.directoryId }
			});
			const created = await api.json(`/api/v1/orgs/${orgId}/groups`, {
				method: 'POST',
				body: { ...this.groupBody(g, false), directory: { externalId: g.directoryId } }
			});
			this.groupIds.set(g.key, { id: created.id, orgKey });
		}
		const refresh = await api.json('/api/admin/directory/refresh', { method: 'POST', body: {} });
		const problems = ['heldBack', 'failedGroups', 'addressConflicts', 'notProvisioned']
			.filter((k) => refresh[k]?.length)
			.map((k) => `${k} ${refresh[k].length}`);
		this.log(
			`  directory refresh: ${refresh.created.length} created${problems.length ? `, ${problems.join(', ')}` : ''}`
		);
		await this.readUserIds();

		for (const p of this.company.people) {
			if (p.key === this.admin) continue;
			const role = orgRoleOf(this.company, this.tenancy, p);
			if (role === 'member' && !p.orgPermissions) continue;
			await api.json(`/api/v1/orgs/${orgId}/members/${this.userIds.get(p.key)}`, {
				method: 'PATCH',
				body: role === 'member' ? { permissions: p.orgPermissions } : { role }
			});
		}
	}

	async grantPlatformPermissions() {
		const api = await this.s.as(this.admin);
		for (const p of this.company.people) {
			if (!Array.isArray(p.platform)) continue;
			await api.json(`/api/admin/users/${this.userIds.get(p.key)}`, {
				method: 'PATCH',
				body: { permissions: p.platform }
			});
		}
	}

	// ==========================================================================
	// Projects and definitions
	// ==========================================================================

	async createProjects() {
		this.log(`→ ${this.company.projects.length} projects…`);
		for (const pr of this.company.projects) {
			const api = await this.s.as(pr.owner);
			// Public takes an org owner or admin, platform a platform admin. The owner creates it
			// org-wide and the one allowed widens it, as would happen in a real org.
			const widened = pr.visibility === 'public' || pr.visibility === 'platform';
			const created = await api.json('/api/v1/projects', {
				method: 'POST',
				body: {
					name: pr.name,
					description: pr.description,
					visibility: widened ? 'org' : pr.visibility
				}
			});
			this.projectIds.set(pr.key, created.id);
			if (widened) {
				const widener =
					pr.visibility === 'platform'
						? this.admin
						: ownerOf(this.company, orgOf(this.company, this.tenancy, pr.org));
				await (
					await this.s.as(widener)
				).json(`/api/v1/projects/${created.id}`, {
					method: 'PATCH',
					body: { visibility: pr.visibility }
				});
			}
			for (const [key, role] of Object.entries(pr.members)) {
				await api.json(`/api/v1/projects/${created.id}/members`, {
					method: 'POST',
					body: { userId: this.userIds.get(key), role }
				});
			}
			await this.grantPlatformProject(created.id, pr.platformGrants ?? []);
		}
	}

	/** A platform project reaches an org only through a grant. Single tenancy folds orgs into one. */
	async grantPlatformProject(projectId, grants) {
		const byOrg = new Map();
		for (const g of grants) {
			const id = this.orgIds.get(orgOf(this.company, this.tenancy, g.org));
			byOrg.set(id, byOrg.get(id) || g.canSolve);
		}
		const admin = await this.s.as(this.admin);
		for (const [granteeId, canSolve] of byOrg) {
			await admin.json(`/api/admin/projects/${projectId}/grants`, {
				method: 'POST',
				body: { granteeType: 'org', granteeId, canSolve }
			});
		}
	}

	async grantGroupsProjects() {
		if (this.groupsAvailable === false) return this.grantProjectsDirectly();
		for (const g of this.company.groups) {
			if (g.grants.projects.length === 0) continue;
			const { id, orgKey } = this.groupIds.get(g.key);
			const api = await this.s.as(
				this.auth === 'entra' ? this.admin : ownerOf(this.company, orgKey)
			);
			await api.json(`/api/v1/orgs/${this.orgIds.get(orgKey)}/groups/${id}`, {
				method: 'PATCH',
				body: { grants: this.groupBody(g, true).grants }
			});
		}
	}

	async grantProjectsDirectly() {
		const rank = { viewer: 1, editor: 2, owner: 3 };
		const wanted = new Map(); // project key → person key → role
		for (const g of this.company.groups) {
			for (const { project, role } of g.grants.projects) {
				const roles = wanted.get(project) ?? new Map();
				for (const p of groupMembers(this.company, g)) {
					if ((rank[roles.get(p.key)] ?? 0) < rank[role]) roles.set(p.key, role);
				}
				wanted.set(project, roles);
			}
		}
		for (const [key, roles] of wanted) {
			const pr = this.company.projects.find((p) => p.key === key);
			const api = await this.s.as(pr.owner);
			for (const [person, role] of roles) {
				if (person === pr.owner || pr.members[person]) continue;
				await api.json(`/api/v1/projects/${this.projectIds.get(key)}/members`, {
					method: 'POST',
					body: { userId: this.userIds.get(person), role }
				});
			}
		}
	}

	async upload(api, pathname, file, fields) {
		const form = new FormData();
		form.set('file', new Blob([fs.readFileSync(path.join(examplesDir, file))]), file);
		for (const [k, v] of Object.entries(fields)) form.set(k, v);
		// Test data: a definition whose plugin this Compute lacks still gets seeded.
		form.set('acceptMissingPlugins', 'true');
		let res = await api.request(pathname, { method: 'POST', body: form });
		// An idle Compute has stopped its children and answers "no compute server" until one has
		// booted, which can take a minute.
		for (let attempt = 1; attempt <= 6 && (res.status === 503 || res.status === 504); attempt++) {
			await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
			res = await api.request(pathname, { method: 'POST', body: form });
		}
		const text = await res.text();
		if (!res.ok) throw new Error(`Upload of ${file} to ${pathname}: ${res.status} ${text}`);
		return JSON.parse(text);
	}

	async uploadDefinitions() {
		this.log(
			`→ ${this.company.definitions.length} definitions (each upload goes through Compute)…`
		);
		this.guids = new Map();
		for (const d of this.company.definitions) {
			const started = Date.now();
			const api = await this.s.as(d.uploader);
			const created = await this.upload(api, '/api/v1/definitions', d.file, {
				displayName: d.name,
				description: d.description,
				projectId: this.projectIds.get(d.project)
			});
			this.guids.set(d.name, created.guid);
			this.counts.definitions++;

			const extra = d.extraVersions ?? 0;
			const total = extra + (d.openDraft ? 1 : 0);
			for (let v = 1; v <= total; v++) {
				await this.upload(api, `/api/v1/definitions/${created.guid}/versions`, d.file, {
					changeNote: v === total && d.openDraft ? 'Work in progress.' : `Revision ${v + 1}.`
				});
				this.counts.versions++;
				// Each revision goes live; an open draft stays a draft.
				if (!(v === total && d.openDraft)) {
					await api.json(`/api/v1/definitions/${created.guid}/publish`, {
						method: 'POST',
						body: {}
					});
				}
			}
			for (const name of d.shareLinks ?? []) {
				await api.json(`/api/v1/definitions/${created.guid}/share-links`, {
					method: 'POST',
					body: { name }
				});
				this.counts.shareLinks++;
			}
			const secs = ((Date.now() - started) / 1000).toFixed(1);
			this.log(`  + ${d.name}${total ? ` (+${total} versions)` : ''} ${secs} s`);
		}
	}

	/** Stars and solves, each by the person the roster names. A refused solve is logged, not fatal. */
	async activity() {
		this.log('→ Stars and solves…');
		for (const d of this.company.definitions) {
			const guid = this.guids.get(d.name);
			for (const key of d.stars ?? []) {
				await (await this.s.as(key)).json(`/api/v1/me/starred/${guid}`, { method: 'PUT' });
			}
			for (const key of d.solves ?? []) {
				const res = await (
					await this.s.as(key)
				).request(`/api/v1/definitions/${guid}/solve`, {
					method: 'POST',
					headers: { 'content-type': 'application/json', accept: 'application/json' },
					body: JSON.stringify({ values: {} })
				});
				await res.arrayBuffer();
				if (res.ok) this.counts.solves++;
				else {
					this.counts.failedSolves++;
					this.log(`  ✗ solve of ${d.name} as ${key}: ${res.status}`);
				}
			}
		}
	}

	async openInvites() {
		for (const inv of this.company.invites) {
			const orgKey = orgOf(this.company, this.tenancy, inv.org);
			const api = await this.s.as(inv.invitedBy);
			await api.json(`/api/v1/orgs/${this.orgIds.get(orgKey)}/invites`, {
				method: 'POST',
				body: { email: inv.email, orgRole: inv.orgRole, permissions: [] }
			});
		}
	}

	async disable() {
		const api = await this.s.as(this.admin);
		for (const p of this.company.people.filter((x) => x.disabled)) {
			await api.json(`/api/admin/users/${this.userIds.get(p.key)}/disable`, { method: 'POST' });
		}
	}
}
