# Contributing

Two things help most: a goal that search should have found, and a result that is
wrong. Neither needs a checkout.

## Report a wrong answer

Open a [Wrong result](https://github.com/BackendCat/rattle-lemmas/issues/new/choose)
issue with

- the lemma id or the query you typed,
- the output of `npx -y rattle-lemmas --version`,
- the smallest example that fails, with the message of the AnTT checker.

If search found nothing, use the "Missing lemma" form of the same page and paste
the goal.

## Set up

Use the Node version in `.nvmrc` (`nvm use` reads it). Node 22 is the oldest
supported version, and CI runs both. Make a full clone, because `npm run ci`
compares files with the history of `main`.

```sh
npm ci
npx tsx cli/cli.mts find length reverse
```

The second command runs the search from its sources.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | The tests of `cli/` and `scripts/`. They need no Rattle checkout. |
| `npm run lint` | Biome: lint, formatting and the rules in `lint/`. `npm run format` fixes the formatting. |
| `npm run regenerate` | Rewrites the cards, the index, `public.json` and the counts. Needs the checkout. |
| `npm run ci` | Everything CI runs: the queue, lint, types, tests, proofs, the index and the installed package. |

For most changes to `cli/`, `npm test` and `npm run lint` are enough before a
pull request. CI runs the rest.

`npm run ci` needs x86-64 Linux, rustup and a C toolchain. The first run clones
Rattle into `.cache/rattle` and builds the AnTT checker there. Commit generated
files before you run it, because it compares them with `HEAD`.

It ends with the acceptance table: one row for each promise of a release, with
how many items were checked and how many passed. The result must equal the table
in [Release criteria](docs/MAINTAINING.md#release-criteria).
[scripts/release/README.md](scripts/release/README.md) says how to find the check
behind a row.

`lint/` holds two Biome plugins, written in GritQL and loaded by `biome.json`.
One wants braces around a body on its own line. The other wants a named constant
where a string literal decides something.

An object with named fields is an `interface`: the compiler and the editor show
it by its name, and it cannot turn into a computation. Everything else is a
`type`: unions, function types, intersections, aliases and types derived from a
constant.

A folder of `cli/` or `scripts/` imports only from the folders above it in
`scripts/checks/layers.test.mts`. If a file needs something from below, move that
thing to the folder it belongs to.

## Find your way

- [cli/README.md](cli/README.md) -- the program: how a search runs.
- [scripts/README.md](scripts/README.md) -- maintenance: the index, the library,
  the checks. Also how `*.check.mts` differs from `*.test.mts`.
- [data/README.md](data/README.md) -- which data files are written by hand.

## Add a lemma to the library

The library takes proofs that at least two repository owners wrote, from a
repository under MIT or Apache-2.0. The harvest collects them in
`data/harvest/queue.jsonl`, and `npm run promote` copies one into `src/` with its credit
and licence. A lemma typed into `src/` by hand does not pass the checks.

The commands are in [scripts/library/README.md](scripts/library/README.md), the
review in [Promotion](docs/MAINTAINING.md#promotion). If your lemma is not in the
queue, open a "Missing lemma" issue with a link to the proof.

## Everything else

Harvests, a new Rattle revision, renames and releases are in
[docs/MAINTAINING.md](docs/MAINTAINING.md).
