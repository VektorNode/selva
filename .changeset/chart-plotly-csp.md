---
'@selvajs/selva': patch
'@selvajs/ui': patch
---

Chart outputs render in the web app again. The Content-Security-Policy did not allow `cdn.plot.ly`, so the browser blocked Plotly and every chart failed, showing "Cannot read properties of undefined (reading 'react')" from the second render on. The policy now allows that host, and Plotly stays pinned by its integrity hash.

A script that fails to load no longer counts as loaded on the next try, and a chart whose Plotly is missing after loading reports that it could not render instead of a JavaScript error.
