# PageMap

A browser extension for Chrome, Edge, Brave and Firefox that turns the page you're on into a summary, diagrams and charts.

| On this page         | You get, offline                                                              | With an AI engine, also                                    |
| -------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
| GitHub repository    | Architecture map from folders and imports, clickable files, code by file type | Named components, what connects them and why, runtime flow |
| Article or text      | Key sentences, keywords, outline diagram                                      | Summary, concept map, flowchart, timeline or comparison    |
| Tables               | A chart for each numeric column, sortable rows                                | Tables are included in the summary                         |
| Diagrams and figures | Mermaid flowcharts redrawn, figures gallery with captions                     | Captions and diagram sources are explained                 |

Select text first to summarize only that part. Diagrams zoom (Ctrl + scroll), drag, and export to SVG or Mermaid.

## Install

```
npm ci
npm run build
```

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the `dist/chromium` folder. For Firefox and phones, see [docs/publishing.md](docs/publishing.md). Click the PageMap icon on any page. Use **Allow on all sites** in the panel if you want it to follow you between tabs without clicking the icon.

## AI engines

Off by default. Pick one in **Settings**:

- **Claude**: your Anthropic API key. Default model `claude-opus-5-6`, which needs 30-day data retention on your organization.
- **OpenAI**: your OpenAI key; press **List my models** and choose one that supports structured outputs.
- **Chrome built-in AI**: runs on your computer, if your Chrome and hardware support it. Reads much less of each page.

## Limits

- Browser pages (`chrome://`), web stores and the built-in PDF viewer can't be read.
- Offline repository maps follow imports in up to 80 source files. Without a token, GitHub allows 60 requests an hour.
- Safari is not supported yet. Chrome and Brave on phones do not run extensions.
- Firefox and Edge for Android builds have not been tried on a device.

## Development

`npm test`, `npm run lint`, `npm run format:check`, `npm run compile`, `npm run test:e2e` (needs `npx playwright install chromium`). See [docs/contributing.md](docs/contributing.md).
