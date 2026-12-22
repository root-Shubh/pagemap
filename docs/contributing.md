# Contributing

- Every change has a Jira ticket in project `SVPMAP`.
- Branch from `develop` as `feature-SVPMAP-<n>`; commit as `SVPMAP-<n> #comment <summary>`.
- Open a pull request into `develop`. CI must pass on Linux, Windows and macOS. Merge with a merge commit.
- Promote `develop` → `qa` → `staging` → `release` → `master` by pull request. Never push to them directly.
- New behaviour needs a test, a bug fix needs a regression test, and user-visible changes update `CHANGELOG.md`.

## Layout

| Folder                     | Holds                                     |
| -------------------------- | ----------------------------------------- |
| `src/extract`              | Reading the page                          |
| `src/analyze`              | Offline summary, outline, tables, Mermaid |
| `src/repo`                 | GitHub API, import graph                  |
| `src/diagram`, `src/chart` | Drawing                                   |
| `src/ai`                   | Engines, prompt and reply checks          |
| `src/ui`                   | Side panel and settings                   |

Page and model text is untrusted: add it to the DOM only as text, and build links in code.
