---
'@selvajs/visualization': patch
'@selvajs/selva': patch
---

Metal no longer renders black after the layout swaps viewers (e.g. resizing the Rhino panel across the narrow breakpoint): a mesh still pointing at the previous viewer's disposed studio probe now gets the current one.
