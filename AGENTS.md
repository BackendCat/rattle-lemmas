# Working on rattle-lemmas

Follow the [search skill](skill/SKILL.md) before proving a helper.

Run `npm ci` once. Use the Rattle revision in `UPSTREAM` under `.cache/rattle`
or set `RATTLE_UPSTREAM`. Edit sources and reviewed data. Keep committed queue
rows, proof digests and extra witnesses intact.

Run `npm run regenerate` after an edit. Review the public changes. Commit
generated files before running `npm run ci` to check proofs, imports, tests and
drift against HEAD. See the
[maintenance and release guide](docs/MAINTAINING.md).
