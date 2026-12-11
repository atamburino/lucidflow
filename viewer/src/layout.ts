import dagre from "@dagrejs/dagre";
import type { Canvas, CanvasNode } from "../../src/core/types";

export const TABLE_W = 230;
const ROW_H = 28;
const HEAD_H = 38;

/** Rough size so layout doesn't need a render pass. Nodes are styled to match. */
export function sizeOf(c: Canvas, n: CanvasNode) {
  if (c.kind === "schema") return { w: TABLE_W, h: HEAD_H + (n.rows?.length ?? 0) * ROW_H + 2 };
  return { w: Math.min(240, Math.max(90, n.label.length * 7.4 + 32)), h: n.label.length > 30 ? 58 : 40 };
}

/** Positions for every node that doesn't have a saved one (or all, if force). */
export function layout(c: Canvas, force = false): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};

  if (c.kind === "plan" && c.direction === "v") {
    // Outline tree: reads like a file explorer, scrolls well on a phone.
    const kids = new Map<string, CanvasNode[]>();
    c.nodes.forEach((n) => n.parent && kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]));
    let y = 0;
    const walk = (n: CanvasNode, depth: number) => {
      out[n.id] = { x: depth * 36, y };
      y += sizeOf(c, n).h + 14;
      (kids.get(n.id) ?? []).forEach((k) => walk(k, depth + 1));
    };
    c.nodes.filter((n) => !n.parent).forEach((n) => { walk(n, 0); y += 20; });
  } else {
    const g = new dagre.graphlib.Graph();
    g.setGraph({ rankdir: c.direction === "v" ? "TB" : "LR", nodesep: 36, ranksep: c.kind === "schema" ? 110 : 70 });
    g.setDefaultEdgeLabel(() => ({}));
    c.nodes.forEach((n) => { const s = sizeOf(c, n); g.setNode(n.id, { width: s.w, height: s.h }); });
    c.edges.forEach((e) => e.from !== e.to && !e.extra && g.setEdge(e.from, e.to));
    dagre.layout(g);
    c.nodes.forEach((n) => {
      const p = g.node(n.id);
      const s = sizeOf(c, n);
      out[n.id] = { x: p.x - s.w / 2, y: p.y - s.h / 2 };
    });
  }

  if (!force) c.nodes.forEach((n) => { if (n.position) out[n.id] = n.position; });
  return out;
}
