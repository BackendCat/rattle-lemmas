# scripts

Maintenance: everything that produces or checks what `cli/` ships. None of it is
in the npm package. The scripts import from `cli/`, and `cli/` never imports
from here.

| To do this | Start at |
| --- | --- |
| Collect proofs from public repositories | [harvest/](harvest/README.md), `collect.mts` |
| Build the search index | [index/](index/README.md), `build-index.mts` |
| Add a lemma to the library | [library/](library/README.md), `promote.mts` |
| Measure the search, audit the printed files | [checks/](checks/README.md), `eval.mts` and `audit-sections.mts` |
| Check the release criteria, test the package | [release/](release/README.md), `acceptance.mts` and `pack-test.mts` |

A folder imports only from the rows above its own and from `shared/`, which has
no command: `antt.mts` runs the AnTT checker, `declarations.mts` reads AnTT
source, `json.mts` writes the committed JSON files and `results.mts` records the
rows of the acceptance table. `checks/layers.test.mts` keeps this order, for
`cli/` as well. Test files may import from anywhere. `docs/` renders the
architecture diagrams and imports from no other folder here.

A file with an `@example` in its header is a command, and the example runs it.
The other files are modules. `npm run regenerate` runs the commands that write
generated files, in the right order.

Most commands need the pinned Rattle checkout and its checker. See
[Pinned checkout](../docs/MAINTAINING.md#pinned-checkout).

## `*.test.mts` and `*.check.mts`

Both are written with `node:test`. They differ in what they need.

- `*.test.mts` runs after `npm ci` alone. `npm test` runs all of them, here and
  in `cli/`.
- `*.check.mts` compares the repository with the pinned Rattle checkout or runs
  the AnTT checker. `npm test` skips these files. `release/ci.mts` lists them by
  name and runs them as part of `npm run ci`, so a new one has to be added
  there.
