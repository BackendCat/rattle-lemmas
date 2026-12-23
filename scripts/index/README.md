# scripts/index

Builds `data/index/`, the files that search reads. Start at `build-index.mts`.
It takes, in this order:

1. the lemmas of the pinned Rattle checkout (`index-upstream.mts`),
2. the reviewed families (`index-ecosystem.mts`),
3. the lemmas of this library and the checked examples (from `../library/`),

and hands them to `writeIndex` in `index-files.mts`, which writes the files and
has `compiler.mts` compare them with what the AnTT compiler reports.

```sh
npx tsx scripts/index/build-index.mts
```

`npm run regenerate` includes this step. Importing `build-index.mts` also
rebuilds the index: `../checks/ci.mts` relies on that.

Two commands here do not build the index. `site.mts` writes the JSON of the
public site, and `vendor.mts` copies Rattle's core definitions to `src/Vendor`.

`harvest` in `declarations.mts` reads the declarations of an AnTT file. It has
nothing to do with `../harvest/`.
