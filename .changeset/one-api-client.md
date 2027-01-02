---
'@selvajs/selva': patch
---

When a request fails without an explanation from the server, such as a 502 from a proxy, every page now names what failed. Some showed "Unknown error" or the browser's own "Failed to fetch", and some on the Projects page showed nothing when the server could not be reached.
