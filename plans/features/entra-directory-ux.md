# Entra directory admin: UX wishes

Requests collected while testing `/admin/directory` by hand against a real tenant. They
are **unfiled**: none of them has an issue yet, and none of them is in progress. When someone picks
one up, file an issue and replace the item with its link.

The reference is the Entra admin center's own pickers ("Gruppen auswählen", "Mitglieder
hinzufügen"). Admins already know them, so the closer Selva gets to them, the less there is to
explain.

## How it works today

Both cards on `/admin/directory` (`packages/selva/src/routes/admin/directory/+page.svelte`) are
a text field plus a **Search** button:

- Nothing shows until you type at least two characters and press Search.
- One request, up to 25 hits, no paging (`searchGroups` / `searchUsers` in
  `packages/providers/entra/src/directory.ts`, Graph `$search` with `$top=25`).
- Groups link one at a time; a person is added one at a time, and adding jumps straight to their
  user page.

## 1. Group picker like Entra's "Gruppen auswählen"

Card **Linked groups**, field "Find a directory group".

What the Entra picker does that Selva doesn't:

- **Opens with a list already loaded** (Entra shows the first 100, "100 Ergebnisse gefunden"),
  sorted by name, with no input needed.
- **Filters as you type** (debounced), no Search button.
- **Multi-select** with checkboxes, and a side panel "Ausgewählte Gruppen (n)" with a reset. One
  **Select** button links them all at once.
- **Rows you can't pick stay visible, greyed out, with the reason in place of the mail column.**
  Entra writes "Vom Verzeichnis synchronisierte Objekte sind nicht zulässig". For Selva that would be:
  - hidden membership (`hiddenMembership: true`, which `linkGroup` refuses with `forbidden` today);
  - already linked (`linked: true`, which the page already knows).
- Shows a second column (mail address) to tell apart groups with the same name. Entra's
  screenshot has two "ADA" rows.
- Scrolls through more than one page of results.

Open points for whoever builds it:

- Graph: listing without `$search` needs `$orderby=displayName` plus `$count=true` and
  `ConsistencyLevel: eventual`; paging through `@odata.nextLink`. `searchGroups` needs an "empty
  query" path and a cursor, and `/groups/search` currently rejects `q` under two characters.
- `mail` in `$select`, and the `hiddenMembership`/`linked` flags turned into a disabled reason.
- Linking several groups: one `POST /groups` per group, or a batch endpoint. Each link reads the
  members once, so a batch should report per-group failures and not stop at the first one.
- Dialog or inline list: Entra uses a side sheet. Pick a pattern from the design system
  (`docs/contributing/design-system.md`) and don't invent a new one.

## 2. Person picker for "Add a person"

Card **Add a person**, field "Find a person".

Same idea as item 1: a list that is there as soon as you open it and filters while you type,
instead of a text field with a Search button.

- Show display name, sign-in name (UPN) and mail, like the Entra user picker.
- People who already have a Selva account stay visible, greyed out, marked "already in Selva"
  (with a link to their user page) instead of being offered again.
- Optional: multi-select, to add several people before their first sign-in in one go. Then
  adding can't jump to one user page any more. A summary toast ("3 people added") plus links does
  the job.
- Optional: filter by group ("only members of SELVA Users"), since that is usually the reason
  for adding someone early.

Open point: listing all users of a large tenant up front costs Graph calls on every opening. Load
the first page (sorted by name) and page in more while scrolling, as Entra does. Don't load
everything.

## 3. Offer only who is assigned to the app

Applies to both pickers (items 1 and 2).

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
  `transitiveMembers`. The service principal id is found once from `ENTRA_CLIENT_ID`
  (`/servicePrincipals(appId='…')`).
- Permission: reading `appRoleAssignedTo` needs a scope the directory consent doesn't ask for today
  (`directory.ts` asks only for the three `*.ReadBasic.All`). Check the least-privileged
  delegated scope in the Graph docs before adding it. Adding a scope means asking for admin consent
  again.
- Cost: expanding every assigned group on every picker opening is many Graph calls. Build the
  allowed set once and cache it, like the refresh does, and filter the picker list against it.
  Do not expand on every keystroke.
- Searching inside the set: Graph cannot combine `$search` with "assigned to app". Either filter the
  cached set in Selva, or search Graph and drop hits outside the set. With the cache, the first is
  simpler and also gives the instant list from items 1 and 2.
- Relation to linked groups: today, linked groups decide who may use Selva. If the app assignment
  already decides that in Entra, check whether linked groups are still needed as a second
  allow list, or only as the source for role mapping (Team → Groups).

## Further wishes

<!-- Add new items here, same shape: where in the UI, what it should do, open points. -->
