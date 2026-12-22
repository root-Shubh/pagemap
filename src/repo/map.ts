import type { Diagram } from "../types";
import { fileUrl, type Repo } from "./github";

const IGNORED =
  /(^|\/)(node_modules|vendor|dist|build|out|target|\.git|\.next|coverage|__pycache__|\.venv|bin|obj)\//;
const SOURCE =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|java|kt|go|rs|rb|php|cs|swift|c|cc|cpp|h|gd|vue|svelte)$/i;
const TEST = /(^|\/)(tests?|__tests__|spec|e2e|fixtures)\/|\.(test|spec)\.|_test\.|(^|\/)test_/i;
const ENTRY = /(^|\/)(index|main|app|extension|server|cli|__main__|mod|lib)\.\w+$/i;

export function sourceFiles(repo: Repo): { path: string; size: number }[] {
  return repo.files.filter(
    (f) =>
      SOURCE.test(f.path) &&
      !IGNORED.test(f.path) &&
      !TEST.test(f.path) &&
      !/\.(min|d)\./.test(f.path),
  );
}

/** Entry points first, then the biggest files: they say most about how the code connects. */
export function rankSources(repo: Repo): string[] {
  return sourceFiles(repo)
    .sort((a, b) => Number(ENTRY.test(b.path)) - Number(ENTRY.test(a.path)) || b.size - a.size)
    .map((f) => f.path);
}

export function languages(repo: Repo): { name: string; bytes: number }[] {
  const totals = new Map<string, number>();
  for (const f of sourceFiles(repo)) {
    const ext = f.path.slice(f.path.lastIndexOf(".") + 1).toLowerCase();
    totals.set(ext, (totals.get(ext) ?? 0) + f.size);
  }
  return [...totals].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes);
}

const dirname = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));

function resolve(base: string, rel: string): string {
  const out = base ? base.split("/") : [];
  for (const part of rel.split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  return out.join("/");
}

/** Which of the repository's own files each source file imports. */
export function importEdges(sources: Map<string, string>, paths: string[]): [string, string][] {
  const known = new Set(paths);
  const find = (base: string): string | undefined => {
    const stem = base.replace(/\.(js|jsx|mjs|cjs)$/, "");
    for (const candidate of [base, stem]) {
      for (const suffix of [
        "",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".py",
        ".rs",
        "/index.ts",
        "/index.js",
        "/__init__.py",
        "/mod.rs",
      ]) {
        if (known.has(candidate + suffix)) return candidate + suffix;
      }
    }
    return undefined;
  };
  const edges: [string, string][] = [];
  for (const [path, code] of sources) {
    const targets = new Set<string>();
    const dir = dirname(path);
    if (/\.py$/.test(path)) {
      for (const m of code.matchAll(/^\s*(?:from\s+(\.*[\w.]*)\s+import|import\s+([\w.]+))/gm)) {
        const spec = m[1] ?? m[2]!;
        const dots = /^\.*/.exec(spec)![0].length;
        const rest = spec.slice(dots).replace(/\./g, "/");
        const up = dots ? resolve(dir, "../".repeat(dots - 1)) : "";
        const found = dots ? find(resolve(up, rest)) : (find(rest) ?? find(resolve(dir, rest)));
        if (found) targets.add(found);
      }
    } else if (/\.(java|kt)$/.test(path)) {
      for (const m of code.matchAll(/^\s*import\s+(?:static\s+)?([\w.]+)/gm)) {
        const tail = `/${m[1]!.replace(/\./g, "/")}`;
        const found = paths.find((p) => `/${p.replace(/\.(java|kt)$/, "")}`.endsWith(tail));
        if (found) targets.add(found);
      }
    } else {
      for (const m of code.matchAll(
        /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|#include\s+)["']([^"']+)["']/g,
      )) {
        const spec = m[1]!;
        if (!spec.startsWith(".") && !/\.(h|hpp)$/.test(spec)) continue;
        const found = find(resolve(dir, spec));
        if (found) targets.add(found);
      }
    }
    targets.delete(path);
    for (const t of targets) edges.push([path, t]);
  }
  return edges;
}

/** Folder name used as a group: deep enough to separate the parts of a src/ tree. */
export function groupOf(path: string): string {
  const parts = path.split("/").slice(0, -1);
  if (!parts.length) return "(root)";
  const nested = ["src", "lib", "app", "packages", "apps", "crates", "cmd", "internal"];
  return parts.slice(0, nested.includes(parts[0]!) ? 2 : 1).join("/");
}

export const MAP_NODES = 30;
/** A file imported by this many others is labelled instead of wired to each of them. */
export const HUB_USERS = 5;

/** Removes a->c when a longer path from a to c already shows the dependency. */
export function reduceEdges(edges: [string, string][]): [string, string][] {
  const next = new Map<string, string[]>();
  for (const [a, b] of edges) next.set(a, [...(next.get(a) ?? []), b]);
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set([from]);
    const queue = (next.get(from) ?? []).filter((n) => n !== to);
    while (queue.length) {
      const n = queue.pop()!;
      if (n === to) return true;
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push(...(next.get(n) ?? []));
    }
    return false;
  };
  const kept: [string, string][] = [];
  for (const [a, b] of edges) {
    if (!reaches(a, b)) kept.push([a, b]);
    // Forget a removed edge at once, so a cycle can't remove every route.
    else
      next.set(
        a,
        next.get(a)!.filter((n) => n !== b),
      );
  }
  return kept;
}

/** Architecture diagram from folders and imports, with no model involved. */
export function repoDiagram(repo: Repo, edges: [string, string][]): Diagram {
  const degree = new Map<string, number>();
  for (const [a, b] of edges) {
    degree.set(a, (degree.get(a) ?? 0) + 1);
    degree.set(b, (degree.get(b) ?? 0) + 1);
  }
  const ranked = rankSources(repo);
  const chosen = [...ranked]
    .sort((a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0))
    .slice(0, MAP_NODES);
  const inMap = new Set(chosen);
  const groups = [...new Set(chosen.map(groupOf))];
  const inside = edges.filter(([a, b]) => inMap.has(a) && inMap.has(b));
  const users = new Map<string, number>();
  for (const [, to] of inside) users.set(to, (users.get(to) ?? 0) + 1);
  const isHub = (path: string) => (users.get(path) ?? 0) >= HUB_USERS;
  const wires = reduceEdges(inside.filter(([, to]) => !isHub(to)));
  return {
    title: "Architecture",
    groups: groups.map((g) => ({ id: g, label: g })),
    nodes: chosen.map((path) => {
      const name = path.slice(path.lastIndexOf("/") + 1);
      return {
        id: path,
        label: name.replace(/\.\w+$/, ""),
        sub: isHub(path) ? `used by ${users.get(path)} files` : name,
        group: groupOf(path),
        url: fileUrl(repo, path),
      };
    }),
    edges: wires.map(([from, to]) => ({ from, to })),
  };
}
