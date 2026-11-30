---
'@selvajs/selva': minor
'@selvajs/server': minor
---

**Finding people and seeing their access is now in one place.**

- **People replaces Admin → Users.** Each row shows the person's role, instance permissions, projects and last sign-in. Search matches name, email, ID, organization and project, and you can filter by organization, instance permission and status.
- **Every person has their own page** with a link you can share. It shows their organizations, projects and platform project grants.
- **Manage access from that page.** Change instance permissions, and their role, permissions or membership in your current organization. Add them to projects, remove them, or change what they can do in each. Instance admins can do this for any project listed; others only for projects they own.
- **Invites moved to People.** Team → Members now redirects there for anyone who can manage instance users. Organization admins without that permission keep Team → Members.
- **Private projects stay private.** If you aren't a member of one, People counts it but doesn't show its name or let you change it.
- **One Settings area on single-organization instances** (`tenancy: 'single'`). Admin and Team merge into one menu, and organization filters and labels are hidden. Multi-organization instances keep both areas.

For integrators: `GET /api/admin/users/{id}/access` returns a person's access, and `@selvajs/server/organizations` adds `getUserAccess`, `listMembershipsByUser` and `listProjectsByUser`.
