---
'@selvajs/selva': patch
'@selvajs/ui': patch
---

A panel now opens on its first visible tab even when that tab only becomes visible after the first render. Before, a tab hidden by a visibility rule at load was skipped for good: the next tab stayed active once the first one appeared.

A tab picked from the collapsed panel strip no longer overrides a tab the user picks afterwards.
