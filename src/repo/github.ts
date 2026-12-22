export interface RepoRef {
  owner: string;
  repo: string;
  branch?: string;
}

export interface Repo {
  ref: Required<RepoRef>;
  description: string;
  stars: number;
  files: { path: string; size: number }[];
  truncated: boolean;
  readme: string;
}

// First path segments on github.com that are not user names.
const RESERVED = new Set(
  "about apps collections contact customer-stories events explore features issues login marketplace new notifications orgs pricing pulls search settings sponsors topics trending".split(
    " ",
  ),
);

export function parseRepoUrl(url: string): RepoRef | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.hostname !== "github.com") return null;
  const [owner, repo, kind, branch] = u.pathname.split("/").filter(Boolean);
  if (!owner || !repo || RESERVED.has(owner)) return null;
  return {
    owner,
    repo: repo.replace(/\.git$/, ""),
    branch: kind === "tree" || kind === "blob" ? branch : undefined,
  };
}

export class GitHubError extends Error {}

export async function fetchRepo(
  ref: RepoRef,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<Repo> {
  const base = `https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
  const get = async (url: string, accept = "application/vnd.github+json") => {
    const res = await fetcher(url, {
      headers: { Accept: accept, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (res.ok) return res;
    if (res.headers.get("x-ratelimit-remaining") === "0") {
      throw new GitHubError(
        "GitHub's hourly limit is used up. Add a GitHub token in Settings, or try again later.",
      );
    }
    if (res.status === 404) {
      throw new GitHubError(
        "Repository not found. For a private repository, add a GitHub token in Settings.",
      );
    }
    if (res.status === 401) throw new GitHubError("GitHub rejected the token in Settings.");
    throw new GitHubError(`GitHub returned ${res.status}.`);
  };

  const info = await (await get(base)).json();
  const branch = ref.branch ?? (info.default_branch as string);
  const tree = await (
    await get(`${base}/git/trees/${encodeURIComponent(branch)}?recursive=1`)
  ).json();
  const readme = await get(
    `${base}/readme?ref=${encodeURIComponent(branch)}`,
    "application/vnd.github.raw+json",
  )
    .then((r) => r.text())
    .catch(() => "");
  return {
    ref: { owner: ref.owner, repo: ref.repo, branch },
    description: info.description ?? "",
    stars: info.stargazers_count ?? 0,
    files: (tree.tree as { type: string; path: string; size?: number }[])
      .filter((t) => t.type === "blob")
      .map((t) => ({ path: t.path, size: t.size ?? 0 })),
    truncated: Boolean(tree.truncated),
    readme,
  };
}

export function fileUrl(repo: Repo, path: string, isDir = false): string {
  const { owner, repo: name, branch } = repo.ref;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${owner}/${name}/${isDir ? "tree" : "blob"}/${encodeURIComponent(branch)}/${encoded}`;
}

export const MAX_SOURCES = 80;

/** Downloads source files so their imports can be read. Private repos go through the API. */
export async function fetchSources(
  repo: Repo,
  paths: string[],
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<Map<string, string>> {
  const { owner, repo: name, branch } = repo.ref;
  const queue = paths.slice(0, MAX_SOURCES);
  const sources = new Map<string, string>();
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const res = token
        ? await fetcher(
            `https://api.github.com/repos/${owner}/${name}/contents/${encoded}?ref=${encodeURIComponent(branch)}`,
            {
              headers: {
                Accept: "application/vnd.github.raw+json",
                Authorization: `Bearer ${token}`,
              },
            },
          )
        : await fetcher(
            `https://raw.githubusercontent.com/${owner}/${name}/${encodeURIComponent(branch)}/${encoded}`,
          );
      if (res.ok) sources.set(path, (await res.text()).slice(0, 60_000));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return sources;
}
