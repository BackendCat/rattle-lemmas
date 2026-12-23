# scripts/library

The lemmas of this library: AnTT source in `src/`, one card each in
`data/cards/`.

## Add a lemma

A lemma comes from a family in `data/harvest/queue.jsonl`. Take its fingerprint,
or a unique prefix, and choose the file in `src/`, here `src/Nat.antt`:

```sh
GITHUB_TOKEN="$(gh auth token)" npm run promote -- "$fingerprint" --module Nat
npm run regenerate
```

`promote.mts` reads the proof and its licence at the recorded commit, checks the
library with it, and only then changes `src/`, `data/cards/`,
`data/review/promoted.json`, the index and the notices.

A lemma typed into `src/` by hand is refused with "No permissively licensed
source", "Missing family" or "Duplicate family": `registryCard` in
`../index/registry.mts` wants the credit of a copied proof and the family that
the lemma stands for. The whole procedure is in
[Promotion](../../docs/MAINTAINING.md#promotion).

## The other files

- `write-cards.mts` rewrites `data/cards/` from `src/`. It does not delete the
  card of a lemma that is gone.
- `reexports.mts` keeps the old import of a renamed lemma working.
- `vendor.mts` copies Rattle's core definitions to `src/Vendor`, after a change
  of the pin.
