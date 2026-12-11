/**
 * Short, plain-language explanations of a node. Used by the viewer's tap card and the
 * explain_node MCP tool. Keep each line short: this exists because walls of text don't land.
 */
import type { Canvas } from "./types.js";

export function explainNode(canvas: Canvas, nodeId: string): string[] {
  const n = canvas.nodes.find((x) => x.id === nodeId);
  if (!n) return [`No node called "${nodeId}".`];
  const lines: string[] = [];
  if (n.note) lines.push(n.note);
  const out = canvas.edges.filter((e) => e.from === n.id && e.to !== n.id);
  const inc = canvas.edges.filter((e) => e.to === n.id && e.from !== n.id);

  if (canvas.kind === "plan") {
    if (inc.length) lines.push(`Comes from: ${inc.map((e) => e.from).join(", ")}`);
    if (out.length) lines.push(`Leads to: ${out.map((e) => e.to).join(", ")}`);
    return lines;
  }

  const pks = (n.rows ?? []).filter((r) => r.pk).map((r) => r.name);
  lines.push(
    pks.length
      ? `Each row is identified by ${pks.join(" + ")}${pks.length > 1 ? " (a composite key)" : ""}.`
      : "No primary key yet. Every table needs one."
  );

  const fkParents = [...new Set(inc.filter((e) => e.kind === "one-many" && e.toRow).map((e) => e.from))];
  if (fkParents.length >= 2 && !out.length)
    lines.push(`Bridge table: it turns ${fkParents[0]} and ${fkParents[1]} into a many-to-many.`);

  for (const e of inc) {
    if (e.kind === "extends") lines.push(`Extends ${e.from}, so it has all of ${e.from}'s fields too.`);
    else if (e.kind === "one-many" && e.toRow) lines.push(`Each ${n.id} belongs to one ${e.from} through ${e.toRow}.`);
    else if (e.kind === "one-many") lines.push(`A ${e.from} can hold many ${n.id}.`);
    else lines.push(`Used inside ${e.from}${e.fromRow ? ` as ${e.fromRow}` : ""}.`);
  }
  for (const e of out) {
    if (e.kind === "extends") lines.push(`${e.to} builds on this.`);
    else if (e.kind === "one-many") lines.push(`One ${n.id} can have many ${e.to}${e.fromRow ? ` (${e.fromRow})` : ""}.`);
    else lines.push(`Has one ${e.to}${e.fromRow ? ` as ${e.fromRow}` : ""}.`);
  }
  for (const e of canvas.edges.filter((e) => e.from === n.id && e.to === n.id))
    lines.push(`Points at itself through ${e.toRow ?? e.fromRow ?? "a column"}, like an employee's manager.`);
  return lines;
}
