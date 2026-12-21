# rattle-lemmas -- design

Working name. Status: design, nothing built or published.

## The problem, in numbers

AnTT tactics do no induction, so whoever writes a Rattle proof states and proves
helper lemmas by hand. The official skill expects twenty checker runs or more per
proof. A scan of 300 recent Rattle repositories with proofs on (170 owners, 7,671
AnTT files, pinned commits, 2026-12-21) found:

- 4,450 explicit lemmas over shared names (std, native, Rattle.core), not over an
  author's own definitions;
- 212 lemma families proved independently by two or more owners;
- 123 of those 212 already exist upstream, 28 of the 30 most repeated among them.
  The most repeated one (a value out of a successful `get_elem?`) was re-proved by
  18 owners;
- 12 families with real inductive proofs from two or more owners have no upstream
  equivalent.

See the opening counts and "Top 30 by distinct owners" (row 1) in
`~/Develop/workbench/rattle-lemma-demand/report.md`.

So the main pain is not missing lemmas. It is that writers, mostly agents, do not
find the lemmas that exist, or cannot import them because they live inside another
proof. The second, smaller pain is a short list of lemmas that everyone needs and
nobody has published.

## What the project does

1. **Answers "is this fact already proved, and how do I import it?"** For a
   statement, a name or a set of mentioned names it returns matching lemmas with a
   ready import line, the mount it needs and the upstream version it was checked
   against. Three answers, never blurred: `upstream` (import from the pinned Rattle
   checkout), `registry` (import from this library), `none` (prove it yourself).
2. **Ships a small checked AnTT library** with the families that have no upstream
   home: the 12 found by the scan, plus importable copies of upstream lemmas that
   are hidden inside proofs and cannot be imported today.
3. **Serves both through an MCP server** so an agent asks before it proves, as a
   step in its normal loop.
4. **Keeps itself current** with a harvester that finds new repeated lemmas in the
   ecosystem and proposes them, and with CI that re-checks everything against a
   pinned upstream revision.

## Who it is for

Agents first. Most Rattle code is written by agents, and they pay the twenty-run
price. Every layout and output decision below is made for an agent reading the repo
cold: predictable paths, one obvious entry file, machine-readable index, copyable
import lines. Humans get the same files plus a README.

## Non-goals

- Not a proof checker. The pinned AnTT checker is the only judge.
- Not a mirror of the ecosystem. Lemmas whose source has no permissive licence are
  indexed by link only, never copied.
- No hand checking. A lemma is in the library only if CI checks it.
- No writes to other people's repositories: no automatic PRs, issues or stars.
- No search over Mathlib; AnTT Lemma Search already does that, and we link to it.

## Repository layout (agent-first)

```
AGENTS.md                 entry point for agents: what is here, how to search, how to import
README.md                 the same for humans, with the numbers above
skill/SKILL.md            installable skill: "before proving a helper lemma, search here"
antt-project.json         the library is a plain AnTT project
src/Lib.antt              root module; re-exports every area
src/<Area>.antt           one module per area: List, Elem, Nat, Bits, Bytes, ...
cards/<id>.json           one card per lemma (format below)
index/areas.json          generated: list of area names
index/<area>.json         generated: cards and upstream lemmas for one area
index/LEMMAS.md           generated: one table per area, grep-friendly
tools/                    TypeScript: harvester, checker runner, index builder, query CLI
mcp/                      TypeScript MCP server over the same area files as the CLI
UPSTREAM                  the pinned anthropics/rattle commit
```

Rules that keep it findable:
- A lemma's AnTT name follows upstream naming (`length-take`, `get_elem?-some`), so
  a guess an agent makes from upstream habits lands here too.
- Area modules are flat. One import line per area covers everything in it.
- Every card carries the exact import line. Nobody has to work out a module path.
- `AGENTS.md` stays under one screen and starts with the query command.

## Lemma card

