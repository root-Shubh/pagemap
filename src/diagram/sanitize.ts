import type { Diagram } from "../types";

export const MAX_NODES = 60;

/** Drops anything that would break layout: duplicate ids, unknown references, empty groups. */
export function sanitizeDiagram(input: Diagram): Diagram {
  const text = (s: unknown, max: number) =>
    typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "";
  const ids = new Set<string>();
  const groupIds = new Set((input.groups ?? []).map((g) => g.id));
  const nodes = (input.nodes ?? [])
    .filter((n) => n.id && !ids.has(n.id) && ids.add(n.id))
    .slice(0, MAX_NODES)
    .map((n) => ({
      id: n.id,
      label: text(n.label, 60) || text(n.id, 60),
      sub: text(n.sub, 48) || undefined,
      group: n.group && groupIds.has(n.group) ? n.group : undefined,
      url: n.url,
    }));
  const kept = new Set(nodes.map((n) => n.id));
  const seen = new Set<string>();
  const edges = (input.edges ?? [])
    .filter((e) => kept.has(e.from) && kept.has(e.to) && e.from !== e.to)
    .filter((e) => !seen.has(`${e.from}>${e.to}`) && seen.add(`${e.from}>${e.to}`))
    .map((e) => ({
      from: e.from,
      to: e.to,
      label: text(e.label, 32) || undefined,
      dashed: e.dashed === true,
    }));
  const used = new Set(nodes.map((n) => n.group));
  const groups = (input.groups ?? [])
    .filter((g, i, all) => used.has(g.id) && all.findIndex((x) => x.id === g.id) === i)
    .map((g) => ({ id: g.id, label: text(g.label, 48) }));
  return { title: text(input.title, 80) || "Diagram", groups, nodes, edges };
}

export function toMermaid(diagram: Diagram): string {
  const id = new Map(diagram.nodes.map((n, i) => [n.id, `n${i}`]));
  const quote = (s: string) => s.replace(/"/g, "'").replace(/[|<>]/g, " ");
  const line = (n: Diagram["nodes"][number]) =>
    `${id.get(n.id)}["${quote(n.label)}${n.sub ? `<br/>${quote(n.sub)}` : ""}"]`;
  const out = ["flowchart TD"];
  diagram.groups.forEach((g, i) => {
    out.push(`  subgraph g${i}["${quote(g.label)}"]`);
    diagram.nodes.filter((n) => n.group === g.id).forEach((n) => out.push(`    ${line(n)}`));
    out.push("  end");
  });
  diagram.nodes.filter((n) => !n.group).forEach((n) => out.push(`  ${line(n)}`));
  for (const e of diagram.edges) {
    const label = e.label ? `|"${quote(e.label)}"|` : "";
    out.push(`  ${id.get(e.from)} ${e.dashed ? "-.->" : "-->"}${label} ${id.get(e.to)}`);
  }
  return out.join("\n");
}
