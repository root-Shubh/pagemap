import type { ELK as Elk, ELKConstructorArguments } from "elkjs/lib/elk-api";
import { provider } from "../ai";
import { pagePrompt, repoPrompt, SCHEMA, toAnalysis } from "../ai/prompt";
import { outlineDiagram } from "../analyze/headings";
import { parseFlowchart } from "../analyze/mermaid";
import { keywords, readingMinutes, summarize } from "../analyze/summary";
import { chartFor, numericColumns } from "../analyze/tables";
import { chartView, format } from "../chart/chart";
import { diagramView } from "../diagram/render";
import { sanitizeDiagram } from "../diagram/sanitize";
import { fetchRepo, fetchSources, parseRepoUrl, type RepoRef } from "../repo/github";
import { importEdges, languages, rankSources, repoDiagram } from "../repo/map";
import { loadSettings } from "../settings";
import type { Analysis, Diagram, PageData, Table } from "../types";
import { h, safeUrl } from "./dom";

// Loaded by sidepanel.html from the library's own file, which keeps it unmodified.
declare const ELK: new (args?: ELKConstructorArguments) => Elk;
const elk = new ELK();
const main = document.getElementById("content")!;
const status = document.getElementById("status")!;
const ai = document.getElementById("ai") as HTMLButtonElement;
const note = document.getElementById("ai-note")!;

// Set when the panel is open as its own tab (phones), naming the page to read.
const forcedTab = Number(new URLSearchParams(location.search).get("tabId")) || undefined;

let run = 0;
let controller: AbortController | undefined;
let analyzeWithAi: ((signal: AbortSignal) => Promise<Analysis>) | undefined;

const say = (text: string, error = false) => {
  status.textContent = text;
  status.classList.toggle("error", error);
};
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const card = (title: string, ...children: (Node | string)[]) =>
  h("section", { class: "card" }, h("h2", {}, title), ...children);

const bullets = (items: string[]) => h("ul", {}, ...items.map((i) => h("li", {}, i)));

async function addDiagram(into: HTMLElement, diagram: Diagram | null, id: number) {
  if (!diagram || diagram.nodes.length < 2) return;
  const view = await diagramView(elk, sanitizeDiagram(diagram));
  if (id === run) into.append(view);
}

async function currentTab(): Promise<chrome.tabs.Tab> {
  if (forcedTab) return chrome.tabs.get(forcedTab);
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab) throw new Error("No active tab.");
  return tab;
}

async function readPage(tabId: number): Promise<PageData> {
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["content.js"] });
  const [result] = await chrome.scripting.executeScript({
    target,
    func: () => (globalThis as unknown as { __pagemapExtract: () => unknown }).__pagemapExtract(),
  });
  return result!.result as PageData;
}

async function showRepo(ref: RepoRef, id: number) {
  const { githubToken } = await loadSettings();
  say(`Reading ${ref.owner}/${ref.repo}…`);
  const repo = await fetchRepo(ref, githubToken);
  const ranked = rankSources(repo);
  say(`Following imports in ${Math.min(ranked.length, 80)} files…`);
  const edges = importEdges(
    await fetchSources(repo, ranked, githubToken),
    repo.files.map((f) => f.path),
  );
  if (id !== run) return;

  const langs = languages(repo).slice(0, 8);
  main.replaceChildren(
    card(
      `${ref.owner}/${ref.repo}`,
      h("p", {}, repo.description || "No description."),
      h(
        "p",
        { class: "meta" },
        `${repo.files.length} files · ★ ${format(repo.stars)} · ${repo.ref.branch}`,
      ),
      ...(repo.truncated
        ? [
            h(
              "p",
              { class: "meta" },
              "This repository is very large; GitHub returned only part of its file list.",
            ),
          ]
        : []),
    ),
  );
  if (ranked.length) await addDiagram(main, repoDiagram(repo, edges), id);
  else main.append(card("Architecture", h("p", {}, "No source files found to map.")));
  if (id !== run) return;
  if (langs.length >= 2) {
    main.append(
      card(
        "Code by file type",
        chartView({
          kind: "bar",
          label: "file type",
          value: "Kilobytes",
          points: langs.map((l) => ({ x: `.${l.name}`, y: Math.round(l.bytes / 102.4) / 10 })),
        }),
      ),
    );
  }
  analyzeWithAi = async (signal) => {
    const engine = provider(await loadSettings())!;
    const prompt = repoPrompt(repo, ranked, edges, engine.maxChars);
    return toAnalysis(await engine.generate(prompt, SCHEMA, signal), repo);
  };
  say("");
}

function tableCard(table: Table, index: number): HTMLElement {
  const columns = numericColumns(table);
  const holder = h("div", {});
  const draw = (column?: number) => {
    const data = chartFor(table, column);
    holder.replaceChildren(data ? chartView(data) : "");
  };
  let sorted: { column: number; up: boolean } | undefined;
  const body = h("tbody", {});
  const fill = (rows: string[][]) =>
    body.replaceChildren(...rows.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, c)))));
  const head = table.headers.map((name, column) =>
    h(
      "th",
      {},
      h(
        "button",
        {
          type: "button",
          click: () => {
            sorted = { column, up: sorted?.column === column ? !sorted.up : true };
            const sign = sorted.up ? 1 : -1;
            fill(
              [...table.rows].sort(
                (a, b) =>
                  sign * (a[column] ?? "").localeCompare(b[column] ?? "", "en", { numeric: true }),
              ),
            );
          },
        },
        name || "—",
      ),
    ),
  );
  fill(table.rows);
  draw(columns[0]);
  const picker = h(
    "select",
    {
      "aria-label": "Column to chart",
      change: (e: Event) => draw(Number((e.target as HTMLSelectElement).value)),
    },
    ...columns.map((c) => h("option", { value: c }, table.headers[c] || `Column ${c + 1}`)),
  );
  return card(
    table.caption || `Table ${index + 1}`,
    ...(columns.length > 1 ? [picker] : []),
    holder,
    h(
      "details",
      { open: columns.length === 0 },
      h("summary", {}, `${table.rows.length} rows`),
      h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, ...head)), body)),
    ),
  );
}

