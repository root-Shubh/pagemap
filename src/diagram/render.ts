import type { ELK } from "elkjs/lib/elk-api";
import type { Diagram } from "../types";
import { h, s, safeUrl } from "../ui/dom";
import { layoutDiagram, type Layout } from "./layout";
import { toMermaid } from "./sanitize";

// Validated categorical order. Groups are always named, so colour is never the only cue,
// and groups past the eighth are neutral rather than repeating a hue.
export const HUES = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
  "#ec4647",
];
const hue = (i: number) => HUES[i] ?? "#888888";

export function drawSvg(layout: Layout): SVGSVGElement {
  const svg = s("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: `0 0 ${layout.width} ${layout.height}`,
  });
  svg.append(
    s(
      "defs",
      {},
      s(
        "marker",
        {
          id: "arrow",
          viewBox: "0 0 8 8",
          refX: 7,
          refY: 4,
          markerWidth: 7,
          markerHeight: 7,
          orient: "auto",
        },
        s("path", { d: "M0 0L8 4L0 8z", class: "arrow" }),
      ),
    ),
  );
  for (const g of layout.groups) {
    svg.append(
      s("rect", {
        x: g.x,
        y: g.y,
        width: g.width,
        height: g.height,
        rx: 10,
        fill: hue(g.index),
        "fill-opacity": 0.1,
        stroke: hue(g.index),
        "stroke-opacity": 0.45,
      }),
      s("text", { x: g.x + 10, y: g.y + 18, class: "group-label" }, g.label),
    );
  }
  for (const e of layout.edges) {
    if (e.points.length < 2) continue;
    svg.append(
      s("path", {
        d: e.points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(""),
        class: "edge",
        "data-from": e.from,
        "data-to": e.to,
        "marker-end": "url(#arrow)",
        "stroke-dasharray": e.dashed ? "4 4" : undefined,
      }),
    );
  }
  for (const e of layout.edges) {
    if (!e.labelBox || !e.label) continue;
    svg.append(
      s("rect", { ...e.labelBox, class: "edge-label-bg" }),
      s("text", { x: e.labelBox.x + 4, y: e.labelBox.y + 11, class: "edge-label" }, e.label),
    );
  }
  for (const n of layout.nodes) {
    const url = safeUrl(n.node.url);
    const open = () => url && window.open(url, "_blank", "noopener");
    const highlight = (on: boolean) => {
      svg.classList.toggle("focusing", on);
      svg.querySelectorAll<SVGPathElement>("path.edge").forEach((p) => {
        p.classList.toggle(
          "on",
          on && (p.dataset.from === n.node.id || p.dataset.to === n.node.id),
        );
      });
    };
    const g = s(
      "g",
      {
        class: url ? "node link" : "node",
        tabindex: 0,
        role: url ? "link" : "img",
        click: open,
        keydown: (ev: KeyboardEvent) => ev.key === "Enter" && open(),
        mouseenter: () => highlight(true),
        mouseleave: () => highlight(false),
        focus: () => highlight(true),
        blur: () => highlight(false),
      },
      s("title", {}, [n.node.label, n.node.sub, url].filter(Boolean).join("\n")),
      s("rect", {
        x: n.x,
        y: n.y,
        width: n.width,
        height: n.height,
        rx: 7,
        stroke: n.group >= 0 ? hue(n.group) : undefined,
      }),
    );
    n.lines.forEach((line, i) =>
      g.append(s("text", { x: n.x + 12, y: n.y + 22 + i * 16, class: "node-label" }, line)),
    );
    if (n.node.sub) {
      const sub = n.node.sub.length > 30 ? `${n.node.sub.slice(0, 29)}…` : n.node.sub;
      g.append(
        s("text", { x: n.x + 12, y: n.y + 21 + n.lines.length * 16, class: "node-sub" }, sub),
      );
    }
    svg.append(g);
  }
  return svg;
}

const EXPORT_CSS = `svg{font:13px system-ui,sans-serif;background:#fff}
.node rect{fill:#fff;stroke:#8a8a8a}.node-label{font-weight:600;fill:#191919}
.node-sub,.edge-label{font:11px ui-monospace,monospace;fill:#666}.edge-label-bg{fill:#fff}
.group-label{font-size:11px;font-weight:600;fill:#555}.edge{fill:none;stroke:#8a8a8a;stroke-width:1.3}.arrow{fill:#8a8a8a}`;

export function exportSvg(svg: SVGSVGElement): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const [, , width, height] = copy.getAttribute("viewBox")!.split(" ");
  copy.setAttribute("width", width!);
  copy.setAttribute("height", height!);
  copy.removeAttribute("style");
  copy.prepend(s("style", {}, EXPORT_CSS));
  return new XMLSerializer().serializeToString(copy);
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "image/svg+xml" }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A diagram with zoom, drag to pan, and export. */
export async function diagramView(elk: ELK, diagram: Diagram): Promise<HTMLElement> {
  const layout = await layoutDiagram(elk, diagram);
  const svg = drawSvg(layout);
  const view = h("div", { class: "canvas" });
  view.append(svg);

  let zoom = 1;
  const apply = () => {
    svg.style.width = `${layout.width * zoom}px`;
    svg.style.height = `${layout.height * zoom}px`;
    level.textContent = `${Math.round(zoom * 100)}%`;
  };
  const set = (z: number) => {
    zoom = Math.min(3, Math.max(0.2, z));
    apply();
  };
  const fit = () => set(Math.min(1, (view.clientWidth - 16) / layout.width || 1));
  const level = h("span", { class: "zoom-level" });

  view.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      set(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    },
    { passive: false },
  );
  view.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || (e.target as Element).closest(".node")) return;
    view.setPointerCapture(e.pointerId);
    const start = { x: e.clientX + view.scrollLeft, y: e.clientY + view.scrollTop };
    const move = (m: PointerEvent) => {
      view.scrollLeft = start.x - m.clientX;
      view.scrollTop = start.y - m.clientY;
    };
    view.addEventListener("pointermove", move);
    view.addEventListener("pointerup", () => view.removeEventListener("pointermove", move), {
      once: true,
    });
  });

  const button = (text: string, click: () => void, label = text) =>
    h("button", { type: "button", class: "tool", click, "aria-label": label }, text);
  const copy = button(
    "Mermaid",
    () => {
      void navigator.clipboard.writeText(toMermaid(diagram)).then(() => {
        copy.textContent = "Copied";
        setTimeout(() => (copy.textContent = "Mermaid"), 1500);
      });
    },
    "Copy as Mermaid",
  );

  const figure = h(
    "section",
    { class: "card diagram" },
    h("h2", {}, diagram.title),
    h(
      "div",
      { class: "toolbar" },
      button("−", () => set(zoom / 1.2), "Zoom out"),
      level,
      button("+", () => set(zoom * 1.2), "Zoom in"),
      button("Fit", fit),
      button("SVG", () => download("pagemap.svg", exportSvg(svg)), "Download SVG"),
      copy,
    ),
    view,
  );
  apply();
  // Width is only known once the card is on screen.
  requestAnimationFrame(fit);
  return figure;
}
