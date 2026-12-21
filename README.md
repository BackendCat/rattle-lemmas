# rattle-lemmas

Search the pinned Rattle checkout, 70 checked AnTT lemmas and 200 checked
proof lines (including 99 default tactic answers) with
`npx tsx tools/find.mts --names length,take` after `npm ci`.
See [the index guide](docs/INDEX.md) for imports, project setup and checks.

## Provenance

This product includes software developed at Anthropic PBC.
The following modules adapt proofs from [Rattle](https://github.com/anthropics/rattle)
at the revision in [UPSTREAM](UPSTREAM) under [Apache-2.0](docs/Apache-2.0.txt).
Their headers list the source files.

- `src/Bits.antt`, `src/Bool.antt`, `src/Bytes.antt`, `src/Compare.antt`
- `src/Elem.antt`, `src/Endian.antt`, `src/List.antt`, `src/Nat.antt`

Setup extracts Apache-2.0 definitions and re-exports from the pinned core
specs and generated Prelude for standalone use. `src/List.antt`, `src/Nat.antt`,
`src/Prelude.antt` and `src/Slice.antt` include Apache-2.0 community proofs.
`src/Bits.antt`, `src/Lookup.antt`, `src/Nat.antt`, `src/Powers.antt` and
`src/Prelude.antt` include [MIT proofs](docs/MIT-notices.txt).
Author lines identify the repositories, revisions and paths. The source links
on a card include other independent witnesses, including link-only sources.
