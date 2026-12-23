---
'@selvajs/schemas': minor
'@selvajs/selva': minor
---

The schema says which inputs take a list or a tree. The plugin saved `inputStructure: "item"` for every input; from schema 2.24.0 it follows the param, and `atMost` is saved for every input. Comparing with a version saved before that reports no structure change, since the older schema never knew. Update Selva before the Selva plugin on the Compute server: an older Selva refuses a schema from the newer plugin.

The MCP form text names inputs that take a list, with their limit, or a data tree. In the solve view, checklists and lists holding one value keep their control. A number or text list holding several values no longer gets one, since solving from the view sent it as one broken value.
