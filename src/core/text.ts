/**
 * The plain-text formats. Cheapest way for an agent (or you) to describe a whole canvas.
 *
 * Schema:
 *   Student
 *     id pk int
 *     name text
 *     # a note
 *   Enrollment
 *     student_id pk fk > Student.id
 *
 * Plan (indent to nest, `A -> B: label` for extra arrows, `# note` under a line):
 *   Design a database
 *     Gather requirements
 *     Find entities
 *   Find entities -> Gather requirements: loops back
 */
import type { CanvasEdge, CanvasNode, ParseResult, Row } from "./types.js";
import { parseSql } from "./sql.js";

export function parseSchemaText(text: string): ParseResult {
  if (/create\s+table/i.test(text)) return parseSql(text);
  const nodes: CanvasNode[] = [];
  const warnings: string[] = [];
  let cur: CanvasNode | null = null;

  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) return;
    const s = line.trim();
    if (!/^\s/.test(line)) {
      if (s.startsWith("#")) return;
      const id = s.replace(/:$/, "");
      cur = { id, label: id, rows: [] };
      nodes.push(cur);
      return;
    }
    if (!cur) {
      warnings.push(`Line ${i + 1}: column before any table name`);
      return;
    }
    const node: CanvasNode = cur;
    if (s.startsWith("#")) {
      node.note = (node.note ? node.note + " " : "") + s.slice(1).trim();
      return;
    }
    const m = s.match(/(?:\bfk\s*)?(?:->|>)\s*(\w+)(?:\.(\w+))?/i);
    let rest = s;
    let fk: Row["fk"];
    if (m) {
      fk = { table: m[1], column: m[2] };
      rest = s.slice(0, m.index);
    }
    const tokens = rest.split(/\s+/).filter(Boolean);
    const name = tokens.shift() ?? "?";
    const type = tokens.filter((t) => !/^(pk|fk)$/i.test(t)).join(" ") || undefined;
    node.rows!.push({ name, type, pk: tokens.some((t) => /^pk$/i.test(t)) || undefined, fk });
  });

  return linkForeignKeys(nodes, warnings);
}

/** Turn row-level fk references into edges. Shared by text, SQL and OpenAPI importers. */
export function linkForeignKeys(nodes: CanvasNode[], warnings: string[] = []): ParseResult {
  const byId = new Map(nodes.map((n) => [n.id.toLowerCase(), n]));
  const edges: CanvasEdge[] = [];
  for (const n of nodes) {
    for (const r of n.rows ?? []) {
      if (!r.fk) continue;
      const parent = byId.get(r.fk.table.toLowerCase());
      if (!parent) {
        warnings.push(`${n.id}.${r.name} points to "${r.fk.table}", which isn't a table`);
        continue;
      }
      const pr =
        parent.rows?.find((x) => x.name.toLowerCase() === (r.fk!.column ?? "").toLowerCase()) ??
        parent.rows?.find((x) => x.pk) ??
        parent.rows?.[0];
      edges.push({
        id: `${parent.id}.${pr?.name ?? ""}->${n.id}.${r.name}`,
        from: parent.id,
        to: n.id,
        fromRow: pr?.name,
        toRow: r.name,
        kind: "one-many",
      });
    }
  }
  return { nodes, edges, warnings };
}

export function parsePlanText(text: string): ParseResult {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const byKey = new Map<string, CanvasNode>();
  const stack: { ind: number; n: CanvasNode }[] = [];
  const get = (title: string) => {
    const k = title.toLowerCase();
    let n = byKey.get(k);
    if (!n) {
      n = { id: title, label: title };
      byKey.set(k, n);
      nodes.push(n);
    }
    return n;
  };

  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const ind = raw.match(/^\s*/)![0].replace(/\t/g, "  ").length;
    const s = raw.trim();
    if (s.startsWith("#")) {
      const top = stack[stack.length - 1];
      if (top) top.n.note = (top.n.note ? top.n.note + " " : "") + s.slice(1).trim();
      continue;
    }
    const arrow = s.match(/^(.+?)\s*->\s*(.+?)(?:\s*:\s*(.+))?$/);
    if (arrow) {
      const a = get(arrow[1]);
      const b = get(arrow[2]);
      edges.push({ id: `${a.id}->${b.id}`, from: a.id, to: b.id, label: arrow[3], kind: "flow", extra: true });
      continue;
    }
    while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop();
    const n = get(s);
    const par = stack[stack.length - 1];
    if (par && !n.parent && par.n !== n) {
      n.parent = par.n.id;
      edges.push({ id: `${par.n.id}=>${n.id}`, from: par.n.id, to: n.id, kind: "flow" });
    }
    stack.push({ ind, n });
  }
  return { nodes, edges, warnings: [] };
}
