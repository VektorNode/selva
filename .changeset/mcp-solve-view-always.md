---
'@selvajs/selva': patch
'@selvajs/mcp': patch
---

The `selva_solve` 3D view now shows its form and geometry in Claude even when the client's declared capabilities leave out MCP Apps. Before, the server dropped the view's data for such clients, and Claude still drew the view, which then showed only the result text.
