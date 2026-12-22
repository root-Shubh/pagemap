import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { extractPage } from "../src/extract/page";

const paragraph =
  "The river floods every spring and farmers plan their planting around it. ".repeat(4);
const html = `<html><head><title>Rivers</title></head><body>
<nav><p>Home About Contact</p></nav>
<article><h1>Rivers</h1><h2>Floods</h2><p>${paragraph}</p><p>${paragraph}</p>
<h2>Farming</h2><p>${paragraph}</p><p>${paragraph}</p>
<table><caption>Rain</caption><tr><th>Month</th><th>mm</th></tr><tr><td>Jan</td><td>10</td></tr></table>
<pre>flowchart LR
A --> B</pre></article></body></html>`;

describe("extractPage", () => {
  const doc = new JSDOM(html, { url: "https://example.com/rivers" }).window.document;
  const page = extractPage(doc, "https://example.com/rivers");

  it("reads title, headings, text, tables and mermaid", () => {
    expect(page.title).toBe("Rivers");
    expect(page.headings.map((h) => h.text)).toEqual(expect.arrayContaining(["Floods", "Farming"]));
    expect(page.text).toContain("farmers plan their planting");
    expect(page.text).not.toContain("Home About Contact");
    expect(page.tables[0]).toEqual({
      caption: "Rain",
      headers: ["Month", "mm"],
      rows: [["Jan", "10"]],
    });
    expect(page.mermaid).toHaveLength(1);
    expect(page.text).not.toContain("flowchart");
  });
  it("leaves the live page unchanged", () => {
    expect(doc.querySelector("nav")).not.toBeNull();
  });
});
