# scripts/index

Builds `data/index/`, the files that search reads. Start at `build-index.mts`.
It takes, in this order:

1. the lemmas of the pinned Rattle checkout (`index-upstream.mts`),
2. the reviewed families (`index-ecosystem.mts`),
3. the lemmas of this library (`registry.mts`) and the short proofs that search
   offers as examples (`answers.mts`),

and hands them to `writeIndex` in `index-files.mts`. It asks the AnTT compiler
for the definitions in each statement (`compiler.mts`), writes the files and
compares them with what the compiler reports.

```sh
npx tsx scripts/index/build-index.mts
```

`npm run regenerate` includes this step. `../release/ci.mts` calls `buildIndex`
from the same file and compares the result with the commit.
