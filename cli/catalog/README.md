# cli/catalog

What a lemma looks like in the index, and how the index is read.

- `card.mts` -- the types. A **card** is one record of the search index: a
  Rattle lemma, a lemma of this library, a checked example or a link to
  somebody's proof. The files in `data/cards/` are only the cards of this
  library.
- `syntax.mts` -- the words of an AnTT statement and their normal form, from
  which a card gets its fingerprint.
- `fingerprint.mts` -- the hash of that normal form. It needs `node:crypto`, so
  the search takes the hash as an argument and can run in a browser.
- `read-index.mts` -- `readIndex` is what search uses. `readAllCards` also
  returns the proofs hidden by `data/harvest/retirements.json`.
- `retirements.mts` -- the format of that file.
- `renames.mts` -- the lemmas of this library that have a new name.
- `jsonl.mts` -- reads and writes files with one JSON object per line.

Nothing here writes the index. `scripts/index/build-index.mts` does.
