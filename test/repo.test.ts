import { describe, expect, it } from "vitest";
import { fetchRepo, parseRepoUrl, type Repo } from "../src/repo/github";
import { importEdges, reduceEdges, repoDiagram, sourceFiles } from "../src/repo/map";

const repo: Repo = {
  ref: { owner: "o", repo: "r", branch: "main" },
  description: "",
  stars: 0,
  truncated: false,
  readme: "",
  files: [
    "src/index.ts",
    "src/api/client.ts",
    "src/util.ts",
    "test/index.test.ts",
    "node_modules/x/index.js",
    "pkg/app.py",
    "pkg/core/db.py",
    "README.md",
  ].map((path) => ({ path, size: 100 })),
};

describe("repo URLs", () => {
  it("accepts repository pages and branches", () => {
    expect(parseRepoUrl("https://github.com/o/r")).toEqual({ owner: "o", repo: "r" });
    expect(parseRepoUrl("https://github.com/o/r/tree/dev")?.branch).toBe("dev");
  });
  it("rejects other pages", () => {
    for (const url of [
      "https://github.com/settings/profile",
      "https://github.com/o",
      "https://example.com/o/r",
      "nope",
    ]) {
      expect(parseRepoUrl(url)).toBeNull();
    }
  });
});

describe("repo map", () => {
  const paths = repo.files.map((f) => f.path);
  const edges = importEdges(
    new Map([
      [
        "src/index.ts",
        `import { c } from "./api/client.js";\nconst u = require("./util");\nimport x from "react";`,
      ],
      ["pkg/app.py", "from pkg.core.db import Db\nimport os"],
      ["pkg/core/db.py", "from .. import app"],
    ]),
    paths,
  );

  it("skips tests and dependencies", () => {
    expect(sourceFiles(repo).map((f) => f.path)).not.toContain("test/index.test.ts");
    expect(sourceFiles(repo).map((f) => f.path)).not.toContain("node_modules/x/index.js");
  });
  it("follows imports between the repository's own files", () => {
    expect(edges).toEqual(
      expect.arrayContaining([
        ["src/index.ts", "src/api/client.ts"],
        ["src/index.ts", "src/util.ts"],
        ["pkg/app.py", "pkg/core/db.py"],
      ]),
    );
    expect(edges.some(([, to]) => to.includes("react"))).toBe(false);
  });
  it("groups files by folder and links them", () => {
    const d = repoDiagram(repo, edges);
    expect(d.groups.map((g) => g.id).sort()).toEqual(["pkg", "src", "src/api"]);
    expect(d.nodes.find((n) => n.id === "src/util.ts")?.url).toBe(
      "https://github.com/o/r/blob/main/src/util.ts",
    );
  });
});

describe("map clutter", () => {
  it("drops imports a longer path already shows, keeping cycles connected", () => {
    expect(
      reduceEdges([
        ["a", "b"],
        ["b", "c"],
        ["a", "c"],
      ]),
    ).toEqual([
      ["a", "b"],
      ["b", "c"],
    ]);
    expect(
      reduceEdges([
        ["a", "b"],
        ["b", "a"],
      ]),
    ).toHaveLength(2);
  });
  it("labels a widely used file instead of wiring it", () => {
    const users = ["a", "b", "c", "d", "e"].map((n) => `${n}.ts`);
    const files = [...users, "types.ts"].map((path) => ({ path, size: 1 }));
    const d = repoDiagram(
      { ...repo, files },
      users.map((u) => [u, "types.ts"] as [string, string]),
    );
    expect(d.edges).toHaveLength(0);
    expect(d.nodes.find((n) => n.id === "types.ts")?.sub).toBe("used by 5 files");
  });
});

describe("GitHub errors", () => {
  const reply = (status: number, headers = {}) =>
    (async () => new Response("{}", { status, headers })) as unknown as typeof fetch;
  it("explains a missing repository and a used-up limit", async () => {
    await expect(fetchRepo({ owner: "o", repo: "r" }, "", reply(404))).rejects.toThrow(
      "private repository",
    );
    await expect(
      fetchRepo({ owner: "o", repo: "r" }, "", reply(403, { "x-ratelimit-remaining": "0" })),
    ).rejects.toThrow("hourly limit");
  });
});
