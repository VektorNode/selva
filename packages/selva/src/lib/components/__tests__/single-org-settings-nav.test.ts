import { describe, it, expect } from 'vitest';
import { settingsLinks, singleOrgSettingsNav, isActiveLink } from '../nav-items.js';

const base = {
	platformPermissions: [],
	orgPermissions: [],
	mayHoldApiTokens: false,
	enableSharing: false,
	auditAvailable: false
};

describe('single-org settings', () => {
	it('shows one Settings link, active across /admin and /team', () => {
		const links = settingsLinks({ platformPermissions: ['instance_admin'], tenancy: 'single' });
		expect(links.map((l) => l.label)).toEqual(['Settings']);
		expect(isActiveLink(links[0], '/team/projects')).toBe(true);
		expect(isActiveLink(links[0], '/admin/users/u1')).toBe(true);
	});

	it('keeps Team and Admin on a multi-org instance', () => {
		const links = settingsLinks({ platformPermissions: ['instance_admin'], tenancy: 'multi' });
		expect(links.map((l) => l.label)).toEqual(['Team', 'Admin']);
	});

	it('gives an instance admin one list with the instance page winning each overlap', () => {
		const nav = singleOrgSettingsNav({
			...base,
			platformPermissions: ['instance_admin'],
			auditAvailable: true
		});
		expect(nav.map((i) => [i.label, i.href])).toEqual([
			['General', '/admin'],
			['People', '/admin/users'],
			['Projects', '/team/projects'],
			['Reclaim', '/team/reclaim'],
			['Compute', '/admin/compute'],
			['Audit log', '/admin/audit'],
			['Organization', '/team/settings'],
			['System', '/admin/system']
		]);
	});

	it('keeps Projects active on a platform project page', () => {
		const nav = singleOrgSettingsNav({ ...base, platformPermissions: ['instance_admin'] });
		const active = nav.filter((i) => isActiveLink(i, '/admin/projects/p1'));
		expect(active.map((i) => i.label)).toEqual(['Projects']);
	});

	it('sends an org admin without instance rights to the org pages', () => {
		const nav = singleOrgSettingsNav({
			...base,
			orgPermissions: [
				'manage_org_members',
				'manage_projects',
				'manage_definitions',
				'manage_org_compute'
			]
		});
		const hrefs = nav.map((i) => i.href);
		expect(hrefs).toContain('/team/members');
		expect(hrefs).toContain('/team/compute');
		expect(hrefs.some((h) => h.startsWith('/admin'))).toBe(false);
	});

	it('lists Groups only when the data provider stores groups', () => {
		const orgAdmin = { ...base, orgPermissions: ['manage_org_members' as const] };
		expect(singleOrgSettingsNav(orgAdmin).map((i) => i.href)).not.toContain('/team/groups');
		expect(
			singleOrgSettingsNav({ ...orgAdmin, groupsAvailable: true }).map((i) => i.href)
		).toContain('/team/groups');
	});

	it('lists Directory only with a directory, and only for people admins', () => {
		const peopleAdmin = { ...base, platformPermissions: ['manage_instance_users' as const] };
		expect(singleOrgSettingsNav(peopleAdmin).map((i) => i.href)).not.toContain('/admin/directory');
		expect(
			singleOrgSettingsNav({ ...peopleAdmin, directoryAvailable: true }).map((i) => i.href)
		).toContain('/admin/directory');
		const orgAdmin = { ...base, orgPermissions: ['manage_org_members' as const] };
		expect(
			singleOrgSettingsNav({ ...orgAdmin, directoryAvailable: true }).map((i) => i.href)
		).not.toContain('/admin/directory');
	});
});
