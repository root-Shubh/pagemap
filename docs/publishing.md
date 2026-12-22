# Publishing

`npm run package` writes the two upload files to `release/`.

| Store                  | File          | Covers                                | Needs                                       |
| ---------------------- | ------------- | ------------------------------------- | ------------------------------------------- |
| Chrome Web Store       | `chromium`    | Chrome, Brave, Vivaldi, Opera desktop | Developer account, one-off fee (about US$5) |
| Microsoft Edge Add-ons | `chromium`    | Edge desktop                          | Partner Center account                      |
| Firefox Add-ons (AMO)  | `firefox`     | Firefox desktop and Android           | Mozilla account                             |
| Apple App Store        | not built yet | Safari on iPhone, iPad, Mac           | Apple Developer Program, US$99 a year       |

**Phones.** Firefox for Android installs from AMO. Edge for Android has a limited extension catalog and needs an extra step with Microsoft after publishing ([thread](https://github.com/microsoft/MicrosoftEdge-Extensions/issues/529)). Chrome and Brave on phones do not run extensions.

**Not yet verified on real browsers:** Firefox (desktop and Android) and Edge for Android. Load the build there before submitting:

- Firefox desktop: `about:debugging` → This Firefox → Load Temporary Add-on → `dist/firefox/manifest.json`.
- Firefox Android: `npx web-ext run -t firefox-android --source-dir dist/firefox` with USB debugging on.

**Safari.** App Store Connect can package the extension without a Mac ([Apple's guide](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect)). It still needs testing on a real device.

## Listing text

- **Name:** PageMap
- **Summary:** Summaries, diagrams and charts for the page you're on. GitHub repositories become architecture maps.
- **Category:** Developer tools (or Productivity)
- **Privacy policy:** https://github.com/root-Shubh/pagemap/blob/master/PRIVACY.md
- **Screenshot (1280×800):** `screenshots/store-1280x800.png` after `npm run test:e2e`. Take a few more from real pages.

## Why each permission is asked for

| Permission                                                  | Reason                                        |
| ----------------------------------------------------------- | --------------------------------------------- |
| `activeTab`, `scripting`                                    | Read the page when you click the icon         |
| `sidePanel`                                                 | Show the result beside the page               |
| `storage`                                                   | Keep your settings and keys in the browser    |
| `github.com`, `api.github.com`, `raw.githubusercontent.com` | Map repositories                              |
| `api.anthropic.com`, `api.openai.com`                       | The AI engine you choose                      |
| All sites (optional)                                        | Follow you between tabs, only if you allow it |

## Notes for reviewers

- The Firefox build is not minified. `elk.js` is [elkjs](https://github.com/kieler/elkjs), unmodified.
- The `innerHTML` warnings come from [Readability](https://github.com/mozilla/readability), which works on a detached copy of the page.
- AMO may ask for source: upload `git archive -o source.zip HEAD` and say `npm ci && npm run package`.
