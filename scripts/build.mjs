import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

// --e2e builds into dist-e2e with site access granted up front, for the browser test.
const e2e = process.argv.includes("--e2e");
const out = e2e ? "dist-e2e" : "dist";

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp("static", out, { recursive: true });
await build({
  entryPoints: {
    background: "src/background.ts",
    content: "src/content.ts",
    sidepanel: "src/ui/sidepanel.ts",
    options: "src/ui/options.ts",
  },
  outdir: out,
  bundle: true,
  format: "iife",
  target: "chrome116",
  minify: !e2e,
  legalComments: "linked",
});
if (e2e) {
  const manifest = JSON.parse(await readFile(`${out}/manifest.json`, "utf8"));
  manifest.host_permissions.push("<all_urls>");
  manifest.permissions.push("tabs");
  await writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
}
