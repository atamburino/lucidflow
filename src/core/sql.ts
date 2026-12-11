/** Minimal CREATE TABLE parser. Handles inline and table-level PRIMARY KEY / FOREIGN KEY. Not a full SQL grammar. */
import type { CanvasNode, ParseResult } from "./types.js";
import { linkForeignKeys } from "./text.js";

const clean = (s: string) => s.replace(/[`"\[\]]/g, "").split(".").pop()!.trim();

function splitTopLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let buf = "";
  for (const ch of body) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(buf);
      buf = "";
    } else buf += ch;
  }
  parts.push(buf);
  return parts.map((p) => p.trim().replace(/\s+/g, " ")).filter(Boolean);
}

export function parseSql(sql: string): ParseResult {
  const nodes: CanvasNode[] = [];
  const warnings: string[] = [];
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."`\[\]]+)\s*\(/gi;
  let m: RegExpExecArray | null;

  while ((m = re.exec(sql))) {
    let depth = 1;
    let i = re.lastIndex;
    const start = i;
    while (i < sql.length && depth) {
      if (sql[i] === "(") depth++;
      else if (sql[i] === ")") depth--;
      i++;
    }
    re.lastIndex = i;
    const node: CanvasNode = { id: clean(m[1]), label: clean(m[1]), rows: [] };
    nodes.push(node);
    const row = (name: string) => node.rows!.find((r) => r.name.toLowerCase() === name.toLowerCase());

    for (const p of splitTopLevel(sql.slice(start, i - 1))) {
      let x: RegExpMatchArray | null;
      if ((x = p.match(/^(?:constraint \S+ )?primary key ?\(([^)]+)\)/i))) {
        x[1].split(",").forEach((c) => {
          const r = row(clean(c));
          if (r) r.pk = true;
        });
        continue;
      }
      if ((x = p.match(/^(?:constraint \S+ )?foreign key ?\(([^)]+)\) references ([\w."`\[\]]+) ?\(([^)]+)\)/i))) {
        const r = row(clean(x[1].split(",")[0]));
        if (r) r.fk = { table: clean(x[2]), column: clean(x[3].split(",")[0]) };
        continue;
      }
      if (/^(constraint|unique|check|index|key)\b/i.test(p)) continue;
      const words = p.split(" ");
      const ref = p.match(/references ([\w."`\[\]]+) ?(?:\(([^)]+)\))?/i);
      node.rows!.push({
        name: clean(words[0]),
        type: words[1]?.toLowerCase(),
        pk: /primary key/i.test(p) || undefined,
        required: /not null/i.test(p) || undefined,
        fk: ref ? { table: clean(ref[1]), column: ref[2] ? clean(ref[2]) : undefined } : undefined,
      });
    }
  }
  if (!nodes.length) warnings.push("Found CREATE TABLE but could not read any tables.");
  return linkForeignKeys(nodes, warnings);
}
