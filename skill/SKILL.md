---
name: rattle-lemmas
description: Search for existing AnTT proofs and imports before writing a helper lemma for a Rattle spec, contract or open goal.
license: MIT
---

# Find a Rattle helper lemma

Before you state and prove a helper lemma, query rattle-lemmas.

Call MCP `find_lemma` with the AnTT goal as `statement`, a list of `names`
it mentions, or a guessed lemma `name`. Without MCP, run
`npx -y rattle-lemmas@0.1.0 find length take` or
`npx tsx tools/find.mts --names length,take` in the rattle-lemmas checkout,
substituting names from the goal. Use `--statement '...'` for a whole goal.

Compare premises and definitions with `lemma(id)`. For `tactic`, use
the `proof` line with the listed `imports`. For `upstream` or
`registry`, follow `how_to_import(id)` or the CLI mount and import line.
Check the proof in your project. Skip refused cards.

For `upstream-hidden`, ask `how_to_import` for a checked registry copy or
look for a public equivalent. For `upstream`, `accepted` means a checked
proof imported this route. An `inferred` route comes from exports.
If no hit fits or the only match is `link-only`, prove the helper locally.
