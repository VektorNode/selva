---
'@selvajs/selva': patch
'@selvajs/ui': patch
---

Single-org instances now have one Projects page: instance admins see and create platform projects there instead of on a separate page. With several orgs, Admin → Platform projects still lists them across all orgs, and Team → Projects no longer repeats them. The delete button only appears on projects you may delete, and project links open the right project when two orgs use the same slug.
