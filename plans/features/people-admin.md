# People: one place to find a user and see their access

An instance admin complained that finding a person and seeing what they can reach is hard. Today it
is spread over four places that don't link to each other:

- `/admin/users`: instance permissions, plus the user's role in the **acting** org only.
- `/team/members`: one org's roster.
- Project settings: project members, one project at a time.
- `/admin/projects/[id]`: platform-project grants, one project at a time.

No page answers "what can Alice reach?" across orgs and projects.

## Shape

The nav entry is renamed People; the URL stays `/admin/users`, so tests, links and the route
classification keep working. Same gate: `manage_instance_users`.

**List.** One row per user: name, email, status (enabled / disabled / never signed in), last
sign-in, instance-permission badges, **every** org they belong to with their role, and their
projects (private ones the viewer isn't in counted). With `tenancy: 'single'` the org name and
filter drop away and only the role shows. Search covers name, email, id, org and project names. Filters: org, instance permission,
status. Clicking a row opens the user.

**Detail: `/admin/users/[id]`.** A page, not a drawer, so a user has a link an admin can
paste. Sections:

- **Identity**: email, id, created, last sign-in, disabled. Disable / delete live here.
- **Instance permissions**: editable, same rules as today (sole-admin lock, `instance_admin` needed
  to grant).
- **Organizations**: role and org permissions per org.
- **Projects**: grouped by org, with role and visibility. Private projects the viewing admin is
  not a member of show as a count ("+3 private projects"), never by name.
- **Platform grants**: direct user grants, plus grants reaching them through an org (labelled
  "via Acme").

## Where the logic lives

One core function in `@selvajs/server`, `getUserAccess(deps, ctx, userId)`, returning the detail
shape above. The page load and `GET /api/admin/users/[id]/access` both call it. Two copies of the
"which private projects get named" rule would drift, and that rule is the privacy line.

It composes existing reads, no new store methods:

- orgs: `listUserMemberships` (pages over orgs, one `getOrgMembersFor` per page)
- projects: `listProjects` per member org, then `getProjectMembersFor`
- grants: `listByProjects` over platform projects, matched on the user id and their org ids

The list's org column is built the other way round: `listAllOrgMembers` per org into a
`userId → memberships` map. This costs one roster read per org, not one membership walk per user.

## Privacy

Naming a private project to an admin who isn't a member breaks "private means private"
(permissions.md §4). The count keeps the promise and still tells the admin that access exists.
Reclaim stays the only way to see inside. Logs from the new code carry `actorId` and the target
`userId`, never the access summary.

## One page per person

Team → Members redirects to People for anyone holding `manage_instance_users`. People carries the
invite form and pending invites for the acting org, and the person page edits role, member
permissions and org removal there. Org admins without instance rights keep Team → Members; both
pages share `InvitesPanel`, the removal gate and the role rules.

Only the acting org is editable. `/api/v1/orgs/{orgId}/members/...` accepts only the acting org
and checks the actor's own role in it (`canChangeOrgRole`); `instance_admin` gets no bypass there.
Other orgs render read-only with a "switch to edit" note. Giving instance admins cross-org role
edits would be a rule change, not a UI one. On a single-org instance the acting org is the only
org, so everything is editable.

The sole-admin lock is computed per user on the detail page, from
`countInstanceAdminsExcluding(id)`.

## Project access on the person page

Role changes, removal and "add to a project" use `/api/v1/projects/{id}/members`, in any org the
user belongs to. Controls show where `requireCanManage` would pass: every project for an
`instance_admin`, otherwise projects the viewer owns. Private projects the viewer isn't in stay
unnamed, so they can be neither edited nor offered. Platform grants are still edited on the
platform project.

## Single-org instances: one Settings area

With `tenancy: 'single'` the header shows one Settings link instead of Team and Admin, and both
`/admin` and `/team` render the same side nav (`singleOrgSettingsNav`). Where both areas have a
page for the same thing (General, People, Compute) the instance page wins when the viewer may open
it. Routes don't move: each page keeps its own gate, so the merge is navigation only. Eyebrows and
tab titles read "Settings" there (`areaLabel`).

It keys off `tenancy`, not the live org count: a `multi` instance with one org today is meant to
get more, and its navigation shouldn't change shape when the second org appears.

## Rejected

- **Store methods that list a user's memberships in one query.** Faster, but each one needs a
  Supabase RPC plus RLS and a local-adapter version. Composing the existing reads is fine at
  instance scale. Revisit if the detail page gets slow on a large multi-tenant install.
- **A people × projects matrix.** Unreadable past a handful of projects, and it would name the
  private projects the count exists to hide.
- **A drawer for the detail view.** It can't be deep-linked, and "send me the link to that user"
  is the workflow behind the complaint.