async function showPage(page: PageData, id: number) {
  const points = summarize(page.selection || page.text);
  const words = keywords(page.text);
  main.replaceChildren(
    card(
      page.title || "This page",
      h(
        "p",
        { class: "meta" },
        `${readingMinutes(page.text)} min read · ${page.tables.length} tables · ${page.figures.length} figures`,
      ),
      h("h3", {}, page.selection ? "From your selection" : "Key sentences"),
      points.length ? bullets(points) : h("p", {}, "Not enough text to summarize."),
      h(
        "p",
        { class: "chips" },
        ...words.map((w) => h("span", { class: "chip" }, `${w.word} ${w.count}`)),
      ),
    ),
  );
  await addDiagram(main, outlineDiagram(page.title, page.headings), id);
  for (const source of page.mermaid) await addDiagram(main, parseFlowchart(source), id);
  if (id !== run) return;
  main.append(...page.tables.map(tableCard));
  const figures = page.figures.filter((f) => safeUrl(f.src));
  if (figures.length) {
    main.append(
      card(
        "Figures and diagrams",
        h(
          "div",
          { class: "gallery" },
          ...figures.map((f) =>
            h(
              "figure",
              {},
              h(
                "a",
                { href: f.src, target: "_blank", rel: "noreferrer" },
                h("img", { src: f.src, alt: f.caption, loading: "lazy" }),
              ),
              h("figcaption", {}, f.caption),
            ),
          ),
        ),
      ),
    );
  }
  analyzeWithAi = async (signal) => {
    const engine = provider(await loadSettings())!;
    const prompt = pagePrompt(page, engine.maxChars);
    return toAnalysis(await engine.generate(prompt, SCHEMA, signal));
  };
  say("");
}

async function updateAiButton() {
  const engine = provider(await loadSettings());
  ai.disabled = !engine || !analyzeWithAi;
  note.textContent = engine
    ? `Sends this page's text to ${engine.destination === "this computer only" ? "a model on this computer" : engine.destination} when you press the button.`
    : "AI is off. Choose an engine and add your key in Settings.";
  ai.title = engine?.name ?? "";
}

async function refresh() {
  const id = ++run;
  controller?.abort();
  analyzeWithAi = undefined;
  ai.disabled = true;
  main.replaceChildren();
  say("Reading the page…");
  try {
    const tab = await currentTab();
    const repo = tab.url ? parseRepoUrl(tab.url) : null;
    if (repo) await showRepo(repo, id);
    else await showPage(await readPage(tab.id!), id);
  } catch (error) {
    if (id !== run) return;
    const blocked = /cannot access|permission|chrome:\/\/|gallery cannot be scripted/i.test(
      message(error),
    );
    say(
      blocked
        ? "PageMap can't read this tab yet. Click the PageMap toolbar icon on the page, or use “Allow on all sites” below. Browser pages and web stores can't be read."
        : message(error),
      true,
    );
  }
  if (id === run) await updateAiButton();
}

ai.addEventListener("click", async () => {
  if (!analyzeWithAi) return;
  const id = run;
  controller?.abort();
  controller = new AbortController();
  ai.disabled = true;
  say("Thinking… this can take a minute.");
  try {
    const result = await analyzeWithAi(controller.signal);
    if (id !== run) return;
    const section = h("div", { class: "ai-result" });
    section.append(card("AI summary", h("p", {}, result.summary), bullets(result.keyPoints)));
    for (const diagram of result.diagrams) await addDiagram(section, diagram, id);
    if (id !== run) return;
    main.querySelector(".ai-result")?.remove();
    main.prepend(section);
    main.scrollTo({ top: 0 });
    say("");
  } catch (error) {
    if (id === run) say(message(error), true);
  }
  if (id === run) ai.disabled = false;
});

document.getElementById("refresh")!.addEventListener("click", () => void refresh());
document
  .getElementById("settings")!
  .addEventListener("click", () => void chrome.runtime.openOptionsPage());

const allow = document.getElementById("allow")!;
const ALL = { origins: ["<all_urls>"] };
void chrome.permissions.contains(ALL).then((has) => (allow.hidden = has));
allow.addEventListener("click", async () => {
  if (await chrome.permissions.request(ALL)) {
    allow.hidden = true;
    await refresh();
  }
});

chrome.runtime.onMessage.addListener((m: { type?: string }) => {
  if (m?.type === "pagemap:refresh") void refresh();
});
chrome.storage.onChanged.addListener(() => void updateAiButton());
if (!forcedTab) {
  chrome.tabs.onActivated.addListener(() => void refresh());
  chrome.tabs.onUpdated.addListener((_id, change, tab) => {
    if (tab.active && change.status === "complete") void refresh();
  });
}
void refresh();
