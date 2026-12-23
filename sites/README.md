# rattle-lemmas.dev

The search site for rattle-lemmas, in two designs. `main` is served at `/`,
`classic` at `/classic/`. Both are React applications built with TanStack
Start and prerendered, so the result is a folder of static files. There is no
server, no database and no request to another host.

| Folder    | What is in it                                                |
| --------- | ------------------------------------------------------------ |
| `main`    | the blue design with the snake, a page for every lemma       |
| `classic` | the amber design, whose lemma pages are drawn in the browser |
| `shared`  | data, search, types and helpers of both, and the scripts     |

## Build

Use Node 22.18 or newer and the pnpm version from `package.json`. The data
comes from the package in the repository root, so install that first.

```sh
npm ci
cd sites
pnpm install
pnpm build
pnpm serve
```

`pnpm build` writes the data, builds both applications and joins them in
`dist`. `pnpm serve` answers on http://localhost:4793/ the way GitHub Pages
does. For work on one design run `pnpm data` once, then `pnpm dev` in its
folder. `PRERENDER_LIMIT=100` in front of the build makes only 100 lemma pages.

If prerendering stops with ETIMEDOUT, set
`NODE_OPTIONS=--network-family-autoselection-attempt-timeout=10000`.

## Check

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm check
```

`pnpm check` needs `pnpm serve` in another terminal and a browser from
`pnpm exec playwright install chromium`. It opens every main screen of both
designs at 1440 and 390 px in both themes, compares the ranking with the
package, compares what the copy buttons give with what `show` prints, and
leaves the screenshots in `shared/shots`.

## Data

`shared/scripts/build-data.mts` runs the package's own code and writes
`shared/data`.

- `api/v1` and `redirects.json` come from `scripts/release/site.mts` and are for
  everybody. Each lemma file is the output of `show --json`.
- `data` is for the two applications and can change at any time. The search
  index is one compressed JSONL file. Its first line gives the number of
  records, and the browser reads it as a stream in a worker.

`shared/snapshots/github-projects.json` has the stars, the last push and the
description of every listed project, with the day they were read. It is
committed and the build only reads it. The site workflow refreshes it before
each deploy; when GitHub does not answer, the committed one is used. A project
that GitHub does not show any more stays in the list, without links to it. To
refresh the snapshot by hand:

```sh
GITHUB_TOKEN=$(gh auth token) pnpm snapshot
```

`shared/snapshots/rattle-index.json` has the category of each project in
[Rattle Index](https://safdafang.github.io/rattle-index/) (data CC0) and the
address of its page there. It is kept and refreshed the same way, by hand with
`pnpm snapshot:categories`, which needs no token.

The worker runs the package's ranking from `cli/search/reply.mts` unchanged. Only
`shared/src/package.ts` imports from the package.

Two files of the main design are written from the index and committed. Their
scripts need only Python 3 and the result of `pnpm data`.

- `python3 main/scripts/plain-words.py` gives the plain sentences, which are
  kept in the script, to the lemmas they describe.
- `python3 main/scripts/drawings.py` works out an example for each statement it
  can read and draws it as beads.

`pnpm test` fails when one of them names a lemma that is not in the index. Run
both again after the index changes.

The build warns when the site passes 800 MB, because GitHub Pages stops at
1 GB, or when the compressed index passes 4 MB.

## Publish

`.github/workflows/pages.yml` builds and deploys on a push to main that touches
the sites, the package or its data, every Thursday for fresh stars, and by hand.

## Credits

The anatomy of the main design's pages (tiles, rows, facets, panels) follows
[rattle-index](https://safdafang.github.io/rattle-index/) (MIT). No code, icons,
drawings or typeface were copied. Fonts are Onest, Rubik and a subset of
JuliaMono (all OFL-1.1). Icons are Lucide (ISC).
