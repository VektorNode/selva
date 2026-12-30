---
'@selvajs/ui': minor
'@selvajs/selva': minor
---

A definition page says when results are missing because the Compute server lacks a plugin, and names the plugin. Before, the page could stay blank with only a warning count in the footer. The notice goes away once the plugin is installed and the definition solves again.

`@selvajs/ui`: `ComputeApp` takes `missingPlugins`, the names in a version's `inventorySummary.missingPlugins`.
