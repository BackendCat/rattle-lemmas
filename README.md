# rattle-lemmas

[![CI](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml/badge.svg)](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](package.json)
[![MCP server](https://img.shields.io/badge/MCP-server-8A2BE2.svg)](#for-agents)

Before you prove a helper lemma for a [Rattle](https://github.com/anthropics/rattle)
contract, ask whether someone already did.

Rattle proves contracts in AnTT, and AnTT tactics do no induction, so list and
arithmetic facts get proved by hand, over and over. The 2026-12-21 harvest
covered 1,373 public repositories and found 292 statement families with at
least two owner handles and two distinct normalized proof hashes. These
checks do not establish independent authorship.

| Harvest outcome | Statements | What it means |
|---|---:|---|
| `tactic` | 99 | No lemma needed: the default `grind` closes it as stated |
| `upstream` | 109 | Already in the pinned Rattle libraries: 8 as a public lemma, 86 in one step from one, 15 only as a hidden lemma |
| `registry` | 47 | In this repository: 29 checked copies, 15 one-step uses of them, 3 direct |
| `link-only` | 37 | Only source links are available in the [snapshot queue](https://github.com/BackendCat/rattle-lemmas/blob/ea721251efc6b900022488c31038d74ede94690b/data/queue.json) |

The table uses the [2026-12-21 summary](https://github.com/BackendCat/rattle-lemmas/blob/ea721251efc6b900022488c31038d74ede94690b/data/harvest-summary.json).
Weekly proposals add families and witness locations separately from this snapshot.
In a checkout, `npx tsx tools/numbers.mts` reconciles the current counts.

This repository turns that into a tool: a search index over the pinned
upstream libraries, the ecosystem and a small checked library, a CLI and an
MCP server for agents, and a harvester that keeps it current.

## Ask first

Requires Node 22 or newer. Before publication, use the checkout commands
below and open `docs/INDEX.md`, `docs/USING.md` and `AGENTS.md` locally.
Versioned documentation links resolve once the matching tag exists.
After npm publication, run search or start the stdio MCP server from any
directory.

```sh
npx -y rattle-lemmas@0.1.0 find length take
npx -y rattle-lemmas@0.1.0 mcp
```

To mount registry lemmas in a standalone project, use a local install and Git
with `clone --revision` support. In the consumer directory run

```sh
npm install rattle-lemmas@0.1.0
git clone --depth 1 --revision "$(cat node_modules/rattle-lemmas/UPSTREAM)" --no-tags https://github.com/anthropics/rattle.git rattle
RATTLE_UPSTREAM="$PWD/rattle" node_modules/.bin/rattle-lemmas setup
```

Mount `rattle_lemmas` at `node_modules/rattle-lemmas` and enable `nat`.
Your project's own `std` and `native` mounts must point into the same checkout
you passed to `setup` as `RATTLE_UPSTREAM`.
Repeat setup after reinstalling. The core and Prelude extracts ship with
the library. To check a clone directly, point `std` and `native` in
`antt-project.json` at your pinned toolchain and run `antt check src`.

For development, run the source tools from a checkout.

```sh
git clone https://github.com/BackendCat/rattle-lemmas && cd rattle-lemmas && npm ci
npx tsx tools/find.mts --statement '(a b : Bool) -> a && b = true -> b = true'
npx tsx tools/find.mts length take
npx tsx tools/find.mts --name take_left
```

Statements can be written in ASCII (`->`, `=`, `<=`, `Nat`) or in AnTT symbols.
Each hit is a card: the exact statement, where it lives and how to use it.
Abbreviated:

```json
{
  "id": "tactic.and-right",
  "name": "and-right",
  "home": "tactic",
  "match": "shape",
  "score": 0.92,
  "statement": "(a b : Bool) → a && b ≡ true → b ≡ true",
  "status": "accepted",
  "imports": ["from std.Bool use ◌&&◌, Bool, true", "from std.Path use ◌≡◌"],
  "proof": "grind",
  "also_proved_by": 5
}
```

- `home` is one of `tactic`, `upstream`, `upstream-hidden`, `registry` or
  `link-only`. A `tactic` card carries the checked proof line and its imports.
  Public `upstream` and `registry` hits carry an `import` line.
- `status: accepted` means the checker ran this answer at the pinned revision.
  `inferred` on an upstream card means the import route was read from the
  source tree, not run. Hidden and link-only cards have no public import, and
  their evidence is `unchecked`.
- `also_proved_by` counts the distinct owners whose repositories prove it.
- When nothing matches well, the answer says so (`No confident match`) and lists
  the closest hits separately, instead of passing them off as answers.

Compare premises and conclusion with your goal before you use a hit: search
ranks, the checker decides. [docs/INDEX.md](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/docs/INDEX.md) explains every field,
mounts and the setup a standalone project needs.

## For agents

[AGENTS.md](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/AGENTS.md) is one screen and starts with the query. The MCP server
runs over stdio; from the repository root:

```sh
claude mcp add rattle-lemmas -- "$PWD/node_modules/.bin/tsx" "$PWD/mcp/server.mts"
```

Tools: `find_lemma` (statement, names or lemma name), `lemma` (full card and
sources), `how_to_import` (route and project setup; for a hidden upstream lemma
it returns this repository's checked copy when there is one). A skill for
Claude is in [skill/SKILL.md](skill/SKILL.md).

## Using a registry lemma in a Rattle crate

[docs/USING.md](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/docs/USING.md) walks through it with a real crate: copy the
module into a small `antt_library`, pass it to `rattle_logic`, and import the
lemma in `proofs/Lib.antt`, either into `default_tactic` for every goal or as
a hint for one goal. The recipe was built with the Rattle compiler at the
pinned revision. It works for the modules that build only on the standard
library (`Bool`, `Bytes`, `Elem`, `Lookup`, `Powers`, `Slice`). The others build
on vendored core specs and need additional files. They work from a
standalone AnTT project ([Registry imports](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/docs/INDEX.md#registry-imports)).

## How the answers are checked

- Every `registry` lemma and every `tactic` line is accepted by the AnTT checker
  at the pinned upstream revision ([UPSTREAM](UPSTREAM)), with no holes and no
  axioms. `npm run ci` re-checks all of them without a cache and fails if the
  rebuilt index differs from the committed one.
- A statement is never weakened to make it check.
- On 89 frozen queries from second-owner repositories, the expected answer
  ranks in the top five for 87 and first for 68, including with ASCII queries.
  In a separate replay of 229 reviewed answers and promotions, the top five
  contain the target card for 229 and the exact goal for 222. A declaration
  can serve several goals.
  `npx tsx tools/eval.mts` reproduces these numbers.

## Keeping current

The local `npm run harvest` reads GitHub using `GITHUB_TOKEN`. It scans
temporary shallow clones and keeps a local backlog for later batches.
[The registry guide](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/docs/INDEX.md#keeping-the-registry-current)
covers complete scans and review of changes and retirements. Retirement
keeps the evidence and hides the answer from search and MCP. One returning
witness restores it automatically.
Reviewed recipes live in [data/answers.json](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/data/answers.json).

The [weekly workflow](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/.github/workflows/harvest.yml)
starts fresh and reads up to 300 repositories. It proposes new families
in `data/queue.json` and additional witnesses for existing families in
`data/harvest-witnesses.json`. A push or line shift that leaves the proof
unchanged in the same file adds no witness. Existing rows stay byte-identical, including
withheld text and owner counts. Unread repositories can be sampled again.
Additions and revivals trigger proposals. Each revival is flagged for review. An open harvest PR stays untouched until
a maintainer merges or closes it.

`npm run promote -- <family>` copies a permissively licensed proof with its
author line and licence notice into `src/`, and keeps it only if the checker
accepts it.

## Limits

- Pinned to one upstream revision. A new Rattle release means a re-check.
- AnTT runs on x86-64 Linux only, like Rattle itself.
- In a Rattle crate, only the standard-library modules have been verified end to end
  ([docs/USING.md](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/docs/USING.md#which-modules-can-be-copied)).
- The index answers "has this been proved, and how do I use it". It does not
  search Mathlib or prove new goals.

## Licence and provenance

MIT, see [LICENSE](LICENSE) and [NOTICE](NOTICE). Some modules adapt proofs from
Rattle and from community projects under Apache-2.0
([docs/Apache-2.0.txt](docs/Apache-2.0.txt)). For community copies, read the
author line for the repository, revision and path. MIT notices are in
[docs/MIT-notices.txt](docs/MIT-notices.txt). For upstream adaptations, check
the module header and [UPSTREAM](UPSTREAM). For a registry card with
`copiedFrom`, the first source returned by MCP `lemma(id)` identifies the
original declaration by revision, path and line.
Statements whose source does not allow copying are linked, never copied.

## How this was built

Designed and written by Claude Opus 5.5 and GPT-6.3 Astra, directed by
[@BackendCat](https://github.com/BackendCat).
