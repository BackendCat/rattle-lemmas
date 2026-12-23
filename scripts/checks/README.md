# scripts/checks

The checks behind the promises of a release, apart from the public contract and
the package, which are in [../release/](../release/README.md). `npm run ci` runs
all of them.

- `eval.mts` and `goals.mts` measure the search. `eval.mts` is also a command.
- `audit-sections.mts` writes `data/rattle/unprintable.json`, the lemmas that AnTT
  accepts only inside their section.
- `audit-consumers.mts` checks the printed statements, imports and examples with
  AnTT, as a project that uses them would.
- `parity.mts`, `literal.mts` and `doc-commands.mts` compare what the installed
  command and server print, and follow the printed and documented steps.
  `../release/pack-test.mts` calls them.
- `*.check.mts` files are tests that need the checkout. See
  [scripts/README.md](../README.md#testmts-and-checkmts).
- `layers.test.mts` has the order of the folders in `cli/` and `scripts/`, and
  refuses an import against it.
