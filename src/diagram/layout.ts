import type { ELK, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";
import type { Diagram, DiagramNode } from "../types";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layout {
  width: number;
  height: number;
  groups: (Box & { id: string; label: string; index: number })[];
  nodes: (Box & { node: DiagramNode; lines: string[]; group: number })[];
  edges: {
    from: string;
    to: string;
    label?: string;
    dashed?: boolean;
    points: { x: number; y: number }[];
    labelBox?: Box;
  }[];
}

const CHAR = 7.2;
const SUB_CHAR = 6.4;
export const LABEL_CHARS = 26;

export function wrap(text: string, max = LABEL_CHARS): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  const cut = (s: string) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
  if (lines.length > 2) lines.splice(1, lines.length - 1, lines.slice(1).join(" "));
  return lines.map(cut);
}

export async function layoutDiagram(elk: ELK, diagram: Diagram): Promise<Layout> {
  const boxes = new Map(
    diagram.nodes.map((node) => {
      const lines = wrap(node.label);
      const widest = Math.max(
        ...lines.map((l) => l.length * CHAR),
        Math.min(node.sub?.length ?? 0, 30) * SUB_CHAR,
      );
      return [
        node.id,
        {
          node,
          lines,
          elk: {
            id: `n:${node.id}`,
            width: Math.max(96, Math.round(widest + 24)),
            height: 18 + lines.length * 16 + (node.sub ? 15 : 0),
          } as ElkNode,
        },
      ];
    }),
  );
  const groups = diagram.groups.map((g) => ({
    id: `g:${g.id}`,
    layoutOptions: { "elk.padding": "[top=34,left=16,bottom=16,right=16]" },
    children: diagram.nodes.filter((n) => n.group === g.id).map((n) => boxes.get(n.id)!.elk),
  }));
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "DOWN",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.mergeEdges": "true",
      "elk.spacing.nodeNode": "26",
      "elk.layered.spacing.nodeNodeBetweenLayers": "40",
      "elk.spacing.edgeNode": "18",
      "elk.padding": "[top=12,left=12,bottom=12,right=12]",
      "elk.aspectRatio": "0.8",
    },
    children: [
      ...groups,
      ...diagram.nodes.filter((n) => !n.group).map((n) => boxes.get(n.id)!.elk),
    ],
    edges: diagram.edges.map((e, i) => ({
      id: `e${i}`,
      sources: [`n:${e.from}`],
      targets: [`n:${e.to}`],
      labels: e.label
        ? [{ text: e.label, width: e.label.length * SUB_CHAR + 8, height: 14 }]
        : undefined,
    })),
  };
  const done = await elk.layout(graph);

  const layout: Layout = {
    width: done.width ?? 0,
    height: done.height ?? 0,
    groups: [],
    nodes: [],
    edges: [],
  };
  const origin = new Map<string, { x: number; y: number }>();
  const edges: ElkExtendedEdge[] = [];
  const walk = (el: ElkNode, dx: number, dy: number, group: number) => {
    const x = dx + (el.x ?? 0);
    const y = dy + (el.y ?? 0);
    origin.set(el.id, { x, y });
    edges.push(...((el.edges ?? []) as ElkExtendedEdge[]));
    const box = { x, y, width: el.width ?? 0, height: el.height ?? 0 };
    if (el.id.startsWith("g:")) {
      const index = diagram.groups.findIndex((g) => `g:${g.id}` === el.id);
      group = index;
      layout.groups.push({ ...box, ...diagram.groups[index]!, index });
    } else if (el.id.startsWith("n:")) {
      const info = boxes.get(el.id.slice(2))!;
      layout.nodes.push({ ...box, node: info.node, lines: info.lines, group });
    }
    for (const child of el.children ?? []) walk(child, x, y, group);
  };
  walk(done, 0, 0, -1);

  for (const edge of edges) {
    const source = diagram.edges[Number(edge.id.slice(1))]!;
    // ELK gives edge coordinates relative to the container it reports.
    const container = (edge as ElkExtendedEdge & { container?: string }).container ?? "root";
    const { x, y } = origin.get(container) ?? { x: 0, y: 0 };
    const points = (edge.sections ?? []).flatMap((s) =>
      [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => ({ x: p.x + x, y: p.y + y })),
    );
    const label = edge.labels?.[0];
    layout.edges.push({
      ...source,
      points,
      labelBox: label
        ? {
            x: (label.x ?? 0) + x,
            y: (label.y ?? 0) + y,
            width: label.width ?? 0,
            height: label.height ?? 0,
          }
        : undefined,
    });
  }
  return layout;
}
