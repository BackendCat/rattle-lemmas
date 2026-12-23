# data

`data/` holds the records behind the search: proofs found in other repositories
and what a reviewer decided about them. `data/cards/` holds one generated file
for each lemma of this library, the one in `src/`. `data/index/` is the
generated search index, built from Rattle, the library and these records.

Search reads `data/index/` and one more file, `review-retirements.json`, which
hides proofs. Everything else is input for the scripts.

Four words that the files use:

- **family** -- one statement with the proofs of it found in repositories.
- **witness** -- one of those proofs: repository, commit, path and line.
- **fingerprint** -- the hash of a statement and the definitions it names. It
  identifies a family across files.
- **card** -- the record of one lemma, as search uses it.

## Files

Script names are below `scripts/`. "Pin" is the Rattle revision in `UPSTREAM`.

| Path | What it is | Written by | Edit by hand | Append-only | In the npm package |
| --- | --- | --- | --- | --- | --- |
| `index/` | The search index: one `.jsonl` file per area, plus `areas.json`, `counts.json`, `names.json`, `projects.json`, `reexports.json` and `LEMMAS.md` for reading | `index/build-index.mts` | No | No | Yes, without `LEMMAS.md` |
| `cards/` | One file per library lemma: statement, module, import, sources | `library/write-cards.mts`, `library/promote.mts` | No, except to move or delete the card of a renamed or removed lemma | No | No |
| `queue.jsonl` | Families found by the harvest, in order of discovery. A row stays after it is answered | `harvest/collect.mts` | No | Yes, checked by `harvest/check-queue.mts` | No |
| `queue-proofs.jsonl` | Proof hashes for the oldest queue rows. Newer rows carry their own | Nothing any more | No | Yes, checked by `harvest/check-queue.mts` | No |
| `harvest-witnesses.json` | Proofs found later for families already in the queue | `harvest/collect.mts` | No | Yes, checked by `harvest/harvest-pr.mts` for weekly proposals only | No |
| `harvest-baseline.json` | Fingerprints reviewed before the queue existed | A person | No reason to | No | No |
| `harvest-summary.json` | Counts of the last scan and of what became of each family | `harvest/numbers.mts --refresh` | No | No | No |
| `review-retirements.json` | Families hidden from search because a complete scan found no proof of them any more | `harvest/collect.mts` | No | No, a family that returns is removed | Yes |
| `answers.jsonl` | Reviewed families with the short proof that settles each | A person | Yes | No | No |
| `promoted.json` | Families whose proof was copied into `src/` | `library/promote.mts` | Only after a change of the pin | No | No |
| `families.jsonl` | The first reviewed families, from before the queue, with the matching Rattle lemma | A person | Only after a change of the pin | No | No |
| `family-applications.json` | For a family, how to prove its exact statement with the lemma that search offers | A person | Yes | No | No |
| `replacements.json` | For a private Rattle lemma, a short proof to use instead | A person | Yes | No | No |
| `holdout.json` | Goals as a second repository states them, to measure the search | A person | Only together with the count in `checks/eval.mts` | No | No |
| `unprintable.json` | Public Rattle lemmas whose statement AnTT accepts only inside their section, and those that a standalone project cannot import, with the missing modules. Search prints a notice with both | `checks/audit-sections.mts` | No | No | No |
| `upstream-licences.json` | Reviewed licences of third-party files in Rattle | A person | Yes, after a change of the pin | No | No |
| `apache-notices.json` | NOTICE texts of the repositories that proofs were copied from | `library/promote.mts` | Only to add `null` for a revision without a NOTICE | No | No |

After an edit by hand, run `npm run regenerate`, review the diff and commit the
edit with the generated files. `npm run ci` compares the generated files with a
fresh build. What to check in each edit is in
[docs/MAINTAINING.md](../docs/MAINTAINING.md).

## public.json

[public.json](../public.json) is in the root because it describes the whole
package: every library id and import, tactic id, command, flag, exit code, MCP
argument and JSON field that users can rely on. `scripts/release/public.mts`
writes it as part of `npm run regenerate`. `scripts/release/ci.mts` checks it, by
calling `checkPublic` from the same file, against the code and against the last
release. If a line disappears from it, somebody's import or script can break.

Do not edit or delete it. The index build reads it to keep the tactic ids
that were already given out. It is not in the npm package.