```json
{
  "id": "elem.some-value",
  "statement": "(xs : List A) (i : ℕ) (v : A) → get_elem? xs i ≡ Some v → ...",
  "fingerprint": "sha256 of the normalised statement + names it depends on",
  "home": "registry",
  "import": "from rattle_lemmas.Elem use some-value",
  "mount": {"rattle_lemmas": "<path>"},
  "upstream": "3237c1496bb7566637d2bacf51c67d8c984d4e56",
  "checked": {"3237c14": "accepted"},
  "sources": [{"repo": "owner/name", "commit": "...", "path": "...", "licence": "MIT"}],
  "also_proved_by": 16
}
```

For `home: "upstream"` the import points into the pinned checkout and `sources`
lists the owners who re-proved it; that list is the evidence that the lemma is hard
to find.

## Identity and duplicates

A lemma is its normalised statement (bound variables renamed, spacing dropped) plus
the definitions it mentions at a given upstream version.
- Same statement, same definitions: one card. Keep the proof that checks fastest,
  credit every source in `sources`.
- Same-looking statement over different definitions (an author's own `take` versus
  `native.List.take`): different lemmas. The checker refuses one in place of the
  other, so this cannot go wrong silently.
- New upstream version: the same card, re-checked. A failure marks
  `checked[<rev>] = "refused"`; the lemma stays visible with that status until fixed.

Detecting that a lemma follows from others (one `grind (A, B)` run) and building a
dependency graph from `antt print --standalone` are later work, not v0.1.

## Query

Inputs, any of: a statement in AnTT text, a list of names it mentions, a lemma name.
Ranking: exact fingerprint, then same names with the same shape, then overlap of
mentioned names. Output: at most 5 cards, each with `home`, import line, statement
and status. The CLI and MCP share one query function.

MCP tools:
- `find_lemma(statement? , names? , name?)` -> cards
- `lemma(id)` -> one card with its full text and sources
- `how_to_import(id)` -> the import line, the mount and, for upstream, the project
  setup it needs

Later, if cheap enough: `try_close(goal)` runs the local checker with `omega`,
`grind` and the top candidates and returns the first term that checks.

## Harvester

Builds on the scan's `refresh.mts`. Incremental: only repositories pushed since the
last run. Official GitHub API and `git clone --depth 1` only, inside the rate
limits, with backoff and a local cache. No personal data: repository, commit, path,
owner handle, licence. Output: candidate families with counts, matched against
upstream and the library, written to a local queue for review. It never opens PRs
anywhere.

## Checking

The pinned AnTT checker (built in `~/Develop/workbench/rattle-compat-spike/`) runs
`antt check` over the library in parallel. A card is `accepted` only on exit 0 with
no holes and no axioms. Index generation fails if a library card is not accepted.

## Licences

Our own code: MIT. Upstream is Apache-2.0: a lemma copied out of upstream keeps its
Apache-2.0 notice in its file, and the README says which files those are. A lemma
copied from a community repo needs a permissive licence and keeps its author line;
otherwise we link to it or prove it ourselves.

## Milestones

1. **Index and query CLI** over upstream plus the scan's 212 families. Check: for
   the 123 upstream-covered families the top answer is the right upstream import.
2. **MCP server** over the same query, plus `AGENTS.md` and `skill/SKILL.md`.
3. **Library v0.1**: the 12 missing families and the hidden upstream lemmas, every
   card accepted by the checker.
4. **Harvester and CI**: incremental run, re-check on the pinned revision, generated
   index.
5. **Release** after the owner's yes: README with the numbers, one comment where
   useful, a link from AnTT Lemma Search if its author wants one.

Each milestone ends with its check green and one short note in the overhead log
(`~/Develop/workbench/rattle-compat-overhead/LOG.md`).

## Open questions

- Name. `rattle-lemmas` is free on GitHub today; decide before release.
- Whether to offer the upstream-hidden copies as a PR to AnTT Lemma Search instead
  of hosting them. Decide after milestone 3.
