# Groups

Every org membership, project membership and platform-project grant targets one user. Putting
thirty people on five projects is a hundred and fifty clicks, and when someone changes team, an
admin has to remember every project they were on.

A **group** is a named set of users with a set of grants. Selva turns it into ordinary
per-user memberships, so nothing that checks access learns about groups.

Groups work on their own (members picked by hand) and are the target for directory groups such as
Entra's ([entra-provider](entra-provider.md)).

## Decisions

### Groups expand into user memberships

- **A group holds:** name, members, and grants: an org role (`admin` or `member`) and project
  roles (`editor` or `viewer` per project).
- **Members get real rows.** For each member, Selva writes the `OrgMember` and `ProjectMember`
  rows the group's grants imply, and records that the group put them there.
- **`rules.ts`, the guards, both data providers' membership tables and Supabase RLS stay as they
  are.** A request is checked against user rows exactly as today.
- **Owner is never granted by a group.** `owner` carries the last-owner invariants for orgs and
  projects, and losing it because someone left a group would break them.

### Who wins when grants overlap

- **Several groups, one project: the highest role wins** (`editor` over `viewer`). Leaving one
  group drops to what the remaining groups grant, or removes the row if none do.
- **A role set by hand before a group touched the row is kept as the baseline.** A user who was a
  `viewer` by hand and gets `editor` from a group drops back to `viewer`, not out, when the group
  goes.
- **Rows a group controls are read-only in the member lists,** labelled "via group F&E". To change
  them, change the group. The alternative, letting a manual edit and the group fight over one
  row, gives results nobody can predict.
- **A project grant needs org membership,** so a group with any project grant also makes its
  members org `member`, recorded as group-owned. That org row is only removed when no group and no
  manual project membership needs it any more.

### One reconcile engine

The diff-and-apply step is the one the Entra plan introduces, `reconcileProvisionedAccess` in
`@selvajs/server`, with groups as a second source of desired grants next to identity-provider
roles. One engine means one provenance record and one set of overlap rules.

It runs:

- when a group's members or grants change, for the affected users;
- when a group is deleted, for its former members;
- at sign-in and session refresh, for groups whose membership comes from a directory;
- on an admin's "Refresh from directory".

### Members by hand or from a directory

- **Manual groups:** an admin adds and removes members. Works with every auth provider, including
  password users and externals.
- **Directory-linked groups:** the group points at an external group (`{ provider, externalId }`,
  for example an Entra group object id). Members come from the auth provider's `directory`
  capability and can't be edited in Selva. A sign-in updates that one user's memberships; a
  directory refresh updates everyone.

### Storage is an optional store

- **`groups?: IGroupStore` on `IDataProvider`,** the same way `apiTokens?`, `auditQuery?` and
  `events?` are optional today. When it's absent, the group UI is hidden and nothing else changes.
- **`local` implements it** as `groups.json` (groups, members, grants, provenance), with a
  conformance suite in `@selvajs/platform/testing` for any later implementation.
- **Supabase doesn't implement it yet** and is not changed by this plan. A later Supabase version
  needs tables with service-only writes and RLS that matches the access rules, like the existing
  `selva` tables.

### Who may manage groups

- **Creating, renaming, deleting a group and editing its members needs `manage_org_members`.**
  Groups are org-scoped, and a group is a way of managing org members.
- **Granting a group a project role needs the same right as adding a member to that project**
  (`requireCanManage`). A group must not become a way around project ownership.
- No new permission. If org admins need to delegate group management separately later, that is
  an added org permission, which the permission model allows.

### Privacy and audit

- Group membership is personal data. `onUserDeleted` removes the user from every group and from
  the provenance record. The [data-privacy](../../docs/self-hosting/concepts/data-privacy.md)
  inventory gets the group store.
- Group changes emit audit events carrying `groupId`, `actorId` and affected `userId`s, never the
  member list or grant payload.

### UI

- **Team → Groups** (single-org: under Settings): list, create, members, grants.
- **Member lists** on Team, People and project settings show group-owned rows with their source
  and without edit controls.
- **Person page** ([people-admin](people-admin.md)) lists the user's groups.

## Rejected

- **Groups as first-class grantees** in membership tables and `rules.ts`. Every access check, both
  data providers and the Supabase RLS policies (which mirror the access rules in SQL) would learn
  a second principal type. Large, and a merge-conflict magnet for every future access change.
- **Nested groups.** Reconcile turns into a graph walk with cycles to guard, and Entra app
  assignment doesn't nest either. Flat groups cover the need.
- **Groups granting platform permissions.** Groups are org-scoped and platform permissions are
  instance-wide; mixing the two scopes is what the permission model forbids. Instance rights come
  from manual grants or identity-provider roles.
- **Groups granting `owner`.** See above.

## Open questions

- **Platform-project grants through groups.** Same mechanism, materialized as user grants. Left out
  until someone needs it.
- **Multi-tenant instances:** a group belongs to one org. Whether a directory group may be linked
  from several orgs at once.
- **Supabase implementation:** when, and whether the provenance record belongs in the same tables.
