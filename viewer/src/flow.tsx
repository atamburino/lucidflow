import { BaseEdge, getBezierPath, getSmoothStepPath, Handle, Position, type EdgeProps, type Node, type Edge, type NodeProps } from "@xyflow/react";
import type { CanvasEdge, CanvasNode, Direction } from "../../src/core/types";

export type TableData = { node: CanvasNode; dir: Direction; dim: boolean; hl: string[] };
export type PlanData = { node: CanvasNode; dir: Direction; dim: boolean; depth: number; outline: boolean };
export type RelData = { edge: CanvasEdge; on: boolean; dim: boolean; elbow: boolean };

const hidden = { opacity: 0, width: 6, height: 6, minWidth: 0, minHeight: 0, border: 0 };

export function TableNode({ data, selected }: NodeProps<Node<TableData>>) {
  const { node, dir, dim, hl } = data;
  const h = dir === "h";
  return (
    <div className={`tbl${selected ? " sel" : ""}${dim ? " dim" : ""}`}>
      <Handle id="n-t" type="target" position={h ? Position.Left : Position.Top} style={hidden} />
      <Handle id="n-s" type="source" position={h ? Position.Right : Position.Bottom} style={hidden} />
      <div className="tbl-h">{node.label}{node.note && <span className="dot" />}</div>
      {node.rows?.map((r) => (
        <div key={r.name} className={`row${hl.includes(r.name) ? " hl" : ""}${r.pk ? " pk" : ""}`}>
          {h && <Handle id={`${r.name}-t`} type="target" position={Position.Left} style={hidden} />}
          <span className="k">{r.pk ? "PK" : r.fk ? "FK" : ""}</span>
          <span className="cn">{r.name}{r.required && !r.pk ? <span className="req">*</span> : null}</span>
          <span className="ty">{r.type}</span>
          {h && <Handle id={`${r.name}-s`} type="source" position={Position.Right} style={hidden} />}
        </div>
      ))}
    </div>
  );
}

export function PlanNode({ data, selected }: NodeProps<Node<PlanData>>) {
  const { node, dir, dim, depth, outline } = data;
  return (
    <div className={`plan d${Math.min(depth, 2)}${selected ? " sel" : ""}${dim ? " dim" : ""}`}>
      <Handle id="n-t" type="target" position={outline ? Position.Left : dir === "h" ? Position.Left : Position.Top} style={hidden} />
      <Handle id="n-s" type="source" position={dir === "h" ? Position.Right : Position.Bottom}
        style={outline ? { ...hidden, left: 16 } : hidden} />
      {node.label}{node.note && <span className="dot inl" />}
    </div>
  );
}

/** Unit vector pointing from the handle into its node. */
const inward = (p: Position) =>
  ({ [Position.Left]: [1, 0], [Position.Right]: [-1, 0], [Position.Top]: [0, 1], [Position.Bottom]: [0, -1] })[p];

function bar(x: number, y: number, p: Position, dist: number) {
  const [ux, uy] = inward(p);
  const bx = x - ux * dist, by = y - uy * dist;
  return `M${bx - uy * 7},${by - ux * 7} L${bx + uy * 7},${by + ux * 7}`;
}
function crowsFoot(x: number, y: number, p: Position) {
  const [ux, uy] = inward(p);
  const bx = x - ux * 13, by = y - uy * 13;
  return `M${bx},${by} L${x + uy * 7},${y + ux * 7} M${bx},${by} L${x},${y} M${bx},${by} L${x - uy * 7},${y - ux * 7}`;
}
function arrow(x: number, y: number, p: Position) {
  const [ux, uy] = inward(p);
  const bx = x - ux * 9, by = y - uy * 9;
  return `M${bx + uy * 5},${by + ux * 5} L${x},${y} L${bx - uy * 5},${by - ux * 5}`;
}

export function RelEdge(props: EdgeProps<Edge<RelData>>) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props;
  const e = data!.edge;
  const [path, lx, ly] = data!.elbow
    ? getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 8 })
    : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  let marks = "";
  if (e.kind === "one-many") marks = bar(sourceX, sourceY, sourcePosition, 10) + crowsFoot(targetX, targetY, targetPosition);
  else if (e.kind === "one-one") marks = bar(sourceX, sourceY, sourcePosition, 10) + bar(targetX, targetY, targetPosition, 10);
  else if (e.kind === "extends") marks = arrow(sourceX, sourceY, sourcePosition);
  else marks = arrow(targetX, targetY, targetPosition);
  const cls = `rel${data!.on ? " on" : ""}${data!.dim ? " dim" : ""}${e.kind === "extends" || e.extra ? " dash" : ""}`;
  return (
    <g className={cls}>
      <BaseEdge id={props.id} path={path} />
      <path d={marks} className="mark" fill="none" />
      {e.label && <text x={lx} y={ly - 6} className="elabel">{e.label}</text>}
    </g>
  );
}
