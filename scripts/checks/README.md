# scripts/checks

The checks behind the promises of a release, apart from the public contract and
the package, which are in [../release/](../release/README.md). `npm run ci` runs
all of them.

- `eval.mts` and `goals.mts` measure the search, and `ranks.mts` counts for
  them. `eval.mts` is also a command.
- `audit-sections.mts` writes `data/rattle/unprintable.json`, the lemmas that
  AnTT accepts only inside their section.
- `audit-consumers.mts` checks the printed statements, imports and examples with
  AnTT, as a project that uses them would. `installed.mts` lists the texts.
- `parity.mts` compares what the installed command and server print.
- `literal.mts` follows the printed steps, and `doc-commands.mts` the steps in
  the README, the user guide and the skill. `../release/pack-test.mts` runs
  them.
- `*.check.mts` files are tests that need the checkout. See
  [scripts/README.md](../README.md#testmts-and-checkmts).
- `layers.test.mts` has the order of the folders in `cli/` and `scripts/`, and
  refuses an import against it.
- `markdown.test.mts` keeps the paragraphs of the documents short and their
  links working.
