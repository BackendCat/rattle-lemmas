# Working on rattle-lemmas

Follow the [search skill](skill/SKILL.md) before proving a helper.

Run `npm ci` once. Use the Rattle revision in `UPSTREAM` under
`.cache/rattle` or set `RATTLE_UPSTREAM`. Edit sources and reviewed data.
Keep committed queue rows and proof digests byte-for-byte intact.

Regenerate with `npx tsx scripts/library/write-cards.mts`, then
`npx tsx scripts/index/build-index.mts` and `npx tsx scripts/release/public.mts`.
Review the public changes. Commit generated files before running
`npm run ci` to check proofs, imports, tests and drift against HEAD.
See the [maintenance and release guide](docs/MAINTAINING.md).
