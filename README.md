# rattle-lemmas

[![CI](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml/badge.svg)](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](package.json)
[![MCP server](https://img.shields.io/badge/MCP-server-8A2BE2.svg)](#for-agents)

Before proving a helper lemma for a [Rattle](https://github.com/anthropics/rattle)
contract, check whether someone has already proved it. AnTT tactics don't
perform induction, so people often reprove list and arithmetic facts by hand.

The CLI and MCP server search the Rattle libraries, this repository's
checked lemmas (the registry) and proofs found in public projects. A result
can give you an import, a proof line or a link to the source.

| [Summary date](docs/INDEX.md#harvest-counts) | Upstream lemmas | Ecosystem families | Checked registry lemmas | Checked proof lines |
| --- | ---: | ---: | ---: | ---: |
| [2026-12-21](data/harvest-summary.json) | 10,887 | 241 | 70 | 200 |

## Install

With Node 22 or newer and npm, run either command from any directory.
The package includes the index, so searches run offline after installation.

```sh
npx -y rattle-lemmas@0.1.0 find length take
npx -y rattle-lemmas@0.1.0 mcp
```

The first command searches for lemmas about `length` and `take`. The second
starts the [MCP server](#for-agents) over stdio.

To contribute, run the tools from a checkout.

```sh
git clone https://github.com/BackendCat/rattle-lemmas.git
cd rattle-lemmas
npm ci
npx tsx tools/find.mts length take
```

## Find a proof

Search for the statement you need. You can type `->` for the arrow and
`=` for equality.

```sh
npx -y rattle-lemmas@0.1.0 find --statement '(a b : Bool) -> a && b = true -> b = true'
```

The first result, `tactic.and-right`, suggests `grind`. Combine its
`imports`, `statement`, `parameters` and `proof` in your AnTT module.
In a standalone project, [mount `std` and enable `nat`](docs/INDEX.md#checked-proof-lines)
for this use of `grind`.

```antt
from std.Bool use ◌&&◌, Bool, true
from std.Path use ◌≡◌

and-right : (a b : Bool) → a && b ≡ true → b ≡ true
and-right a b hyp2 = grind
```

Compare the premises, conclusion and definitions with your goal, then run
the checker in your project. If you only know the names involved, see
[search options and result fields](docs/INDEX.md#search).

## For agents

For clients that use `mcpServers`, add this entry to your MCP configuration.

```json
{
  "mcpServers": {
    "rattle-lemmas": {
      "command": "npx",
      "args": ["-y", "rattle-lemmas@0.1.0", "mcp"]
    }
  }
}
```

Use `find_lemma` to search, then pass a result's `id` to `lemma` for the full
statement and sources or `how_to_import` for project setup.
See [client setup](docs/INDEX.md#mcp-and-skill), [AGENTS.md](https://github.com/BackendCat/rattle-lemmas/blob/v0.1.0/AGENTS.md)
and the [Claude skill](skill/SKILL.md).

## Limits

- The checker uses the Rattle revision in [UPSTREAM](UPSTREAM). AnTT and
  Rattle need x86-64 Linux. Search only needs Node and the dependencies.
- AnTT checked the registry lemmas and proof lines at that revision without
  holes or axioms. An `inferred` import comes from the source exports.
  A hidden lemma has no public upstream import.
- Search ranks existing results. It can miss a proof or suggest a similar
  statement with different assumptions.

## Guides

- [Use a registry lemma in a Bazel crate](docs/USING.md). The example covers
  a rule for every goal and a hint for one goal. Six modules have been
  checked in a crate.
- [Set up a standalone AnTT project](docs/INDEX.md#registry-imports).
  The guide also covers [local npm installs](docs/INDEX.md#from-a-local-npm-install).
- [Rebuild the index and review new proofs](docs/INDEX.md#keeping-the-registry-current).
- [Check search accuracy](docs/INDEX.md#evaluation).

## Licence and provenance

The project uses the [MIT licence](LICENSE). Adapted proofs retain their
source credits in the module headers and author lines. See [NOTICE](NOTICE),
[Apache-2.0](docs/Apache-2.0.txt) and the [MIT notices](docs/MIT-notices.txt).
When a source does not permit copying, the index links to it.

## How this was built

Designed and written by Claude Opus 5.5 and GPT-6.3 Astra, directed by
[@BackendCat](https://github.com/BackendCat).
