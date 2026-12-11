/**
 * OpenAPI 3.x / Swagger 2 importer.
 *
 * view "schemas"   -> schema canvas: each component schema is a table, properties are rows.
 *   prop: $ref          -> one-one edge   (Container --has one--> Target)
 *   prop: array of $ref -> one-many edge  (Container --has many--> Target)
 *   allOf: [$ref]       -> extends edge   (Parent --> Child, dashed)
 *   oneOf/anyOf $ref    -> one-one edge labeled "oneOf"/"anyOf"
 * view "endpoints" -> plan canvas: API -> tag -> "METHOD /path" -> request / response schemas.
 */
import { parse as parseYaml } from "yaml";
import type { CanvasEdge, CanvasNode, ParseResult, Row } from "./types.js";

type Json = Record<string, any>;

export function loadSpec(text: string): Json {
  const t = text.trim();
  return t.startsWith("{") ? JSON.parse(t) : parseYaml(t);
}

const refName = (ref: string) => decodeURIComponent(ref.split("/").pop()!);

function schemasOf(doc: Json): Record<string, Json> {
  return doc.components?.schemas ?? doc.definitions ?? {};
}

function describeType(s: Json | undefined): string {
  if (!s) return "";
  if (s.$ref) return refName(s.$ref);
  if (s.type === "array") return describeType(s.items) + "[]";
  if (s.enum) {
    const vals = s.enum.slice(0, 3).join("|");
    return `enum(${vals}${s.enum.length > 3 ? "|…" : ""})`;
  }
  const t = Array.isArray(s.type) ? s.type.filter((x: string) => x !== "null").join("|") : s.type;
  if (s.oneOf || s.anyOf) return (s.oneOf ? "oneOf" : "anyOf");
  return [t ?? (s.properties ? "object" : "any"), s.format].filter(Boolean).join(":");
}

export function importOpenApi(doc: Json, view: "schemas" | "endpoints" = "schemas"): ParseResult {
  return view === "endpoints" ? endpointsView(doc) : schemasView(doc);
}

function schemasView(doc: Json): ParseResult {
  const schemas = schemasOf(doc);
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const warnings: string[] = [];
  const names = new Set(Object.keys(schemas));
  if (!names.size) warnings.push("No components.schemas (or definitions) found in the spec.");

  const addEdge = (e: Omit<CanvasEdge, "id">) => {
    if (!names.has(e.from) || !names.has(e.to)) {
      warnings.push(`Reference to unknown schema: ${names.has(e.from) ? e.to : e.from}`);
      return;
    }
    edges.push({ ...e, id: `${e.from}.${e.fromRow ?? ""}-${e.kind}->${e.to}` });
  };

  for (const [name, schema] of Object.entries(schemas)) {
    const rows: Row[] = [];
    const parts: Json[] = [schema, ...(schema.allOf ?? [])];
    for (const part of parts) {
      if (part.$ref && part !== schema) {
        addEdge({ from: refName(part.$ref), to: name, kind: "extends", label: "extends" });
        continue;
      }
      const required = new Set<string>(part.required ?? []);
      for (const [prop, ps] of Object.entries<Json>(part.properties ?? {})) {
        rows.push({ name: prop, type: describeType(ps), required: required.has(prop) || undefined });
        const direct = ps.$ref ?? ps.allOf?.[0]?.$ref;
        if (direct) addEdge({ from: name, to: refName(direct), fromRow: prop, kind: "one-one" });
        if (ps.type === "array" && ps.items?.$ref)
          addEdge({ from: name, to: refName(ps.items.$ref), fromRow: prop, kind: "one-many" });
        for (const key of ["oneOf", "anyOf"] as const)
          for (const alt of ps[key] ?? [])
            if (alt.$ref) addEdge({ from: name, to: refName(alt.$ref), fromRow: prop, kind: "one-one", label: key });
      }
    }
    for (const key of ["oneOf", "anyOf"] as const)
      for (const alt of schema[key] ?? [])
        if (alt.$ref) addEdge({ from: name, to: refName(alt.$ref), kind: "one-one", label: key });

    const idRow = rows.find((r) => r.name === "id");
    if (idRow) idRow.pk = true;
    const note = [schema.description, !rows.length && !schema.allOf ? `Type: ${describeType(schema)}` : ""]
      .filter(Boolean)
      .join(" ");
    nodes.push({ id: name, label: name, rows, note: note || undefined });
  }
  return { nodes, edges, warnings };
}

function endpointsView(doc: Json): ParseResult {
  const nodes: CanvasNode[] = [];
  const edges: CanvasEdge[] = [];
  const title = doc.info?.title ?? "API";
  const ids = new Set<string>();
  const add = (label: string, parent?: string, note?: string) => {
    let id = label;
    for (let i = 2; ids.has(id); i++) id = `${label} (${i})`;
    ids.add(id);
    nodes.push({ id, label, parent, note });
    if (parent) edges.push({ id: `${parent}=>${id}`, from: parent, to: id, kind: "flow" });
    return id;
  };
  const root = add(title, undefined, doc.info?.description);
  const tags = new Map<string, string>();
  const methods = ["get", "post", "put", "patch", "delete"];

  for (const [path, item] of Object.entries<Json>(doc.paths ?? {})) {
    for (const method of methods) {
      const op = item[method];
      if (!op) continue;
      const tag = op.tags?.[0] ?? path.split("/").filter(Boolean)[0] ?? "root";
      if (!tags.has(tag)) tags.set(tag, add(tag, root));
      const opId = add(`${method.toUpperCase()} ${path}`, tags.get(tag), op.summary ?? op.description);
      const body = op.requestBody?.content?.["application/json"]?.schema ?? op.parameters?.find((p: Json) => p.in === "body")?.schema;
      if (body) add(`body: ${describeType(body)}`, opId);
      for (const [code, res] of Object.entries<Json>(op.responses ?? {})) {
        const s = res.content?.["application/json"]?.schema ?? res.schema;
        if (s) add(`${code}: ${describeType(s)}`, opId);
      }
    }
  }
  return { nodes, edges, warnings: [] };
}
