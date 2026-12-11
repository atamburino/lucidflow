# Study canvas

Give any agent tools to draw schemas, SQL, OpenAPI specs and plans as interactive canvases.
Open the viewer in your browser and watch them appear.

## Setup

```bash
npm install
npm run build
```

### Claude Code

```bash
claude mcp add study-canvas -- node /absolute/path/to/study-canvas/dist/server/index.js
```

### Claude Desktop / Cursor (JSON config)

```json
{
  "mcpServers": {
    "study-canvas": {
      "command": "node",
      "args": ["/absolute/path/to/study-canvas/dist/server/index.js"]
    }
  }
}
```

The viewer runs at **http://localhost:4747** while any agent has the server running.

## Try it

Ask your agent:

- "Make a study canvas of a library database: books, authors, members, loans."
- "Import our openapi.yaml into study canvas, schemas view." (Works with the same spec your codegen uses.)
- "Import the endpoints view too."
- "Explain the Loan table from my study canvas."

## Tools

| Tool | What it does |
| --- | --- |
| `create_canvas` | New canvas, optionally from the text format in one call |
| `set_canvas_text` | Rebuild a canvas from text, keeping positions |
| `upsert_nodes` / `add_edges` / `remove` | Small edits |
| `import_sql` | CREATE TABLE statements → ER diagram |
| `import_openapi` | Spec (text, file or URL) → schema diagram or endpoint map |
| `explain_node` | Short plain-language explanation of one node |
| `get_canvas` / `list_canvases` / `open_canvas` | Read and link |
| `update_canvas` / `delete_canvas` | Rename, flip direction, delete |

## Text format

```
Student
  id pk int
  name text
Enrollment
  student_id pk fk > Student.id
  # notes start with #
```

Plans: one idea per line, indent to nest, `A -> B: label` for extra arrows.

## Settings

- `STUDY_CANVAS_DIR` – where canvases live (default `~/.study-canvas`)
- `STUDY_CANVAS_PORT` – viewer port (default 4747)
- `STUDY_CANVAS_NO_HTTP=1` – run tools only, no viewer
