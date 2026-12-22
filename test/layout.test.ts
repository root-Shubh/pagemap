import ELK from "elkjs/lib/elk.bundled.js";
import { describe, expect, it } from "vitest";
import { layoutDiagram, wrap } from "../src/diagram/layout";

describe("layout", () => {
  it("wraps long labels onto two lines", () => {
    const lines = wrap("a very long label that goes on and on and on and on and on forever more");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/…$/);
  });

  it("places grouped nodes inside their group and edges on their nodes", async () => {
    const layout = await layoutDiagram(new ELK(), {
      title: "t",
      groups: [{ id: "g", label: "G" }],
      nodes: [
        { id: "a", label: "A", group: "g" },
        { id: "b", label: "B", group: "g" },
        { id: "c", label: "C" },
      ],
      edges: [
        { from: "a", to: "b", label: "inside" },
        { from: "b", to: "c" },
      ],
    });
    const group = layout.groups[0]!;
    const byId = new Map(layout.nodes.map((n) => [n.node.id, n]));
    for (const id of ["a", "b"]) {
      const n = byId.get(id)!;
      expect(n.x).toBeGreaterThanOrEqual(group.x);
      expect(n.y + n.height).toBeLessThanOrEqual(group.y + group.height);
    }
    for (const edge of layout.edges) {
      const [first, last] = [edge.points[0]!, edge.points.at(-1)!];
      const from = byId.get(edge.from)!;
      const to = byId.get(edge.to)!;
      expect(first.y).toBeCloseTo(from.y + from.height, 0);
      expect(last.y).toBeCloseTo(to.y, 0);
    }
  });
});
