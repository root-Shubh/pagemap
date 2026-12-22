import type { Diagram } from "../types";

const NODE =
  /^([A-Za-z0-9_.-]+?)\s*(?:(\[\[|\[\(|\(\(|\{\{|\[|\(|\{|>)(.*?)(\]\]|\)\]|\)\)|\}\}|\]|\)|\}))?$/;
const ARROW = /\s*(-\.->|-\.-|==>|===|-->|---)(?:\|([^|]*)\|)?\s*/;

/** Reads the common subset of Mermaid flowcharts. Returns null for other diagram types. */
export function parseFlowchart(source: string): Diagram | null {
  if (!/^\s*(graph|flowchart)\b/.test(source)) return null;
  const diagram: Diagram = { title: "Diagram from the page", groups: [], nodes: [], edges: [] };
  const nodes = new Map<string, Diagram["nodes"][number]>();
  let group: string | undefined;

  const node = (text: string): string | null => {
    const m = NODE.exec(text.trim().replace(/:::\w+$/, ""));
    if (!m) return null;
    const [, id, , label] = m;
    let found = nodes.get(id!);
    if (!found) {
      found = { id: id!, label: id!, group };
      nodes.set(id!, found);
      diagram.nodes.push(found);
    }
    if (label) found.label = label.replace(/^["']|["']$/g, "").replace(/<br\s*\/?>/gi, " ");
    return id!;
  };

  for (const raw of source.split(/\n|;/).slice(1)) {
    const line = raw.trim();
    if (!line || /^(%%|classDef|class |style |linkStyle|click |direction )/.test(line)) continue;
    const sub = /^subgraph\s+([^[]+?)\s*(?:\[(.*)\])?$/.exec(line);
    if (sub) {
      group = sub[1]!;
      diagram.groups.push({ id: group, label: (sub[2] ?? sub[1]!).replace(/^["']|["']$/g, "") });
      continue;
    }
    if (line === "end") {
      group = undefined;
      continue;
    }
    // "A -- text --> B" is the same as "A -->|text| B".
    const parts = line.replace(/--\s+([^->|]+?)\s+-->/g, "-->|$1|").split(ARROW);
    let from = node(parts[0]!);
    for (let i = 1; i + 2 < parts.length; i += 3) {
      const to = node(parts[i + 2]!);
      if (from && to) {
        diagram.edges.push({
          from,
          to,
          label: parts[i + 1]?.trim() || undefined,
          dashed: parts[i]!.includes("."),
        });
      }
      from = to;
    }
  }
  return diagram.nodes.length >= 2 ? diagram : null;
}
