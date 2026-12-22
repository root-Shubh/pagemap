import { Readability } from "@mozilla/readability";
import type { Figure, Heading, PageData, Table } from "../types";

export const LIMITS = {
  text: 120_000,
  tables: 12,
  rows: 200,
  columns: 20,
  headings: 120,
  figures: 24,
  mermaid: 8,
};

const clean = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

function cellText(cell: Element): string {
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll("style, script, sup.reference").forEach((n) => n.remove());
  return clean(copy.textContent);
}

export function extractTables(doc: Document): Table[] {
  const tables: Table[] = [];
  for (const el of Array.from(doc.querySelectorAll("table"))) {
    // Layout tables wrap other tables; keep only the inner data.
    if (el.querySelector("table") || el.getAttribute("role") === "presentation") continue;
    const rows = Array.from(el.querySelectorAll("tr"))
      .map((tr) => Array.from(tr.querySelectorAll("th, td")))
      .filter((cells) => cells.length > 0);
    const width = Math.max(0, ...rows.map((r) => r.length));
    if (rows.length < 2 || width < 2) continue;
    const [head, ...body] = rows;
    tables.push({
      caption: clean(el.querySelector("caption")?.textContent),
      headers: head!.slice(0, LIMITS.columns).map(cellText),
      rows: body.slice(0, LIMITS.rows).map((r) => r.slice(0, LIMITS.columns).map(cellText)),
    });
    if (tables.length === LIMITS.tables) break;
  }
  return tables;
}

function extractHeadings(root: ParentNode): Heading[] {
  return Array.from(root.querySelectorAll("h1, h2, h3, h4"))
    .map((h) => ({
      level: Number(h.tagName[1]),
      text: clean(h.textContent).replace(/\s*\[edit\]$/i, ""),
    }))
    .filter((h) => h.text.length > 0 && h.text.length < 200)
    .slice(0, LIMITS.headings);
}

function extractFigures(doc: Document): Figure[] {
  const figures: Figure[] = [];
  const seen = new Set<string>();
  for (const img of Array.from(doc.querySelectorAll("img"))) {
    const caption = clean(
      img.closest("figure")?.querySelector("figcaption")?.textContent ?? img.alt,
    );
    const width = img.naturalWidth || Number(img.getAttribute("width")) || 0;
    const src = img.currentSrc || img.src;
    // Small images are icons and avatars.
    if (!caption || (width > 0 && width < 160) || !/^https?:/.test(src) || seen.has(src)) continue;
    seen.add(src);
    figures.push({ src, caption: caption.slice(0, 300) });
    if (figures.length === LIMITS.figures) break;
  }
  return figures;
}

const MERMAID_START =
  /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap)\b/;

function extractMermaid(doc: Document): string[] {
  return Array.from(doc.querySelectorAll("pre, code.language-mermaid, .mermaid"))
    .map((el) => el.textContent ?? "")
    .filter((s) => MERMAID_START.test(s))
    .filter((s, i, all) => all.indexOf(s) === i)
    .slice(0, LIMITS.mermaid);
}

export function extractPage(doc: Document, url: string, selection = ""): PageData {
  // Readability rewrites the document it is given, so give it a copy.
  const article = new Readability(doc.cloneNode(true) as Document, {
    serializer: (node) => node as Element,
  }).parse();
  const content = article?.content as Element | null | undefined;
  const contentText = content ? blockText(content) : "";
  const text = contentText.length > 400 ? contentText : blockText(doc.body);
  const headings = content ? extractHeadings(content) : [];
  return {
    url,
    title: clean(article?.title || doc.title),
    selection: selection.trim().slice(0, LIMITS.text),
    headings: headings.length >= 2 ? headings : extractHeadings(doc),
    text: text.slice(0, LIMITS.text),
    tables: extractTables(doc),
    figures: extractFigures(doc),
    mermaid: extractMermaid(doc),
  };
}

const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, figcaption";

/** Text with one line per block, so sentences from different blocks don't run together. */
function blockText(root: Element | null): string {
  if (!root) return "";
  // Code blocks and diagram sources are not prose; they would surface as "key sentences".
  const prose = root.cloneNode(true) as Element;
  prose.querySelectorAll("pre, .mermaid, script, style").forEach((el) => el.remove());
  const lines = Array.from(prose.querySelectorAll(BLOCKS))
    .filter((el) => !el.querySelector(BLOCKS) && !el.closest("nav, header, footer, aside"))
    .map((el) => clean(el.textContent))
    .filter(Boolean);
  return lines.length > 3 ? lines.join("\n") : clean(prose.textContent);
}
