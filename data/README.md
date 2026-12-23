# data

The records behind the search: proofs found in other repositories, what a person
decided about them, and the index built from both. The folder says where a file
comes from:

| Folder | What it holds |
| --- | --- |
| [harvest/](#harvest) | What the scan of GitHub found, and which proofs are gone |
| [review/](#review) | What a person decided about the found proofs |
| [rattle/](#rattle) | Facts about the pinned Rattle that its sources do not state |
| [search/](#search) | What the search did not find when it was last measured |
| [cards/](#generated) | Generated: one file for each lemma of this library, the one in `src/` |
| [index/](#generated) | Generated: the search index, built from Rattle, the library and these records |

Search reads `index/` and one more file, `harvest/retirements.json`, which hides
proofs. They are the only records in the npm package. Everything else is input
for the scripts.

Four words that the files use:

- **family** -- one statement with the proofs of it found in repositories.
- **witness** -- one of those proofs: repository, commit, path and line.
- **fingerprint** -- the hash of a statement and the definitions it names. It
  identifies a family across files.
- **card** -- the record of one lemma, as search uses it.

Script names below are relative to `scripts/`. "Pin" is the Rattle revision in
`UPSTREAM`. Append-only means that a committed row never changes:
`harvest/check-queue.mts` compares the file with Git in CI.

## harvest/

| File | What it is | Written by | Append-only |
| --- | --- | --- | --- |
| `queue.jsonl` | Families found by the harvest, in order of discovery. A row stays after it is answered | `harvest/collect.mts` | Yes |
| `queue-proofs.jsonl` | Proof hashes for the oldest queue rows. Newer rows carry their own | Nothing: the file is complete | Yes |
| `witnesses.json` | Proofs found later for families already in the queue | `harvest/collect.mts` | Yes |
| `retirements.json` | Families hidden from search because a complete scan found no proof of them any more. A family that returns is removed | `harvest/collect.mts` | No |
| `summary.json` | Counts of the last scan and of what became of each family | `harvest/numbers.mts --refresh` | No |
| `baseline.json` | Fingerprints reviewed before the queue existed. The scan queues such a family as `known` instead of `new`, unless Rattle or the library already has the lemma | A person, once | No |

Do not edit these by hand.

## review/

| File | What it is | Written by | Edit by hand |
| --- | --- | --- | --- |
| `answers.jsonl` | Reviewed families with the short proof that settles each | A person | Yes |
| `families.jsonl` | The first reviewed families, from before the queue, with the matching Rattle lemma | A person | Only after a change of the pin |
| `family-applications.json` | For a family, how to prove its exact statement with the lemma that search offers | A person | Yes |
| `replacements.json` | For a private Rattle lemma, a short proof to use instead | A person | Yes |
| `holdout.json` | Goals as a second repository states them, to measure the search | A person | Only together with the count in `checks/eval.mts` |
| `promoted.json` | Families whose proof a person had copied into `src/` | `library/promote.mts` | Only after a change of the pin |
| `apache-notices.json` | NOTICE texts of the repositories that those proofs were copied from | `library/promote.mts` | Only to add `null` for a revision without a NOTICE |

## rattle/

| File | What it is | Written by | Edit by hand |
| --- | --- | --- | --- |
| `unprintable.json` | Public Rattle lemmas whose statement AnTT accepts only inside their section, and those that a standalone project cannot import, with the missing modules. Search prints a notice with both | `checks/audit-sections.mts` | No |
| `licences.json` | Reviewed licences of third-party files in Rattle | A person | Yes, after a change of the pin |

## search/

| File | What it is | Written by | Edit by hand |
| --- | --- | --- | --- |
| `misses.jsonl` | One line for each measured lemma or reviewed goal, with the rows of the search table that miss it. CI fails when a new miss appears on a line | `release/acceptance.mts --write` | No |

`npm run regenerate` does not write it, because recording a miss is a decision.

## Generated

| Folder | What it is | Written by |
| --- | --- | --- |
| `index/` | One `.jsonl` file per area, plus `areas.json`, `counts.json`, `names.json`, `projects.json`, `reexports.json` and `LEMMAS.md` for reading, which is not in the npm package | `index/build-index.mts` |
| `cards/` | One file per library lemma: statement, module, import, sources | `library/write-cards.mts`, `library/promote.mts` |

Do not edit these by hand, except to move or delete the card of a renamed or
removed lemma.

## After an edit

Run `npm run regenerate`, review the diff and commit the edit with the generated
files. `npm run ci` compares the generated files with a fresh build. What to
check in each edit is in [docs/MAINTAINING.md](../docs/MAINTAINING.md).

## public.json

[public.json](../public.json) is in the root because it describes the whole
package: every library id and import, tactic id, command, flag, exit code, MCP
argument and JSON field that users can rely on. `scripts/release/public.mts`
writes it as part of `npm run regenerate`. `scripts/release/ci.mts` checks it,
by calling `checkPublic` from the same file, against the code and against the
last release. If a line disappears from it, somebody's import or script can
break.

Do not edit or delete it. The index build reads it to keep the tactic ids that
were already given out. It is not in the npm package.
