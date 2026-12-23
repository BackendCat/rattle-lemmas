# cli/catalog

What a lemma looks like in the index, and how the index is read.

- `card.mts` -- the types. A **card** is one record of the search index: a
  Rattle lemma, a lemma of this library, a checked example or a link to
  somebody's proof. The files in `data/cards/` are only the cards of this
  library.
- `read-index.mts` -- `readIndex` is what search uses. `readAllCards` also
  returns the proofs hidden by `data/review-retirements.json`.

Nothing here writes the index. `scripts/index/build-index.mts` does.
