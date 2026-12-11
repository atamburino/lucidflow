# Study canvas

A local MCP server + React Flow viewer that turns schemas, SQL, OpenAPI specs and outlines into visual canvases.
Built for visual learning (database design coursework) and for poking at API specs. The owner learns best from
visuals and short text: keep anything user-facing (tool output, explain lines, UI copy) short and plain.

## How it fits together

```
agent ──stdio──> src/server/mcp.ts ──> src/core/* (parse/import/explain) ──> ~/.study-canvas/*.json
                                                                                 │ fs.watch + SSE
browser <── http://localhost:4747 <── src/server/http.ts (static viewer + /api) ──┘
```

- `src/core/types.ts` – the canvas format. The single source of truth. Change it carefully; files on disk use it.
- `src/core/text.ts` – plain-text formats (schema + plan). Also `linkForeignKeys`, shared by all schema importers.
- `src/core/sql.ts` – CREATE TABLE parser (pragmatic, not a grammar).
- `src/core/openapi.ts` – OpenAPI 3 / Swagger 2 → canvas. `schemas` view and `endpoints` view.
- `src/core/explain.ts` – short explanations per node. Used by the viewer card AND the `explain_node` tool.
- `src/core/store.ts` – one JSON file per canvas. `STUDY_CANVAS_DIR` overrides the folder.
- `src/server/mcp.ts` – all MCP tools (registered with `McpServer.registerTool` + zod shapes).
- `src/server/http.ts` – viewer server, JSON API, live reload. Skips quietly if the port is taken.
- `viewer/` – Vite + React + `@xyflow/react` v13 + dagre layout. Imports `src/core/types.ts` and `explain.ts` directly.

## Commands

- `npm run build` – server (tsc → dist/) + viewer (vite → viewer/dist/)
- `npm test` – vitest. `test/mcp.test.ts` spawns `dist/server/index.js`, so build the server first.
- `npm run typecheck`
- `npm run dev:viewer` – hot reload for viewer work; proxies /api to a running server on 4747
- `npm run inspect` – MCP Inspector against the built server

## Rules

- stdout is the MCP protocol. Never `console.log` in server code; use `console.error`.
- Edge direction convention: for `one-many`, `from` is the "one" side and `to` is the "many" side (the table holding the FK).
  For `extends`, `from` is the parent. Markers in `viewer/src/flow.tsx` depend on this.
- Tool descriptions are prompts for other agents: say what the tool does, when to use it, and the format. Keep them tight.
- Tool results are text an agent reads. Prefer compact summaries over dumping JSON (see `summarize` in mcp.ts).
- Library versions are new (xyflow 13, zod 4, TS 7, vite 8, dagre 3). Check `node_modules/*/dist/*.d.ts` before
  assuming an API from older docs. Example: xyflow 13 has no `applyNodeChanges`; use `useNodesState`.
- Add a test with any parser or importer change.

## Known gaps / next up

1. Edges always leave from the right/bottom handle, so cycles (Owner.pets ↔ Pet.owner) loop across nodes.
   Add handles on both sides and pick the side facing the other node.
2. React Flow `<Controls>` buttons render without icons in the current styling. Check xyflow 13 control CSS.
3. Viewer can't edit text yet. Add a side panel that shows `canvas.source` and calls a `PUT /api/canvases/:id/text`.
4. Normalization view: show a table splitting 1NF → 2NF → 3NF as steps.
5. Quiz mode: hide edges, let the user guess relationships, reveal with `explain_node`.
6. MCP Apps: return the canvas as inline UI in clients that support it.
7. `import_openapi` only resolves local `#/...` refs. External file refs are reported as unknown schemas.
