import type { Diagram, Heading } from "../types";

export const MAX_OUTLINE_NODES = 40;

/** The page's headings as a tree. Deep levels are dropped first when there are too many. */
export function outlineDiagram(title: string, headings: Heading[]): Diagram | null {
  let list = headings.filter((h) => h.text !== title);
  for (let depth = 4; list.length > MAX_OUTLINE_NODES && depth >= 2; depth--) {
    list = list.filter((h) => h.level <= depth);
  }
  list = list.slice(0, MAX_OUTLINE_NODES);
  if (list.length < 3) return null;

  const diagram: Diagram = {
    title: "Outline",
    groups: [],
    nodes: [{ id: "root", label: title }],
    edges: [],
  };
  const stack: { id: string; level: number }[] = [{ id: "root", level: 0 }];
  list.forEach((h, i) => {
    while (stack.length > 1 && stack[stack.length - 1]!.level >= h.level) stack.pop();
    const id = `h${i}`;
    diagram.nodes.push({ id, label: h.text });
    diagram.edges.push({ from: stack[stack.length - 1]!.id, to: id });
    stack.push({ id, level: h.level });
  });
  return diagram;
}
