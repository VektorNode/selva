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
- **A disabled user gets no new grants** from a group. Their existing rows stay, as for any
  disabled user.

### One provenance record, one overlap rule

Every managed row has a record: the **baseline** (what the row was by hand, or nothing) and the
**sources** that grant it (groups, identity-provider roles). The row holds the highest of the
baseline and all sources.

- **Several sources, one project: the highest role wins** (`editor` over `viewer`). Losing one
  source drops to what the rest grant, or to the baseline, or removes the row if there is neither.
- **A role set by hand before a source touched the row is the baseline.** A user who was a
  `viewer` by hand and gets `editor` from a group drops back to `viewer`, not out, when the group
  goes.
- **A hand edit of a managed row changes the baseline.** The rule lives in the membership core in
  `@selvajs/server`, not in the routes, so the API (`/api/v1/orgs/[orgId]/members`,
  `/api/v1/projects/[id]/members`), invite acceptance and the UI agree. The row shows the new
  effective role straight away.
- **Removing a managed row by hand is refused** (409, naming the source). Otherwise the next
  reconcile would silently add it back. To remove it, change the group.
- **Member lists show the source** ("via group F&E") next to the role, so an admin can see why a
  row looks the way it does.
- **A project grant needs org membership,** so a group with any project grant also makes its
  members org `member`, with the group as a source. Removing that org row never runs the
  org-removal cascade: the reconcile removes it only when no source, no baseline and no project
  membership of the user in that org is left.

- **The baseline keeps the role, not the permissions.** A role change by the reconcile resets the
  org permissions to the new role's defaults, as every role change does. A custom grant on a row
  that a group raises and later drops is gone and has to be set again.

Identity-provider roles that grant platform permissions follow the simpler rule in the Entra plan:
permissions are a set, and one held by hand is never recorded as provider-owned.

### One reconcile engine

The diff-and-apply step is the one the Entra plan introduces, `reconcileProvisionedAccess` in
`@selvajs/server`, with groups as a second source of desired grants next to identity-provider
roles.

It runs:

- when a group's members or grants change, for the affected users;
- when a group is deleted, for its former members;
- when a project is deleted, to drop the group grants that pointed at it;
- at sign-in, for groups whose membership comes from a directory;
- on an admin's "Refresh from directory".

### Members by hand or from a directory

- **Manual groups:** an admin adds and removes members. Works with every auth provider, including
  password users and externals.
- **Directory-linked groups:** the group points at an external group (`{ provider, externalId }`,
  for example an Entra group object id). Members come from the auth provider's `directory`
  capability and can't be edited in Selva. A directory refresh reads every linked group's
  members. A sign-in asks only which linked groups the signed-in user is in
  (for Entra `/me/memberOf`, direct memberships only, which `User.Read` covers) and updates that
  one user.
- **A group that only grants org `member` is an access group.** In the Entra plan, the linked
  groups decide who the directory refresh disables, so every Entra group assigned to the app
  should be linked here, if only as an access group.
- **Groups with hidden membership can't be linked:** a delegated call can't read their members.
- **Whoever manages the directory group hands out the grant.** In Entra a group's owners add
  members without IT. Link only groups whose membership the right people control, above all for a
  group that grants org `admin`.

### Storage is an optional store

- **`groups?: IGroupStore` on `IDataProvider`,** the same way `apiTokens?`, `auditQuery?` and
  `events?` are optional today. When it's absent, the group UI is hidden and nothing else changes.
- **The provenance record is a second optional store,** shared with the Entra plan's role grants,
  so both sources write one record.
- **`local` implements both** as JSON files under `DATA_PATH`, with conformance suites in
  `@selvajs/platform/testing` for any later implementation.
- **Supabase doesn't implement them yet** and is not changed by this plan. A later Supabase version
  needs tables with service-only writes and RLS that matches the access rules, like the existing
  `selva` tables.

### Who may manage groups

A group must never let someone hand out access they couldn't hand out directly. Otherwise an org
admin could put themselves in a group with `editor` on a private project they aren't on and skip
Reclaim, the audited way in.

- **Creating, renaming and deleting a group needs `manage_org_members`.** Groups are org-scoped,
  and a group is a way of managing org members.
- **Every change to members or grants needs the rights for everything the group grants:**
  `requireCanManage` for each project in it, and `canChangeOrgRole` when the group grants org
  `admin`. Removing someone from an admin group is a demotion, so it is owner-only like any other.
- **Linking a group to a directory group** counts as a change to its members.
- No new permission. If org admins need to delegate group management separately later, that is
  an added org permission, which the permission model allows.

### Privacy and audit

- Group membership is personal data. `onUserDeleted` removes the user from every group and from
  the provenance record. The [data-privacy](../../docs/self-hosting/concepts/data-privacy.md)
  inventory gets both stores.
- Group changes and reconcile writes emit audit events carrying `groupId`, `actorId` and affected
  `userId`s, never the member list or grant payload. Reconcile writes name the system as actor and
  the source that caused them.

### UI

- **Team → Groups** (single-org: under Settings): list, create, members, grants.
- **Member lists** on Team, People and project settings show the source of managed rows and
  refuse removal of them.
- **Person page** ([people-admin](people-admin.md)) lists the user's groups.

## Rejected

- **Groups as first-class grantees** in membership tables and `rules.ts`. Every access check, both
  data providers and the Supabase RLS policies (which mirror the access rules in SQL) would learn
  a second principal type. Large, and a merge-conflict magnet for every future access change.
- **Group-controlled rows that are read-only only in the UI.** The API would still accept edits,
  and the reconcile would fight them.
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
