import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { explainNode, importOpenApi, loadSpec, parsePlanText, parseSchemaText, parseSql, type Canvas } from "../src/core/index.js";

const SCHEMA = `Student
  id pk int
  name text
Course
  id pk int
Enrollment
  student_id pk fk > Student.id
  course_id pk fk > Course.id
  # one student in one course`;

const asCanvas = (kind: Canvas["kind"], r: ReturnType<typeof parseSchemaText>): Canvas =>
  ({ id: "t", title: "t", kind, direction: "h", nodes: r.nodes, edges: r.edges, updatedAt: "" });

describe("schema text", () => {
  it("parses tables, keys and foreign keys", () => {
    const r = parseSchemaText(SCHEMA);
    expect(r.nodes.map((n) => n.id)).toEqual(["Student", "Course", "Enrollment"]);
    expect(r.edges).toHaveLength(2);
    expect(r.edges[0]).toMatchObject({ from: "Student", to: "Enrollment", fromRow: "id", toRow: "student_id", kind: "one-many" });
    expect(r.nodes[2].note).toBe("one student in one course");
  });

  it("warns about missing tables", () => {
    expect(parseSchemaText("A\n  b_id fk > B.id").warnings[0]).toMatch(/B/);
  });

  it("explains a bridge table", () => {
    const lines = explainNode(asCanvas("schema", parseSchemaText(SCHEMA)), "Enrollment");
    expect(lines.join(" ")).toMatch(/Bridge table/);
    expect(lines.join(" ")).toMatch(/composite key/);
  });
});

describe("sql", () => {
  it("reads inline and table-level keys", () => {
    const r = parseSql(`
      CREATE TABLE dept (id INT PRIMARY KEY, name VARCHAR(50) NOT NULL);
      CREATE TABLE emp (
        id INT, dept_id INT REFERENCES dept(id), manager_id INT,
        PRIMARY KEY (id),
        CONSTRAINT fk_m FOREIGN KEY (manager_id) REFERENCES emp(id)
      );`);
    expect(r.nodes.map((n) => n.id)).toEqual(["dept", "emp"]);
    expect(r.nodes[1].rows!.find((x) => x.name === "id")!.pk).toBe(true);
    expect(r.edges.map((e) => `${e.from}->${e.to}.${e.toRow}`)).toEqual(["dept->emp.dept_id", "emp->emp.manager_id"]);
  });
});

describe("plan text", () => {
  it("nests by indent and adds extra arrows", () => {
    const r = parsePlanText("Root\n  A\n    A1\n  B\nB -> A: back");
    expect(r.nodes.find((n) => n.id === "A1")!.parent).toBe("A");
    expect(r.edges.filter((e) => e.extra)).toHaveLength(1);
  });
});

describe("openapi", () => {
  const doc = loadSpec(readFileSync(new URL("./fixtures/petstore.yaml", import.meta.url), "utf8"));

  it("maps schemas, refs, arrays and allOf", () => {
    const r = importOpenApi(doc, "schemas");
    expect(r.nodes.map((n) => n.id).sort()).toEqual(["NewPet", "Owner", "Pet"]);
    const kinds = r.edges.map((e) => `${e.from}-${e.kind}->${e.to}`).sort();
    expect(kinds).toEqual(["NewPet-extends->Pet", "Owner-one-many->Pet", "Pet-one-one->Owner"]);
    expect(r.nodes.find((n) => n.id === "Pet")!.rows!.find((x) => x.name === "id")).toMatchObject({ pk: true, required: true });
  });

  it("builds an endpoints plan", () => {
    const r = importOpenApi(doc, "endpoints");
    expect(r.nodes.map((n) => n.label)).toContain("POST /pets");
    expect(r.nodes.map((n) => n.label)).toContain("body: NewPet");
    expect(r.nodes.map((n) => n.label)).toContain("200: Pet[]");
  });
});
