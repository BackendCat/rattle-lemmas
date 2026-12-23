# scripts/release

What a release promises, what users can rely on, and the package they get. The
promises are the table in
[Release criteria](../../docs/MAINTAINING.md#release-criteria).

```sh
npm run ci
```

The last step of this command is `acceptance.mts`. It runs `npm test`, `ci.mts`
and `npm run pack-test`, and measures the search. It fails when

- a check failed,
- the search lost a lemma that it found before,
- the result differs from the published tables.

`--write` publishes a new result and records what the search misses in
`data/search/misses.jsonl`.

To find the code behind a row of the table:

1. Find the promise in `CRITERIA` in `acceptance.mts`. Its key is, for example,
   `Check.PLANNER`.
2. Search the repository for `record(Check.PLANNER`. The check that calls it
   counts the row.

To add a promise, add a key to `Check` in `../shared/results.mts` and a row to
`CRITERIA`, and call `record` in the check.

- `ci.mts` compares the committed index, library and `public.json` with the
  pinned Rattle checkout. It clones and builds the checkout when there is none.
- `public.mts` writes `public.json`, the list of every id, name, command, flag,
  exit code and JSON field that is public. Its `checkPublic`, called by
  `ci.mts`, compares that file with the code and with the last release.
- `pack-test.mts` is `npm run pack-test`. It packs the package, installs it in
  an empty project and uses it there. Much of what it runs is in `../checks/`.
- `release-pins.mts` checks the versions named in the documents that ship.
- `contract-samples.mts` has the cards from which `public.mts` reads the JSON
  fields.
- `site.mts` writes the JSON of the public site.
- `clean.mts` empties `dist/` before a build.

Nothing here publishes. `.github/workflows/release.yml` does, and the steps are
in [Releasing rattle-lemmas](../../docs/MAINTAINING.md#releasing-rattle-lemmas).
