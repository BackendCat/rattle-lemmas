Before proving a helper, run `npx tsx tools/find.mts --names length,take`
from this repo (run `npm ci` once), or call MCP `find_lemma(names=["length","take"])`.
For a goal use `--statement '...'` or `statement`. For a known lemma use
`--name length-take` or `name`.

Compare the premises, conclusion and definitions with your goal. In MCP,
`lemma(id)` gives the full card and sources. `how_to_import(id)` gives setup.

- `tactic` - No lemma needed. Use the checked `proof` line with the listed `imports`.
- `upstream` - Use the pinned Rattle checkout. Resolve the mount from its
  root and copy the import line. Rattle specs need the generated project.
- `upstream-hidden` - No public upstream import. Check `how_to_import` for
  a checked copy, then look for a public equivalent or prove it locally.
- `registry` - Mount this library as indicated and copy the import line.
- `link-only` - No indexed import. Prove it locally. If search returns no hits,
  try the names from the goal before starting a proof.

Skip refused cards. An `inferred` route comes from exports. An `accepted`
upstream route was imported by a checked proof line.
Run the checker in your project. See [index notes](docs/INDEX.md) for setup,
and [docs/USING.md](docs/USING.md) for a Rattle crate built with Bazel.

## Working on this repo

Edit the sources and reviewed data. Regenerate `cards/` with
`npx tsx tools/write-cards.mts` and `index/` with `npx tsx tools/build-index.mts`.
Use the pinned checkout in `.cache/rattle` or set `RATTLE_UPSTREAM`.
After committing generated files, run `npm run ci` to check types, tests,
proofs and index drift against HEAD. See [maintenance instructions](docs/INDEX.md).
