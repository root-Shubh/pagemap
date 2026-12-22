import { describe, expect, it } from "vitest";
import { outlineDiagram } from "../src/analyze/headings";
import { parseFlowchart } from "../src/analyze/mermaid";
import { keywords, sentences, summarize } from "../src/analyze/summary";
import { chartFor, numericColumns, toNumber } from "../src/analyze/tables";

describe("summary", () => {
  const text = [
    "Solar power grew faster than any other energy source during the last year.",
    "Solar panels became cheaper, so solar power spread to many more countries.",
    "My neighbour keeps a small dog that barks loudly at passing bicycles.",
    "Cheaper panels mean solar energy now competes directly with coal power.",
  ].join("\n");

  it("keeps the on-topic sentences in page order", () => {
    const picked = summarize(text, 2);
    expect(picked).toHaveLength(2);
    expect(picked.join(" ")).not.toContain("dog");
    expect(text.indexOf(picked[0]!)).toBeLessThan(text.indexOf(picked[1]!));
  });
  it("never repeats a sentence", () => {
    const line = "The river floods every spring and farmers plan around it.";
    expect(summarize([line, line, line].join("\n"))).toEqual([line]);
  });
  it("splits sentences and counts words", () => {
    expect(sentences(text)).toHaveLength(4);
    expect(keywords(text)[0]).toEqual({ word: "solar", count: 4 });
  });
});

describe("outline", () => {
  it("nests headings by level", () => {
    const d = outlineDiagram("Doc", [
      { level: 2, text: "A" },
      { level: 3, text: "A1" },
      { level: 2, text: "B" },
    ])!;
    expect(d.edges).toEqual([
      { from: "root", to: "h0" },
      { from: "h0", to: "h1" },
      { from: "root", to: "h2" },
    ]);
  });
  it("is skipped for pages with almost no headings", () => {
    expect(outlineDiagram("Doc", [{ level: 2, text: "A" }])).toBeNull();
  });
});

describe("tables", () => {
  const table = {
    caption: "",
    headers: ["Year", "Sales", "Region"],
    rows: [
      ["2023", "$1,200", "North"],
      ["2024", "$1.5K", "South"],
    ],
  };
  it("reads money, suffixes and negatives", () => {
    expect(toNumber("$1,200")).toBe(1200);
    expect(toNumber("1.5K")).toBe(1500);
    expect(toNumber("(40)")).toBe(-40);
    expect(toNumber("n/a")).toBeNull();
  });
  it("charts the value column and leaves year columns as labels", () => {
    expect(numericColumns(table)).toEqual([1]);
    const chart = chartFor(table)!;
    expect(chart.points.map((p) => p.y)).toEqual([1200, 1500]);
  });
  it("draws a line over time", () => {
    const chart = chartFor({
      ...table,
      headers: ["Year", "Sales"],
      rows: table.rows.map((r) => r.slice(0, 2)),
    })!;
    expect(chart.kind).toBe("line");
  });
});

describe("mermaid", () => {
  it("reads nodes, labels, chains and subgraphs", () => {
    const d = parseFlowchart(`flowchart TD
      subgraph api [API layer]
        A[Client] -->|calls| B(Server)
      end
      B -.-> C{Cache?} --> D
      C -- miss --> D`)!;
    expect(d.nodes.map((n) => n.label)).toEqual(["Client", "Server", "Cache?", "D"]);
    expect(d.groups).toEqual([{ id: "api", label: "API layer" }]);
    expect(d.edges[0]).toMatchObject({ from: "A", to: "B", label: "calls" });
    expect(d.edges[1]).toMatchObject({ from: "B", to: "C", dashed: true });
    expect(d.edges.at(-1)).toMatchObject({ from: "C", to: "D", label: "miss" });
  });
  it("ignores other diagram types", () => {
    expect(parseFlowchart("sequenceDiagram\nA->>B: hi")).toBeNull();
  });
});
