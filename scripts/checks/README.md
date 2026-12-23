# scripts/checks

Checks of what a release promises. The promises are the table in
[Release criteria](../../docs/MAINTAINING.md#release-criteria).

```sh
npm run ci
```

The last step of this command is `acceptance.mts`. It runs `npm test`, `ci.mts`
and `npm run pack-test`, measures the search, and fails when a check failed or
the result differs from the published tables. `--write` publishes a new result.

To find the code behind a row of the table:

1. Find the promise in `CRITERIA` in `acceptance.mts`. Its key is, for example,
   `Check.PLANNER`.
2. Search the repository for `record(Check.PLANNER`. The check that calls it
   counts the row.

To add a promise, add a key to `Check` in `results.mts` and a row to `CRITERIA`,
and call `record` in the check.

- `ci.mts` compares the committed index, library and `public.json` with the
  pinned Rattle checkout. It clones and builds the checkout when there is none.
- `eval.mts` and `goals.mts` measure the search.
- `antt.mts` is not a check. It runs the AnTT checker for the other scripts.
- `*.check.mts` files are tests that need the checkout. See
  [scripts/README.md](../README.md#testmts-and-checkmts).
