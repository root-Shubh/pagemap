// Loads the built extension in Chromium and drives the panel against real pages.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const paragraph =
  "The river floods every spring and farmers plan their planting around it. ".repeat(4);
const article = `<!doctype html><title>River report</title><article><h1>River report</h1>
<h2>Floods</h2><p>${paragraph}</p><h3>Spring</h3><p>${paragraph}</p><h2>Farming</h2><p>${paragraph}</p>
<table><caption>Rainfall</caption><tr><th>Month</th><th>Rain mm</th></tr>
<tr><td>Jan</td><td>40</td></tr><tr><td>Feb</td><td>55</td></tr><tr><td>Mar</td><td>90</td></tr></table>
<table><caption>Crops</caption><tr><th>Crop</th><th>Tonnes</th></tr>
<tr><td>Rice</td><td>1,200</td></tr><tr><td>Wheat</td><td>800</td></tr><tr><td><img src=x onerror="window.pwned=1">Maize</td><td>450</td></tr></table>
<pre>flowchart TD
subgraph water [Water]
A[Rain] -->|fills| B[River]
end
B --> C[Fields]
C -.-> D[Harvest]</pre></article>`;

const server = createServer((_req, res) => {
  res.setHeader("content-type", "text/html");
  res.end(article);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const extension = resolve("dist-e2e");
const shots = resolve("screenshots");
await mkdir(shots, { recursive: true });
const context = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "pagemap-")), {
  channel: "chromium",
  viewport: { width: 420, height: 900 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const errors = [];
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;

  async function panelFor(url) {
    const page = await context.newPage();
    await page.goto(url);
    const tabId = await worker.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
      page.url(),
    );
    const panel = await context.newPage();
    panel.on("pageerror", (e) => errors.push(e.message));
    panel.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await panel.goto(`chrome-extension://${id}/sidepanel.html?tabId=${tabId}`);
    return panel;
  }

  const panel = await panelFor(`http://127.0.0.1:${server.address().port}/`);
  await panel.locator(".diagram").nth(1).waitFor();
  assert.deepEqual(await panel.locator(".diagram h2").allTextContents(), [
    "Outline",
    "Diagram from the page",
  ]);
  assert.equal(await panel.locator(".chart").count(), 2);
  assert.ok(await panel.locator(".chart .line").count(), "months are drawn as a line");
  assert.ok(await panel.locator(".chart .bar").count(), "crops are drawn as bars");
  assert.equal(await panel.locator("#ai").isDisabled(), true, "AI is off by default");
  assert.equal(await panel.evaluate(() => window.pwned), undefined);
  await panel.waitForTimeout(300);
  await panel.screenshot({ path: join(shots, "article.png"), fullPage: true });
  await panel.locator("#content").evaluate((el) => (el.scrollTop = 620));
  await panel.screenshot({ path: join(shots, "article-2.png") });

  // The AI path, with the Claude API faked at the network.
  let sent;
  await context.route("https://api.anthropic.com/**", async (route) => {
    sent = route.request().postDataJSON();
    const reply = JSON.stringify({
      summary: "Spring floods shape farming.",
      keyPoints: ["Floods arrive in spring."],
      diagrams: [
        {
          title: "Concept map",
          groups: [],
          nodes: [
            { id: "a", label: "Floods", sub: "spring", group: "", path: "" },
            { id: "b", label: "Planting", sub: "", group: "", path: "" },
          ],
          edges: [{ from: "a", to: "b", label: "times", dashed: false }],
        },
      ],
    });
    const events = [
      [
        "message_start",
        {
          message: {
            id: "m",
            type: "message",
            role: "assistant",
            model: sent.model,
            content: [],
            stop_reason: null,
            usage: { input_tokens: 1, output_tokens: 1 },
          },
        },
      ],
      ["content_block_start", { index: 0, content_block: { type: "text", text: "" } }],
      ["content_block_delta", { index: 0, delta: { type: "text_delta", text: reply } }],
      ["content_block_stop", { index: 0 }],
      ["message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } }],
      ["message_stop", {}],
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      body: events
        .map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
        .join(""),
    });
  });
  await worker.evaluate(() =>
    chrome.storage.local.set({ engine: "claude", claudeKey: "test-key" }),
  );
  await panel.locator("#ai:not([disabled])").click();
  await panel.getByText("Spring floods shape farming.").waitFor();
  assert.equal(sent.model, "claude-opus-5-6");
  assert.equal(sent.output_config.format.type, "json_schema");
  assert.equal(await panel.locator(".ai-result .diagram").count(), 1);
  await panel.locator("#content").evaluate((el) => (el.scrollTop = 0));
  await panel.screenshot({ path: join(shots, "article-ai.png") });

  // Phone width, as on Android where the panel is its own tab.
  await panel.setViewportSize({ width: 360, height: 740 });
  await panel.waitForTimeout(300);
  const overflow = await panel.evaluate(() => document.body.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `the panel is ${overflow}px wider than a phone`);
  await panel.screenshot({ path: join(shots, "phone.png") });
  await panel.setViewportSize({ width: 1280, height: 800 });
  await panel.screenshot({ path: join(shots, "store-1280x800.png") });

  const options = await context.newPage();
  options.on("pageerror", (e) => errors.push(e.message));
  await options.goto(`chrome-extension://${id}/options.html`);
  assert.equal(await options.locator("#claudeModel").inputValue(), "claude-opus-5-6");

  // A repository page. GitHub is faked from this project's own source, so the
  // check never depends on the network or on GitHub's rate limit.
  const files = (await readdir("src", { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).replaceAll("\\", "/"));
  await context.route("https://github.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>repo</title>" }),
  );
  await context.route("https://api.github.com/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/readme")) return route.fulfill({ body: "# PageMap" });
    if (pathname.includes("/git/trees/")) {
      return route.fulfill({
        json: { tree: files.map((path) => ({ type: "blob", path, size: 100 })) },
      });
    }
    return route.fulfill({ json: { default_branch: "develop", description: "Test repository" } });
  });
  await context.route("https://raw.githubusercontent.com/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/").slice(4).join("/");
    await route.fulfill({ body: await readFile(path, "utf8") });
  });
  const repo = await panelFor("https://github.com/example/pagemap");
  await repo.locator(".diagram").waitFor();
  assert.ok((await repo.locator(".node.link").count()) > 10);
  assert.ok((await repo.locator("path.edge").count()) > 5);
  await repo.setViewportSize({ width: 900, height: 1100 });
  await repo.getByRole("button", { name: "Fit" }).click();
  await repo.waitForTimeout(300);
  await repo.screenshot({ path: join(shots, "repo.png") });
  assert.deepEqual(errors, []);
  assert.ok((await readFile(join(shots, "article.png"))).length > 10_000);
  console.log("smoke test passed");
} catch (error) {
  console.error(errors);
  throw error;
} finally {
  await context.close();
  server.close();
}
