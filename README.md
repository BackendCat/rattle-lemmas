# rattle-lemmas

Before you prove a helper lemma for a [Rattle](https://github.com/anthropics/rattle)
contract, ask whether someone already did.

Rattle proves contracts in AnTT, and AnTT tactics do no induction, so list and
arithmetic facts get proved by hand, over and over. We read 1,373 public Rattle
repositories and found 292 statements that two or more unrelated owners each
proved on their own. Most of that work was not needed:

| Answer | Statements | What to do |
|---|---:|---|
| `tactic` | 99 | No lemma needed: the default `grind` closes it as stated |
| `upstream` | 109 | Already in the pinned Rattle libraries, often under a name nobody guessed |
| `registry` | 47 | Checked lemma in this repository |
| `link-only` | 37 | Proved elsewhere under a licence we cannot copy; we link to it |

This repository is that answer as a tool: a search index over the pinned
upstream libraries, the ecosystem and a small checked library, a CLI and an
MCP server for agents, and a harvester that keeps it current.

## Ask first

```sh
git clone https://github.com/BackendCat/rattle-lemmas && cd rattle-lemmas && npm ci
npx tsx tools/find.mts --statement '(a b : Bool) → a && b ≡ true → a ≡ true'
npx tsx tools/find.mts --names length,take
npx tsx tools/find.mts --name length-take
```

Each hit is a card with the exact statement, where it lives and how to use it:

```json
{
  "name": "take_left",
  "home": "upstream",
  "import": "from native.List use take_left",
  "statement": "{ℓ} {A : Type ℓ} → (s t : List A) → take (length s) (s ++ t) ≡ s",
  "also_proved_by": 10
}
```

A `tactic` card carries the checked proof line and the imports it needs
instead of an import. A `registry` card carries the import from this library.
Compare premises and conclusion with your goal before you use a hit: search
ranks, the checker decides.

## For agents

[AGENTS.md](AGENTS.md) is one screen and starts with the query. The MCP
server runs over stdio:

```sh
claude mcp add rattle-lemmas -- npx tsx /path/to/rattle-lemmas/mcp/server.mts
```

Tools: `find_lemma` (statement, names or lemma name), `lemma` (full card and
sources), `how_to_import` (route and project setup). A skill for Claude is in
[skill/SKILL.md](skill/SKILL.md).

## Using a registry lemma in a Rattle crate

Rattle's Bazel rules accept third-party AnTT libraries: `antt_library` for the
lemmas, `rattle_logic` to mount them under a name, and the crate's
`proofs/Lib.antt` imports from that name, either into `default_tactic` for every
goal or as a hint for one goal. [docs/USING.md](docs/USING.md) has the exact
files. Modules that depend on Rattle's core specs (`Compare`, `Decimal`,
`Endian`) cannot be mounted this way yet; copy the lemma you need instead.

## How the answers are checked

- Every `registry` lemma and every `tactic` line is accepted by the AnTT checker
  at the pinned upstream revision ([UPSTREAM](UPSTREAM)), with no holes and no
  axioms. CI re-checks all of them without a cache and fails if the rebuilt
  index differs from the committed one.
- A statement is never weakened to make it check.
- `upstream` cards are read from the pinned sources. `unchecked` on such a card
  means the import route was inferred from the source tree, not run.
- Search quality is measured on a frozen set of real lemmas re-proved by a
  second owner: the right answer is in the top five for 88 of 89 held-out
  cases (68 at rank one), and for all 229 statements found in the last harvest.
  `npx tsx tools/eval.mts` reproduces the numbers.

## Keeping current

`npm run harvest` finds Rattle repositories pushed since the last run through
the GitHub API (`GITHUB_TOKEN` from the environment), within rate limits, at
most two requests at a time. It stores repository, commit, path, owner handle
and licence, nothing else, and writes candidates to `data/queue.json`.
`npm run promote -- <family>` copies a permissively licensed proof with its
author line into `src/`, and keeps it only if the checker accepts it.
`npm run ci` is what CI runs. The harvester never opens issues, pull requests
or comments anywhere.

## Limits

- Pinned to one upstream revision. A new Rattle release means a re-check.
- AnTT only on x86-64 Linux, like Rattle itself.
- The index answers "has this been proved, and how do I use it". It does not
  search Mathlib or prove new goals.

## Licence and provenance

MIT, see [LICENSE](LICENSE) and [NOTICE](NOTICE). Some modules adapt proofs from Rattle under
Apache-2.0 ([docs/Apache-2.0.txt](docs/Apache-2.0.txt)); their headers name the
upstream files. Proofs copied from community repositories keep an author line
with repository, revision and path, and MIT copies keep their notices in
[docs/MIT-notices.txt](docs/MIT-notices.txt). Statements from repositories
without a permissive licence are linked, never copied.

## How this was built

Designed and written by Claude Opus 5.5 and GPT-6.3 Astra, directed by
[@BackendCat](https://github.com/BackendCat).
