# Entra directory admin: UX wishes

Requests collected while testing `/admin/directory` by hand against a real tenant. They
are **unfiled**: none of them has an issue yet, and none of them is in progress. When someone picks
one up, file an issue and replace the item with its link.

The reference is the Entra admin center's own pickers ("Gruppen auswählen", "Mitglieder
hinzufügen"). Admins already know them, so the closer Selva gets to them, the less there is to
explain.

## Person picker: filter by group

Card **Add a person**, the "Choose people…" dialog.

A filter "only members of SELVA Users", since that is usually the reason for adding someone
early. Overlaps with the next item: if the picker only offers who is assigned to the app, this
filter matters less.

## Offer only who is assigned to the app

Applies to both pickers on `/admin/directory`.

The pickers should not offer the whole tenant, only principals that are assigned to Selva's
enterprise application ("Benutzer und Gruppen" on the app), directly or through a group:

- users assigned directly;
- groups assigned directly;
- users who are direct members of an assigned group.

Nested groups and their members are **not** offered. Entra doesn't let them in either: assigning a
group to an app covers its direct members only, and with "Assignment required" on, a member of a
nested group cannot sign in. Offering them would let an admin pick people Entra then turns away.
Decided 2026-12-03, after weighing "show nested members with a hint" and rejecting it.

Everyone else does not appear at all. They are not shown greyed out either: Selva is not their app.

Open points for whoever builds it:

- Graph: the assignments come from `GET /servicePrincipals/{id}/appRoleAssignedTo`
  (`principalType` User or Group). Each assigned group expands through
  `GET /groups/{id}/members/microsoft.graph.user`, the direct members only, not
  `transitiveMembers`. No lookup of the service principal id is needed:
  `/servicePrincipals(appId='…')/appRoleAssignedTo` addresses it by `ENTRA_CLIENT_ID`.
- Permission: the least-privileged delegated scope for `appRoleAssignedTo` is
  `Application.Read.All`, and delegated access also needs the admin to hold an Entra role
  (Directory Readers or higher). The consent today asks only for the three `*.ReadBasic.All`.
  Ways around the role, weighed on 2026-12-03 and not decided: the application permission
  `Application.Read.All` read with Selva's own client credentials; members of the linked groups
  as a stand-in for the assignment (no new permission, misses users assigned without a group);
  a custom role scoped to this one enterprise app (needs Entra ID P1).
- Cost: expanding every assigned group on every picker opening is many Graph calls. Build the
  allowed set once and cache it, like the refresh does, and filter the picker list against it.
  Do not expand on every keystroke.
- Searching inside the set: Graph cannot combine `$search` with "assigned to app". Either filter the
  cached set in Selva, or search Graph and drop hits outside the set. With the cache, the first is
  simpler and keeps the pickers' instant list.
- Relation to linked groups: today, linked groups decide who may use Selva. If the app assignment
  already decides that in Entra, check whether linked groups are still needed as a second
  allow list, or only as the source for role mapping (Team → Groups).

## Further wishes

<!-- Add new items here, same shape: where in the UI, what it should do, open points. -->
