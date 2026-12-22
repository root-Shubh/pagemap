import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

// --e2e builds into dist-e2e with site access granted up front, for the browser test.
const e2e = process.argv.includes("--e2e");
const out = e2e ? "dist-e2e" : "dist";
const { version } = JSON.parse(await readFile("package.json", "utf8"));

/** Chrome, Edge, Brave, Opera and Vivaldi share the manifest in static/. */
function firefoxManifest(manifest) {
  const { side_panel, ...rest } = manifest;
  delete rest.minimum_chrome_version;
  return {
    ...rest,
    background: { scripts: ["background.js"] },
    permissions: manifest.permissions.filter((p) => p !== "sidePanel"),
    sidebar_action: { default_panel: side_panel.default_path, default_title: manifest.name },
    browser_specific_settings: {
      gecko: {
        id: "pagemap@root-shubh",
        strict_min_version: "142.0",
        // Page text and the user's own keys go to the service they choose, when they ask.
        data_collection_permissions: { required: ["websiteContent", "authenticationInfo"] },
      },
      gecko_android: { strict_min_version: "142.0" },
    },
  };
}

async function buildTarget(dir, { firefox = false } = {}) {
  await mkdir(dir, { recursive: true });
  await cp("static", dir, { recursive: true });
  await cp("node_modules/elkjs/lib/elk.bundled.js", `${dir}/elk.js`);
  await build({
    entryPoints: {
      background: "src/background.ts",
      content: "src/content.ts",
      sidepanel: "src/ui/sidepanel.ts",
      options: "src/ui/options.ts",
    },
    outdir: dir,
    bundle: true,
    format: "iife",
    target: firefox ? "firefox142" : "chrome116",
    // Mozilla reviews the code, so the Firefox build stays readable.
    minify: !e2e && !firefox,
    legalComments: "linked",
  });
  let manifest = JSON.parse(await readFile(`${dir}/manifest.json`, "utf8"));
  manifest.version = version;
  if (firefox) manifest = firefoxManifest(manifest);
  if (e2e) {
    manifest.host_permissions.push("<all_urls>");
    manifest.permissions.push("tabs");
  }
  await writeFile(`${dir}/manifest.json`, JSON.stringify(manifest, null, 2));
}

await rm(out, { recursive: true, force: true });
if (e2e) await buildTarget(out);
else {
  await buildTarget(`${out}/chromium`);
  await buildTarget(`${out}/firefox`, { firefox: true });
}
