import type { ChartData } from "../analyze/tables";
import { h, s } from "../ui/dom";

export const format = (n: number): string =>
  Math.abs(n) >= 10_000
    ? new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n)
    : new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(n);

const WIDTH = 360;

/** Horizontal bars for categories, a line for values over time. */
export function chartView(data: ChartData): HTMLElement {
  const tip = h("div", { class: "tip", role: "status" });
  const hover = (text: string) => ({
    mouseenter: () => (tip.textContent = text),
    focus: () => (tip.textContent = text),
    mouseleave: () => (tip.textContent = ""),
    blur: () => (tip.textContent = ""),
    tabindex: 0,
  });
  const svg = data.kind === "line" ? line(data, hover) : bars(data, hover);
  return h(
    "figure",
    { class: "chart" },
    h("figcaption", {}, `${data.value} by ${data.label || "row"}`),
    svg,
    tip,
  );
}

type Hover = (text: string) => Record<string, number | (() => unknown)>;

function bars(data: ChartData, hover: Hover): SVGSVGElement {
  const row = 24;
  const left = 110;
  const right = 52;
  const ys = data.points.map((p) => p.y);
  const min = Math.min(0, ...ys);
  const max = Math.max(0, ...ys);
  const scale = (WIDTH - left - right) / (max - min || 1);
  const zero = left + -min * scale;
  const svg = s("svg", { viewBox: `0 0 ${WIDTH} ${data.points.length * row}`, role: "img" });
  svg.append(s("line", { x1: zero, x2: zero, y1: 0, y2: data.points.length * row, class: "axis" }));
  data.points.forEach((p, i) => {
    const y = i * row + 5;
    const width = Math.abs(p.y) * scale;
    const x = p.y < 0 ? zero - width : zero;
    // Rounded at the value end, square at the baseline.
    const r = Math.min(4, width);
    const d =
      p.y < 0
        ? `M${zero} ${y}H${x + r}Q${x} ${y} ${x} ${y + r}V${y + 14 - r}Q${x} ${y + 14} ${x + r} ${y + 14}H${zero}z`
        : `M${zero} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + 14 - r}Q${x + width} ${y + 14} ${x + width - r} ${y + 14}H${zero}z`;
    const name = p.x.length > 17 ? `${p.x.slice(0, 16)}…` : p.x;
    svg.append(
      s(
        "g",
        { class: "mark", ...hover(`${p.x}: ${p.y.toLocaleString("en")}`) },
        s("rect", { x: 0, y: i * row, width: WIDTH, height: row, class: "hit" }),
        s("text", { x: left - 8, y: y + 11, "text-anchor": "end", class: "tick" }, name),
        s("path", { d, class: "bar" }),
        s("text", { x: Math.max(zero, x + width) + 6, y: y + 11, class: "value" }, format(p.y)),
      ),
    );
  });
  return svg;
}

function line(data: ChartData, hover: Hover): SVGSVGElement {
  const height = 180;
  const pad = { left: 46, right: 12, top: 14, bottom: 22 };
  const ys = data.points.map((p) => p.y);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const x = (i: number) =>
    pad.left + (i * (WIDTH - pad.left - pad.right)) / (data.points.length - 1);
  const y = (v: number) =>
    height - pad.bottom - ((v - min) / (max - min)) * (height - pad.top - pad.bottom);
  const svg = s("svg", { viewBox: `0 0 ${WIDTH} ${height}`, role: "img" });
  for (const v of [min, (min + max) / 2, max]) {
    svg.append(
      s("line", { x1: pad.left, x2: WIDTH - pad.right, y1: y(v), y2: y(v), class: "grid" }),
      s("text", { x: pad.left - 6, y: y(v) + 4, "text-anchor": "end", class: "tick" }, format(v)),
    );
  }
  svg.append(
    s("path", {
      d: data.points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.y)}`).join(""),
      class: "line",
    }),
  );
  data.points.forEach((p, i) => {
    svg.append(
      s(
        "g",
        { class: "mark", ...hover(`${p.x}: ${p.y.toLocaleString("en")}`) },
        s("circle", { cx: x(i), cy: y(p.y), r: 10, class: "hit" }),
        s("circle", { cx: x(i), cy: y(p.y), r: 4, class: "dot" }),
      ),
    );
  });
  for (const i of [0, data.points.length - 1]) {
    svg.append(
      s(
        "text",
        { x: x(i), y: height - 6, "text-anchor": i ? "end" : "start", class: "tick" },
        data.points[i]!.x,
      ),
    );
  }
  return svg;
}
