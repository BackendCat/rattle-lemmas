# Contributing

Two things help most: a goal that search should have found, and a result that is
wrong. Neither needs a checkout.

## Report a wrong answer

Open a
[Wrong result](https://github.com/BackendCat/rattle-lemmas/issues/new/choose)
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
| `npm run ci` | The queue, lint, types, tests, proofs, the index and the installed package. |
| `npm run docs:diagrams` | Renders the architecture diagrams. Needs Java. CI checks them in a job of its own. |

For most changes to `cli/`, `npm test` and `npm run lint` are enough before a
pull request. CI runs the rest.

### The full check

`npm run ci` needs x86-64 Linux, rustup and a C toolchain. The first run clones
Rattle into `.cache/rattle` and builds the AnTT checker there. Commit generated
files before you run it, because it compares them with `HEAD`.

It ends with the acceptance table: one row for each promise of a release, with
how many items were checked and how many passed. The result must equal the table
in [Release criteria](docs/MAINTAINING.md#release-criteria).
[scripts/release/README.md](scripts/release/README.md) says how to find the
check behind a row.

## Find your way

- [cli/README.md](cli/README.md) -- the program: how a search runs.
- [scripts/README.md](scripts/README.md) -- maintenance: the index, the library,
  the checks. Also how `*.check.mts` differs from `*.test.mts`.
- [data/README.md](data/README.md) -- which data files are written by hand.
- [docs/architecture/overview.md](docs/architecture/overview.md) -- diagrams of
  the parts, the data and one search.
- [docs/DESIGN.md](docs/DESIGN.md) -- why the answers can be trusted, and the
  words used in the code.

## Code style

### What the linter checks

Biome formats the code and runs the usual rules. Two plugins of our own, written
in GritQL, are in `lint/`:

- Braces around the body of every `if`, `else` and loop, except a `return`,
  `throw`, `break` or `continue` on a line of about 80 characters or less.
- A named constant where a string literal decides something.

It also refuses `forEach`, and an object type written as a `type`. An object
with named fields is an `interface`: the compiler and the editor show it by its
name, and it cannot turn into a computation. Everything else is a `type`:
unions, function types, intersections, aliases and types derived from a
constant.

### What the linter cannot check

Layout:

- A blank line marks a change of role: read the inputs, check them, do the work,
  answer. A small function stays in one piece.
- Neighbouring checks look alike: if one of them needs braces, all have them.
- `let` stands right above the loop or `try` that changes it.

Comments:

- A comment above anything with a name is a `/** */`, so the editor shows it
  where the name is used. That includes the fields of an interface or a schema.
  `//` is for the next line inside a body.
- A field with a comment is a paragraph of its own, with a blank line above the
  comment and below the field. Fields without one stand together.

Expressions:

- Results come in the order of the signature: a function that returns
  `string | undefined` ends in `condition ? problem : undefined`.
- `for...of` when the body acts, `map` or `filter` when a list becomes a list,
  `reduce` rarely.
- Write an AnTT symbol as itself, with its code point beside the constant:
  `'→'; // U+2192`. Escape only a range or a symbol that is invisible or looks
  like another one, and name it in a comment.

### Which folder may import which

A folder of `cli/` or `scripts/` imports only from the folders above it in
`scripts/checks/layers.test.mts`, which `npm test` runs. If a file needs
something from below, move that thing to the folder it belongs to.

### Markdown

Wrap at 80 characters. Mark lists with `-`, keep a paragraph under 500
characters and use ASCII punctuation: `--`, `->` and straight quotes.
`scripts/checks/markdown.test.mts` checks these three and the links.

## Add a lemma to the library

The library takes proofs that at least two repository owners wrote, from a
repository under MIT or Apache-2.0. The harvest collects them in
`data/harvest/queue.jsonl`, and `npm run promote` copies one into `src/` with
its credit and licence. A lemma typed into `src/` by hand does not pass the
checks.

The commands are in [scripts/library/README.md](scripts/library/README.md), the
review in [Promotion](docs/MAINTAINING.md#promotion). If your lemma is not in
the queue, open a "Missing lemma" issue with a link to the proof.

## Everything else

Harvests, a new Rattle revision, renames and releases are in
[docs/MAINTAINING.md](docs/MAINTAINING.md).
