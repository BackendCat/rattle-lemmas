# rattle-lemmas

Before you prove a helper lemma for a [Rattle](https://github.com/anthropics/rattle)
contract, ask whether someone already did.

Rattle proves contracts in AnTT, and AnTT tactics do no induction, so list and
arithmetic facts get proved by hand, over and over. We read 1,373 public Rattle
repositories and found 292 statements that at least two different owners each
proved with their own proof. Most of that work was not needed:

| Harvest outcome | Statements | What it means |
|---|---:|---|
| `tactic` | 99 | No lemma needed: the default `grind` closes it as stated |
| `upstream` | 109 | Already in the pinned Rattle libraries: 8 as a public lemma, 86 in one step from one, 15 only as a hidden lemma |
| `registry` | 47 | In this repository: 29 checked copies, 15 one-step uses of them, 3 direct |
| `link-only` | 37 | Proved elsewhere under terms we cannot copy; listed in [data/queue.json](data/queue.json) |

The counts come from [data/harvest-summary.json](data/harvest-summary.json);
`npx tsx tools/numbers.mts` reconciles them with the tracked data.

This repository turns that into a tool: a search index over the pinned
upstream libraries, the ecosystem and a small checked library, a CLI and an
MCP server for agents, and a harvester that keeps it current.

## Ask first

Requires Node 22 or newer.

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
  `link-only`. A `tactic` card carries the checked proof line and its imports;
  the others carry an `import` line.
- `status: accepted` means the checker ran this answer at the pinned revision.
  `inferred` on an upstream card means the import route was read from the
  source tree, not run. Hidden and link-only cards have no public import, and
  their evidence is `unchecked`.
- `also_proved_by` counts the distinct owners whose repositories prove it.
- When nothing matches well, the answer says so (`No confident match`) and lists
  the closest hits separately, instead of passing them off as answers.

Compare premises and conclusion with your goal before you use a hit: search
ranks, the checker decides. [docs/INDEX.md](docs/INDEX.md) explains every field,
mounts and the setup a standalone project needs.

## For agents

[AGENTS.md](AGENTS.md) is one screen and starts with the query. The MCP server
runs over stdio; from the repository root:

```sh
claude mcp add rattle-lemmas -- "$PWD/node_modules/.bin/tsx" "$PWD/mcp/server.mts"
```

Tools: `find_lemma` (statement, names or lemma name), `lemma` (full card and
sources), `how_to_import` (route and project setup; for a hidden upstream lemma
it returns this repository's checked copy when there is one). A skill for
Claude is in [skill/SKILL.md](skill/SKILL.md).

## Using a registry lemma in a Rattle crate

See [Registry imports](docs/INDEX.md#registry-imports): which mount a module
needs, and how a crate's `proofs/Lib.antt` imports a lemma, either into
`default_tactic` for every goal or as a hint for one goal. Modules that build
on Rattle's core specs (`Bits`, `Compare`, `Decimal`, `Endian`, `List`, `Nat`,
`Prelude`) need the generated project's mounts.

## How the answers are checked

- Every `registry` lemma and every `tactic` line is accepted by the AnTT checker
  at the pinned upstream revision ([UPSTREAM](UPSTREAM)), with no holes and no
  axioms. `npm run ci` re-checks all of them without a cache and fails if the
  rebuilt index differs from the committed one.
- A statement is never weakened to make it check.
- Search is measured on a frozen set of 89 real lemmas that a second owner
  re-proved: the right answer is in the top five for 87 (68 at rank one), the
  same when the queries are rewritten in ASCII. Replaying the 229 statements
  from the last harvest finds all of them in the top five.
  `npx tsx tools/eval.mts` reproduces these numbers.

## Keeping current

`npm run harvest` finds Rattle repositories pushed since the last run through
the GitHub API (`GITHUB_TOKEN` from the environment), within rate limits and at
most two requests at a time, reads them from temporary shallow clones and
groups the statements it finds against the pinned checkout. A local backlog
carries over what one run does not reach. Published data keeps the repository,
commit, path, owner handle and licence of each source, plus the statement when
its licence allows; [docs/INDEX.md](docs/INDEX.md) lists what the local cache
holds. Reviewed answers live in [data/answers.json](data/answers.json) and a
harvest never removes them.

`npm run promote -- <family>` copies a permissively licensed proof with its
author line and licence notice into `src/`, and keeps it only if the checker
accepts it. Promotion is a reviewed, manual step. The harvester only reads from
GitHub; it never opens issues, pull requests or comments.

## Limits

- Pinned to one upstream revision. A new Rattle release means a re-check.
- AnTT runs on x86-64 Linux only, like Rattle itself.
- The index answers "has this been proved, and how do I use it". It does not
  search Mathlib or prove new goals.

## Licence and provenance

MIT, see [LICENSE](LICENSE) and [NOTICE](NOTICE). Some modules adapt proofs from
Rattle and from community projects under Apache-2.0
([docs/Apache-2.0.txt](docs/Apache-2.0.txt)); file headers say which parts.
Every copied proof keeps an author line with repository, revision and path, and
MIT copies keep their notices in [docs/MIT-notices.txt](docs/MIT-notices.txt).
Statements whose source does not allow copying are linked, never copied.

## How this was built

Designed and written by Claude Opus 5.5 and GPT-6.3 Astra, directed by
[@BackendCat](https://github.com/BackendCat).
