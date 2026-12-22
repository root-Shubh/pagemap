// Zips each build into release/, ready to upload to the stores.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
await mkdir("release", { recursive: true });
for (const target of ["chromium", "firefox"]) {
  const root = `dist/${target}`;
  const files = {};
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(root, path).replaceAll("\\", "/")] = await readFile(path);
  }
  const name = `release/pagemap-${version}-${target}.zip`;
  await writeFile(name, zipSync(files, { level: 9 }));
  console.log(name);
}
