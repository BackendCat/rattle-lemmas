Before proving a helper, run `npx tsx tools/find.mts --names length,take`
from this repo (run `npm ci` once), or call MCP `find_lemma(names=["length","take"])`.
For a goal use `--statement '...'` or `statement`. For a known lemma use
`--name length-take` or `name`.

Compare the premises, conclusion and definitions with your goal. In MCP,
`lemma(id)` gives the full card and sources. `how_to_import(id)` gives setup.

- `tactic` - No lemma needed. Use the checked `proof` line with the listed `imports`.
- `upstream` - Use the pinned Rattle checkout. Resolve the mount from its
  root and copy the import line. Rattle specs need the generated project.
- `upstream-hidden` - No public import. Look for a public equivalent among
  the other hits, then prove it locally if needed.
- `registry` - Mount this library as indicated and copy the import line.
- `none` - No indexed import. Prove it locally. If search returns no hits,
  try the names from the goal before starting a proof.

Skip refused cards. Imports marked `unchecked` are inferred from source.
Run the checker in your project. See [index notes](docs/INDEX.md) for setup.
