# scripts

Maintenance: everything that produces or checks what `cli/` ships. None of it
is in the npm package. The scripts import from `cli/`, and `cli/` never imports
from here.

| To do this | Start at |
| --- | --- |
| Collect proofs from public repositories | [harvest/](harvest/README.md), `collect.mts` |
| Add a lemma to the library | [library/](library/README.md), `promote.mts` |
| Build the search index | [index/](index/README.md), `build-index.mts` |
| Check the release criteria | [checks/](checks/README.md), `acceptance.mts` |
| Pin the public surface, test the package | [release/](release/README.md), `public.mts` and `pack-test.mts` |

The rows are in the order in which a lemma passes through them. The folders
import from each other: `checks/antt.mts`, which runs the AnTT checker, and
`index/declarations.mts`, which reads AnTT source, are used in most of them.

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
  the AnTT checker. `npm test` skips these files. `checks/ci.mts` lists them by
  name and runs them as part of `npm run ci`, so a new one has to be added there.
