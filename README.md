# rattle-lemmas

Search the pinned Rattle checkout and 41 checked AnTT lemmas with
`npx tsx tools/find.mts --names length,take` after `npm ci`.
See [the index guide](docs/INDEX.md) for imports, project setup and checks.

## Provenance

This product includes software developed at Anthropic PBC.
The following modules adapt proofs from [Rattle](https://github.com/anthropics/rattle)
at the revision in [UPSTREAM](UPSTREAM) under [Apache-2.0](docs/Apache-2.0.txt).
Their headers list the source files.

- `src/Bits.antt`, `src/Bool.antt`, `src/Bytes.antt`, `src/Compare.antt`
- `src/Elem.antt`, `src/Endian.antt`, `src/List.antt`, `src/Nat.antt`

Setup also extracts Apache-2.0 definitions from the pinned core specs for
standalone use. `src/Slice.antt` adapts Apache-2.0 community proofs.
`src/Lookup.antt` and `src/Powers.antt` include [MIT proofs](docs/MIT-notices.txt).
Author lines identify the repositories, revisions and paths. The source links
on a card include other independent witnesses, including link-only sources.
