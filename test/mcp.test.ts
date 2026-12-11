/** End-to-end: spawn the built server over stdio and call tools like an agent would. Run `npm run build:server` first. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const textOf = (r: any) => r.content.map((c: any) => c.text).join("\n");
let client: Client;

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "study-canvas-"));
  client = new Client({ name: "test", version: "0" });
  await client.connect(new StdioClientTransport({
    command: "node",
    args: [fileURLToPath(new URL("../dist/server/index.js", import.meta.url))],
    env: { ...process.env, STUDY_CANVAS_DIR: dir, STUDY_CANVAS_NO_HTTP: "1" } as Record<string, string>,
  }));
});
afterAll(() => client?.close());

describe("mcp", () => {
  it("lists tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(["create_canvas", "import_openapi", "explain_node"]));
  });

  it("creates, edits and explains a canvas", async () => {
    const c = await client.callTool({ name: "create_canvas", arguments: { title: "Uni", kind: "schema", text: "Student\n  id pk\nCourse\n  id pk" } });
    expect(textOf(c)).toMatch(/id: uni/);
    await client.callTool({ name: "upsert_nodes", arguments: { id: "uni", nodes: [{ id: "Enrollment", rows: [
      { name: "student_id", pk: true, fk: { table: "Student", column: "id" } },
      { name: "course_id", pk: true, fk: { table: "Course", column: "id" } },
    ] }] } });
    const s = textOf(await client.callTool({ name: "get_canvas", arguments: { id: "uni" } }));
    expect(s).toMatch(/Student\.id -\[one-many\]-> Enrollment\.student_id/);
    const ex = textOf(await client.callTool({ name: "explain_node", arguments: { id: "uni", nodeId: "Enrollment" } }));
    expect(ex).toMatch(/Bridge table/);
  });

  it("imports an OpenAPI file", async () => {
    const path = fileURLToPath(new URL("./fixtures/petstore.yaml", import.meta.url));
    const r = textOf(await client.callTool({ name: "import_openapi", arguments: { path } }));
    expect(r).toMatch(/3 nodes and 3 edges/);
  });
});
