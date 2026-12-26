# Maintaining rattle-lemmas

| Task | Section |
| --- | --- |
| Get Rattle and build its checker | [Pinned checkout](#pinned-checkout) |
| Rebuild the generated files after an edit | [Keeping the library current](#keeping-the-library-current) |
| Move to another Rattle revision | [Changing the Rattle revision](#changing-the-rattle-revision) |
| Scan public projects for new proofs | [Local harvest and review](#local-harvest-and-review) |
| Check what the scheduled harvest committed | [Scheduled harvest](#scheduled-harvest) |
| Hide a family that nobody has any more | [Retirement and revival](#retirement-and-revival) |
| Copy a proof into the library | [Promotion](#promotion) |
| Understand a failed queue check | [Queue checks](#queue-checks) |
| Understand or refresh the counts | [Harvest counts](#harvest-counts) |
| Find out what a row of the acceptance table checks | [Release criteria](#release-criteria) |
| Judge a change in ranking | [Evaluation](#evaluation) |
| Rename a lemma | [Rename a lemma](#rename-a-lemma) |
| Publish to npm | [Releasing rattle-lemmas](#releasing-rattle-lemmas) |

[data/README.md](../data/README.md) says which file is written by whom.
[DESIGN.md](DESIGN.md) explains how the index resolves names and ranks results,
and defines the words used here.

## Pinned checkout

[UPSTREAM](../UPSTREAM) pins the Git revision of Rattle used for the index and
proof checks. Use a clean checkout with symlinks intact.

If you have one already, set `RATTLE_UPSTREAM` to its absolute path in your
shell. Otherwise run

```sh
git init -q .cache/rattle && git -C .cache/rattle fetch --depth 1 --no-tags https://github.com/anthropics/rattle.git "$(cat UPSTREAM)" && git -C .cache/rattle checkout -q FETCH_HEAD
```

To build the checker on x86-64 Linux, install rustup and a C toolchain. Run
Cargo from the `antt` directory so rustup picks up its toolchain file.

```sh
export RATTLE_UPSTREAM="${RATTLE_UPSTREAM:-$PWD/.cache/rattle}"
(cd "$RATTLE_UPSTREAM/antt" && cargo build --locked --release -p antt -p antt-core)
export PATH="$RATTLE_UPSTREAM/antt/target/release:$PATH"
```

Keep these binaries with the checkout that built them. For the Bazel example you
also need the [Rattle compiler](USING.md#setup).

## Keeping the library current

Use a full clone of rattle-lemmas. Run `npm ci` once, then `npm run ci` to check
the starting state. It can clone the [pinned Rattle checkout](#pinned-checkout)
and build missing checkers with the tools listed there. If you set
`RATTLE_UPSTREAM`, that checkout must already exist.

After every edit of the sources or the reviewed data:

1. Regenerate the cards, the index, the README counts, the public surface and
   the harvest summary together.

   ```sh
   npm run regenerate
   git diff --stat
   ```

2. Review the diff and any new files.
3. Commit the sources and regenerated files together.
4. Run `npm run ci`. It checks the queue, lint, TypeScript, tests, proofs,
   imports, counts and installed package. It compares the rebuilt index to HEAD
   and rejects stale or untracked index files.

### Reading the index

- The [area manifest](../data/index/areas.json) maps each area to the number of
  records in its file, including linked evidence. For example, `List` gives the
  count for [data/index/List.jsonl](../data/index/List.jsonl).
- [data/index/LEMMAS.md](../data/index/LEMMAS.md) shows all areas together.
- In TypeScript, import `readIndex` from
  [cli/catalog/read-index.mts](../cli/catalog/read-index.mts) and `createQuery`
  from [cli/search/search.mts](../cli/search/search.mts). Use
  `readIndex("List")` for one area or `createQuery(readIndex())` for repeated
  searches across the index.

### Record files

A `.jsonl` file has one compact JSON object per line, in UTF-8. Every line ends
with LF, including the last. Preserve field and record order.

[cli/catalog/jsonl.mts](../cli/catalog/jsonl.mts) reads and writes the area
files, queue, proof digests, family snapshot, reviewed answers, search misses
and site listings. Cards, configuration, summaries, `public.json` and CLI and
MCP responses are plain JSON.

| Call | What it does |
| --- | --- |
| `readRecords(path, { count })` | Yields each parsed value and its original line text. Read to the end to verify the count. |
| `records(path)` | Returns an array. |
| `writeRecords(path, rows)` | Takes an iterable and renames a temporary file into place after the last write. |
| `writeRecords(path, suffix, { keep: n })` | Preserves the first n lines byte for byte. Pass only the rows that follow them. |

The reader reports the file and line for malformed data or a missing final LF. A
cut exactly between records can leave valid JSONL, so other checks cover it:

- Search checks each area's count before filtering retirements.
- CI compares the queue, digests and extra witnesses with Git.
- CI rebuilds the index from families and answers and checks the harvest summary
  against the reviewed counts.

### Library checks

The builder runs `antt check --no-cache src` and
`antt report --declared --no-cache src`. It

- checks the verdict, kernel checks, declaration names and absence of holes and
  axioms;
- tests each library import from another project;
- compares the generated cards against `data/cards/*.json`.

The native `nat` extension is trusted.

Each reviewed proof line in
[data/review/answers.jsonl](../data/review/answers.jsonl) gets its own module
with the recorded imports and parameters. The builder checks the statement and
resolved definitions before running AnTT. These projects use the pinned specs
and generated logic with `nat`, `char` and `string` enabled. Only proofs that
apply library lemmas can import this library.

### Changing the Rattle revision

1. Update `UPSTREAM` and the checkout together. Build both checkers from the new
   revision.
2. Extract the core and Prelude files with `npx tsx scripts/library/vendor.mts`.
   Review headers, paths, equations and NOTICE. Setup and CI compare the whole
   extracted tree with the pin.
3. Review the SeekFrom extraction of the std crate in
   [setup](../cli/setup/specs.mts) against
   `rattle/reference/mounts/generate.sh`.
4. Run `npx tsx scripts/checks/audit-sections.mts` and review
   [data/rattle/unprintable.json](../data/rattle/unprintable.json). See
   [below](#the-section-audit).
5. Review [data/review/families.jsonl](../data/review/families.jsonl) and
   [data/review/promoted.json](../data/review/promoted.json). Verify each
   non-null `expected` target by path, line and name. Update each snapshot's
   `upstream` field after verifying the evidence.
6. Check private helpers' upstream citations and signatures in `src/`.
7. Check real symlink targets and [licences](../data/rattle/licences.json)
   against headers and notices.
8. Review [family applications](../data/review/family-applications.json). The
   index substitutes the public name for `@`. The installed test checks these
   proofs against the witnessed statements.
9. Regenerate and check as [above](#keeping-the-library-current).

#### The section audit

The audit tries aliases outside anonymous sections and imports named
parameterized modules from separate consumers. A failure in a dependency also
fails the alias. Then it tries the import alone.

| Key of `unprintable.json` | Lemmas |
| --- | --- |
| `asWritten` | Those that can be imported |
| `refused` | The others, with the modules they miss |

The index prints a notice on both. CI runs the same audit and fails when the
committed file differs from its result.

#### Axioms

CI checks the retained aliases together without a cache. This separate audit
permits `Prim.Axiom.lem` and `Prim.Axiom.ac` for the classical reals. Each probe
must stay within its own project's axioms. The proof-line status stays
unchanged. The installed test checks every printed import and example in its own
module with the project from `show`.

### Family data

- A **fingerprint** combines a normalized statement with the names of its
  definitions.
- A **family** groups occurrences with the same fingerprint.
- A **witness** identifies a proof within a family by repository (case
  insensitive), file path and proof digest.

Aliases and re-exports can give the same definition different names. Compare the
actual premises, conclusion and imports before deciding a proof is new.

#### What makes a witness

A later commit or line shift alone adds nothing. A different proof, file or fork
counts separately. The source retains the revision and line for review.
Observations at the same commit, path and line must agree on family, digest and
normalized length.

#### The family snapshot

The original [family snapshot](../data/review/families.jsonl) and the subsequent
[harvest queue](../data/harvest/queue.jsonl) cover different samples. In the
snapshot, `witness` is a zero-based index into `sources`. A null value means
only a link is available. The snapshot stores no proof bodies.

A `library` link points to a separate checked declaration. On a library card
with `copiedFrom`, the first source identifies the upstream declaration by
revision, path and line.

#### The queue

A harvest scans public repositories for repeated proofs. Admission to the queue
requires at least two owner handles and two distinct hashes of normalized
proofs. These checks don't establish independent authorship.

The scanner selects the shortest permitted copy, breaking ties by repository,
path and line. If no copy qualifies, the statement stays null. Check the licence
and source before copying any text.

A row lists SHA-256 digests in `proofs`, selected source first, then the other
witnesses in order. The oldest rows have no `proofs`:
[data/harvest/queue-proofs.jsonl](../data/harvest/queue-proofs.jsonl) supplies
the list, with the `fingerprint` of the row and its `proofs` on each line.

A new witness for an existing family goes to
[data/harvest/witnesses.json](../data/harvest/witnesses.json). The queue's text,
licence, owner count and sources stay unchanged.

### Local harvest and review

With the pinned checkout and an authenticated GitHub CLI, run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest
```

The command ends with `Harvest partial` or `Harvest complete`. It appends new
families and witnesses and can restore retired families. Review the diff and
`.cache/harvest-review.json` after each batch. For an update or retirement,
finish the scan first.

#### What a run reads

- Local and scheduled scans validate
  [data/harvest/baseline.json](../data/harvest/baseline.json) before discovery.
  It lists previously reviewed fingerprints, each with 64 lowercase hexadecimal
  characters.
- The first search starts on 2026-12-17. Later searches include the last second
  of the previous window and keep the newest push per repository.
- The scanner reads temporary shallow clones without running repository scripts
  or hooks. Git inherits proxy variables but no GitHub token or global Git
  configuration.
- The ignored `.cache/harvest.json` stores push times, skipped paths and
  reasons, proof hashes, lengths and eligible statements. Losing it restarts
  discovery.

#### If the scan is partial

**Pending reads.** Each batch reads up to 300 repositories, reserving up to 30
places for older requests. The least recently attempted eligible retry gets one
place. Untried requests take priority for the rest. After three failures
automatic retries wait four weeks from the last attempt.

To retry one pending read immediately, run the command below. It leaves the
discovery time unchanged.

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest -- --retry owner/repo
```

**Missed lookups.** Rerun normal discovery. A manual retry cannot clear a missed
repository lookup. Direct lookups use the original start date and must succeed,
including after a 404 for a known witness.

#### After a complete scan

1. Check that no witness path was skipped.
2. Inspect `.cache/missing-answers.json` and compare the recorded source
   revisions.
3. Set `fingerprint` to the full value from the queue for the family you want to
   review, and update or retire it.
4. [Refresh the counts](#harvest-counts) before committing.

To refresh a newly appended row before its first commit:

```sh
npm run harvest -- --review-update "$fingerprint"
```

This moves newly selected witnesses into the row and saves displaced proofs as
extra witnesses. Committed rows and witnesses, reviewed answers and promotions
stay fixed. If the queue write fails, fix the write error and rerun the same
command before another harvest or count refresh. It recognizes the exact
uncommitted copies left by the failed update.

To retire a family:

```sh
npm run harvest -- --review-retire "$fingerprint"
```

This works only after complete discovery with no surviving witness. Even a
single occurrence prevents retirement. Promoted declarations need a separate
review.

### Retirement and revival

Retirement keeps the evidence and hides the proof lines and unresolved family
cards from search. Independent declarations stay available.

#### Review a retirement

Review [data/harvest/retirements.json](../data/harvest/retirements.json) before
committing. Each record needs

- the date and the reason;
- the scan time, which must precede or coincide with the retirement;
- the repository count;
- a head for each witness repository, null for an empty repository.

Maintainer checks reject future dates. Search reads the reviewed snapshot
without relying on the user's clock.

#### If a head matches a recorded witness

Retirement and count checks reject a head matching a recorded witness commit,
even in a fork. Inspect the source, move `.cache/harvest.json` aside and repeat
the complete scan.

If an intentional change to the extraction rules excluded the proof, set
`explanation` to the reason that revision no longer qualifies. This exception
still requires a complete scan with no witnesses.

```sh
npm run harvest -- --review-retire "$fingerprint" --extraction-change "$explanation"
```

Check the resulting `extractionChange` field before committing.

#### How a family returns

One confirmed returning witness restores a family. The collector rechecks cached
matches even without a push. A matching current HEAD suffices. An offline seed,
failed read or skipped retry cannot restore a family. Restart running MCP
servers after the change.

### Scheduled harvest

The [harvest workflow](../.github/workflows/harvest.yml) runs
`npm run harvest` on main every four hours, at 23 minutes past, and on request.
It scans like a local run and keeps the checkpoint `.cache/harvest.json` in the
Actions cache. Each run reads the repositories pushed to since the previous one,
up to 300, and leaves the rest pending for the next.

- The restored cache is the newest one whose key starts with the hash of the
  scanner code (`scripts/harvest/` and `cli/catalog/`). A change to that code
  starts afresh, so no scan made under old rules is reused.
- A lost, expired or unreadable checkpoint also starts afresh, from 2026-12-17,
  and the run says so. It never stops the harvest.
- Search failure stops the job. Individual failed lookups and reads are skipped
  and stay pending.

Additions or revivals trigger a count refresh and `npm run ci`. The read-only
job then checks that nothing but the queue, extra witnesses, retirements and
summary changed, and that the queue and extra witnesses only grew. It uploads
the evidence, writes the counts to the job summary, and passes the four files to
a separate job. That job commits them to main as `github-actions[bot]` with the
message "Update the harvest queue". It never forces a push.

If main moved during the scan, the job ends and the next run proposes the same
changes again. The checkpoint already counts those repositories as read, but
main does not have their families, and a proposal comes from the checkpoint. A
run without additions commits nothing.

The site shows the number of repositories seen and the date of the last scan,
which come from the summary. A push made with the workflow token starts no
workflow, so after a commit the writer asks the
[Pages workflow](../.github/workflows/pages.yml) to run.

#### Check a harvest commit

Queue rows are append-only, and a new row has status `new`. It stays out of
search until a person answers or promotes it, so the commit needs no merge. Look
at it afterwards.

1. Open the commit's run and read the job summary. Check the source locations,
   proof hashes and normalized lengths in the linked artifact, retained for 90
   days. CI checks format and consistency without downloading those sources.
2. Check each new family's owners, distinct proofs and shortest permitted copy.
   Review additional witnesses separately.
3. Inspect every revival. A retirement can disappear only with a confirmed
   returning witness. Its digest and source must match the evidence, including
   the line number at the same revision.

A row cannot be changed once committed. Answer a wrong family like any other,
or retire it when no witness is left.

#### If the harvest does not run or does not commit

- If the [schedule is disabled after
  inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule),
  open Harvest in Actions, enable it and run it on main to catch up.
  Check Pages too. After 60 days without repository activity both schedules
  can stop. The published npm index stays at the version you installed.
- If main refuses the push of the bot, the writer fails and the next run tries
  again from the same checkpoint. Allow the push or commit the files by hand
  from the artifact `proposal-<attempt>`.
- The bot's commit starts no push CI. The scan job ran `npm run ci` on the same
  files.

### Promotion

Promotion copies a licensed proof into the library.

#### Choose a family

Take an active `new` or `known` row with a permissively licensed selected
source, no target and no indexed answer.

- A `known` row matches the reviewed baseline or an indexed family. Check its
  `family` and `target` if present.
- A `new` row might still specialize an existing declaration. Check for
  equivalent definitions and hidden upstream matches.
- Review new evidence for a link-only family separately.

#### Run the command

Set `fingerprint` to the full fingerprint of the row or a unique prefix. For
example, for a proof about offsets, run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run promote -- "$fingerprint" --module Offsets
npm run regenerate
```

- Append any helper names after the fingerprint to include earlier proofs from
  the same file as private declarations.
- `--module` names the file in `src/`. It is required for a source importing
  RattleGenerated.Prelude. Prelude, Vendor and Lib are reserved.
- Review the subject and choose a module that preserves the resolved
  definitions. Use a new module if an existing import would change them.

The command verifies the source and licence at the recorded revision, then
stages and checks the project. If AnTT refuses the proof, the original project
stays intact.

#### Review the result

Before committing, review the source, cards,
[data/review/promoted.json](../data/review/promoted.json), index, notices,
README, public surface and [counts](#harvest-counts).

- Keep the source MIT licence text and applicable Apache notices.
- For Apache sources review
  [data/review/apache-notices.json](../data/review/apache-notices.json) and
  [NOTICE](../NOTICE). A null entry records a reviewed revision with no root
  notice.
- Inspect each repository's own tree for fork-specific additions and files with
  multiple licences.

Tests check author lines and the primary source on each library card offline.

### Queue checks

Committed discoveries and proof digests are append-only.

| File | What CI requires |
| --- | --- |
| `data/harvest/queue.jsonl` | Each committed line stays in place byte for byte. No duplicate fingerprints, also in the appended lines. One lowercase SHA-256 digest per source, in order. |
| `data/harvest/queue-proofs.jsonl` | Each committed line stays in place byte for byte. Exactly one record for each queue row without inline `proofs`, and none for the others. |
| `data/harvest/witnesses.json` | Each committed entry stays in place byte for byte. |

CI checks HEAD and, when available, an earlier revision:

- Locally the earlier revision is the merge base with `origin/main` (or local
  `main`). If the merge base is HEAD, CI uses its first parent.
- Actions supplies the PR base or the previous tip for a push to main. A root
  commit or an all-zero previous tip has only the HEAD check.
- A file absent at the baseline has no prefix to protect. A missing nonzero
  commit fails the check.
- A baseline that has the queue as a JSON array and the digests as a map is
  converted to temporary JSONL and checked for the same prefix.

CI also names any obsolete JSON copy of these records that has to be removed.

In a shallow clone the check fails. Use `git fetch --unshallow`, or
`fetch-depth: 0` in Actions.

## Harvest counts

`npx tsx scripts/harvest/numbers.mts` recomputes and prints the counts. After a
harvest or review, run `npm run regenerate` to update
[data/harvest/summary.json](../data/harvest/summary.json). It takes the scan
details from `.cache/harvest-result.json` when present and otherwise keeps the
recorded scan.

### How a family is counted

- A committed queue row describes discovery. To answer a `new` family, add a
  checked proof line with its fingerprint to
  [data/review/answers.jsonl](../data/review/answers.jsonl) or promote the
  proof. Leave the queue unchanged.
- The log and summary count the reviewed outcome in place of the original
  status. A promotion counts as `registry`. Each family can have only one
  review.
- Retired fingerprints appear separately and remain in the totals.
- Search uses the rebuilt index, so a queue addition alone doesn't create a
  result.

### Counts for the user docs

Use [the generated counts](../data/index/counts.json) for the user docs. The
build updates the README from the same numbers.

- Counts distinguish public Rattle imports, private declarations, library lemmas
  and link-only lemmas eligible for goal search.
- The checked example count adds tactics to examples using imports.
- These totals describe the checked inventory, including examples temporarily
  hidden from search during review.

The harvest summary counts historical review outcomes separately.

### Replacements for private declarations

Use [data/review/replacements.json](../data/review/replacements.json) for the
checked alternatives to private declarations. Preserve historical targets in the
ledger and translate them when building the examples.

### Data for the site

Generate the site data in an empty staging directory:

```sh
npx tsx scripts/release/site.mts .cache/site
```

| File | Content |
| --- | --- |
| `api/v1/lemma/{slug}.json` | The output of `show --json` |
| `api/v1/kind/{kind}.jsonl` | One listing per line |
| `api/v1/kinds.json` | `version`, `rattleCommit` and a `counts` map. Pass `{ count: counts[kind] }` to the reader for each listing file |
| `redirects.json` | Old and new slugs of renamed lemmas, for the site builder |

Keep search and browse assets outside `api/`.

## Release criteria

`npm run ci` prints these results from a fresh run. Each check must report a
positive total and pass every item. CI fails if a result is missing, reported
twice or different from this table.

After an intentional change, run the command below. It runs the checks,
refreshes this table and the one in [Evaluation](#evaluation), and records what
search misses in `data/search/misses.jsonl`. Review and commit the changes
before running CI again.

```sh
npx tsx scripts/release/acceptance.mts --write
```

| Promise | Total | Passed | Command |
| --- | ---: | ---: | --- |
| Named imports present and accepted by AnTT | 4705 | 4705 | `npm run pack-test` |
| Named examples declared and accepted by AnTT | 216 | 216 | `npm run pack-test` |
| Named family applications declared and accepted by AnTT | 99 | 99 | `npm run pack-test` |
| Public and private declarations agree with AnTT exports | 11222 | 11222 | `npx tsx scripts/release/ci.mts` |
| Installed show statements and imports match public declarations (33 checked in defining scope) | 4149 | 4149 | `npm run pack-test` |
| Statements that only their section can state are shown as written, with a notice | 13 | 13 | `npx tsx scripts/release/ci.mts` |
| Library statements match checked declarations | 152 | 152 | `npx tsx scripts/release/ci.mts` |
| Public statements list exactly the definitions resolved by AnTT | 4314 | 4314 | `npx tsx scripts/release/ci.mts` |
| Indexed public aliases agree with AnTT exports, including the generated Prelude | 3095 | 3095 | `npx tsx scripts/release/ci.mts` |
| Every public declaration of the pinned Rattle is answered by name | 19914 | 19914 | `npx tsx scripts/release/ci.mts` |
| Qualified and short definition queries return genuine matches (344 non-words listed separately) | 11941 | 11941 | `npm test` |
| Complete definition matches rank before partial matches (distinct pairs and triples from show) | 5788 | 5788 | `npm test` |
| Absence advice agrees with definitions and visible statements and examples (sample of pairs covering every searchable term) | 83590 | 83590 | `npm test` |
| Visible ids and names rank first | 11675 | 11675 | `npm test` |
| Checker excerpts and holes return the intended id in five (sample) | 7 | 7 | `npm test` |
| Pinned source lines declare the name with a reviewed licence | 11070 | 11070 | `npx tsx scripts/release/ci.mts` |
| Private statements match the types extracted from pinned sources | 6908 | 6908 | `npx tsx scripts/release/ci.mts` |
| Vendored files and SeekFrom constructors match pinned extractions | 16 | 16 | `npx tsx scripts/release/ci.mts` |
| CLI text, JSON and MCP agree for find and show by id | 11675 | 11675 | `npm run pack-test` |
| Printed directions work for every answer kind | 38 | 38 | `npm run pack-test` |
| Commands from README, USING and the skill (sample of 26) | 26 | 26 | `npm run pack-test` |
| Ids, names, commands, flags, exits and fields are compatible (public.json and the last release) | 941 | 941 | `npx tsx scripts/release/ci.mts` |
| Installed archive matches the release candidate | 1 | 1 | `npm run pack-test` |
| Release commands pass only the tested archive to npm | 2 | 2 | `npm test` |

The sections below say what stands behind the rows.
[scripts/release/README.md](../scripts/release/README.md) says how to find the
code of a row.

### Imports, examples and applications

Each printed import, example and application gets its own consumer. The
installed CLI supplies the statements and imports through `show`. Import lines
must be present outside comments. The AnTT declaration report must include the
expected name for every example and application.

### Statements

For upstream types, the printed signature and imports must match the pinned
declaration and route exactly, including universe parameters. AnTT then checks a
definition with that displayed type and the public name as its body.

Some types mention private abbreviations that AnTT reports as out of scope. [The
audit](../scripts/checks/audit-consumers.mts) lists each id and missing name in
`PRIVATE_SUPPORT`. It checks those aliases in copies of the defining modules and
tests their public imports separately. A new failure blocks CI.

- Library cards must match the declarations in the checked library.
- Private types are compared with the extraction from pinned blobs. They have no
  public import for an alias check.
- A statement shown as written is compared with its pinned blob in the same way.
- Pinned links use the resolved Git blob and declaration line, with an Apache
  header or a reviewed third-party licence.

### Public and private declarations

The visibility check starts at the mounted project roots. It walks AnTT's
exported bindings and public child modules, including relative, renamed and
wildcard exports.

- Every printed route must lead to the original declaration.
- For a private helper there must be no public path to that declaration, except
  when its notice says that Rattle exports it and AnTT refuses the import.
- A local helper with a public namesake must have a distinct definition site.

### Names that Rattle exports

The name check searches the committed index for every public name that AnTT
exports from the pinned Rattle, re-exports included, before the index is
rebuilt. An indexed declaration must come first. For any other name the answer
has to be statements that use it, or a message with its module.

### Definitions and aliases

- For public declarations the reference check compares `show` with AnTT's
  resolved tokens and definition sites in the type and its enclosing anonymous
  parameters. It excludes proof bodies, locals and implicit elaborator choices.
- CI reads the saved alias file before rebuilding the index. For each public
  re-export of a used definition, it checks the saved target against AnTT's
  export table, including the real RattleGenerated project. It checks all
  aliases from RattleGenerated.Prelude even when no card uses them.
- Setup checks the vendored tree against a fresh extraction and compares each
  generated SeekFrom constructor with the pinned enum, following the source
  symlink.

### Search by definitions

The test inverts all visible `uses` lists, including re-export spellings.

- **Matches.** It checks each distinct short and qualified query for a nonempty
  answer and validates every hit. Spellings with no letter in the final
  component are listed in the test log and checked for operator guidance.
- **Order.** Distinct pairs and triples from the start of each list test that
  matches using every requested definition precede partial matches.
- **Absence advice.** The sample pairs each searchable term with an unknown, a
  neighbour, zero, one, empty brackets, plus and equality. It checks the
  resolved definitions, visible statements and examples for each word.

### Ids and names

- Each visible id must rank first.
- A name must return that name first, including when several modules share it.
- A resolved family keeps its id as evidence.

### Agreement of text, JSON and MCP

For every id, the installed CLI and a single MCP session must agree on both
commands. The check compares the complete JSON and the facts shown in text,
including setup, files and primary sources.

### Printed directions

The literal test runs the printed directions in fresh projects with the pinned
checker on PATH. It mirrors the unpublished tarball and the pinned Git checkout
locally. The text reader has no access to the index. It uses the printed file
and project names, settings and commands.

It groups the installed answers by kind, replacement, related proof, statement
availability, module header, prerequisites, evidence, file alternatives and
setup commands. It follows one printed answer per group plus fixed miss and
recovery cases. Two npm workspace consumers also follow the printed library and
specs mounts from a child package with a hoisted installation.

### Documented commands

The documentation sample runs standalone shell examples and inline commands in
reading order from all three installed guides. It fills `<id>` from a search,
starts the MCP server and checks AnTT consumers. A documented search must also
fit: the first result has the name asked for or matches the goal, and no message
reports an unknown word.

It excludes Claude client registration and the Bazel walkthrough including its
`npm ci` prerequisite. Those need a client configuration or a separately built
Rattle compiler.

In the guides, a block marked `sh` or an inline command that starts with `npx`,
`antt`, `npm` or `git` is run. A block marked `bash` is not.

### Compatibility, archive and release

- The surface count covers entries compared with [public.json](../public.json).
  CI also checks compatibility against the last eligible release when present.
- The archive check compares the tested bytes to the npm install lockfile.
- The release tests exercise the workflow and manual commands with a stand-in
  for npm, including tampered archives. They count every `npm publish` in both,
  so a second one fails the check until a test covers it.

## Evaluation

```sh
npx tsx scripts/checks/eval.mts
```

This measures the search on goals whose lemma is known. The rates are
information. CI rejects an index in which a lemma that search found before is no
longer found.

| Queries | First | Top five | Lemmas that share a query |
| --- | ---: | ---: | ---: |
| Original statements, separate targets | 87/122 | 117/122 |  |
| Original statements, grouped imports | 88/122 | 117/122 |  |
| Original definitions and fingerprint only | 0/1 | 0/1 |  |
| Second owner, Unicode | 68/89 | 87/89 |  |
| Second owner, ASCII | 68/89 | 87/89 |  |
| Second owner with different text | 54/71 | 71/71 |  |
| Replay of reviewed examples and promotions, supplying lemma | 219/229 | 229/229 |  |
| Replay, exact goal selected | 212/229 | 222/229 |  |
| Conclusion | 4202/4426 | 4122/4426 | 1708 |
| Fresh variables | 4244/4426 | 4143/4426 | 1708 |
| ASCII conclusion | 4178/4426 | 4106/4426 | 1708 |
| Goal display | 4003/4426 | 4423/4426 |  |
| Declaration | 4113/4426 | 4426/4426 |  |

### When CI reports a lost lemma

[data/search/misses.jsonl](../data/search/misses.jsonl) has one line for each
measured lemma or reviewed goal, with the rows in which search did not put it
first or in the top five.

- A query without a line is new and may fail.
- One that has left the index is not checked.
- When CI rejects a change, it names what was lost.

If you changed the ranking on purpose and accept the losses, run
`npx tsx scripts/release/acceptance.mts --write`, which records any result of
the search. The diff of the file shows exactly which lemmas were lost and
gained. Review it and commit it with the change.

### Rows from reviewed goals

The evaluator resolves the original targets by file, line and name. For
comparable measurements it counts the checked specializations of merged lemmas
separately, then also reports the actual ranking after grouping by import. The
[second owner queries](../data/review/holdout.json) also run in ASCII.

### Rows from every importable lemma

Acceptance also searches for each importable lemma and tactic in five forms:

| Row | What is searched |
| --- | --- |
| Conclusion | The conclusion, without the premises |
| Fresh variables | The conclusion with fresh parameter names |
| ASCII conclusion | The conclusion in the supported ASCII spellings |
| Goal display | A context and goal |
| Declaration | A declaration with a hole |

In the last two forms a hit must return the target id.

The first three leave out the premises, so several lemmas can ask the same
query: `neg (neg a) ≡ a` holds for integers, reals and any ring. Conclusions
that differ only in parameter names count as one query.

- The first result is right if it is any lemma with that query.
- The top five must contain the lemma itself or consist only of lemmas with its
  query, so this count can be lower than the first.
- The last column says how many lemmas share their query with another one.

The run groups misses by input handling, lack of a match, variable goals and
equalities between variables, other conclusions shared by more than five
importable ids, and other ranking losses.

### Checker excerpts

The sample in [cli/query/plan.test.mts](../cli/query/plan.test.mts) uses four
excerpts from the pinned checker (type mismatch, two unsolved terms and a
displayed meta) and three arithmetic goals with `_`, `?` and `?0`.

## Releasing rattle-lemmas

Before releasing, protect `v*` tags and require BackendCat approval on the
`npm-release` environment. Use a stable package version and the matching
`v<version>` tag on reviewed main history. Verify the commit, workflow and
successful Release check before approving any deployment.

### Public surface

[public.json](../public.json) records

- library and tactic statements with resolved names;
- alias versions, public modules and exported names, including bundled
  dependencies;
- CLI commands, flag contexts, exits and input limits;
- MCP arguments and choices;
- the JSON fields of find, show and the site manifest and listings, taken from
  fixed serialization fixtures. Quoted values list closed alternatives. A final
  `?` marks an optional field.

Add a fixture for each new output variant. The comparison rejects tighter inputs
and allows relaxed limits, extra input choices and optional arguments. CI also
exercises the installed CLI and checks old imports in a separate AnTT project.

Keep `public.json` in place during regeneration. It reserves issued tactic ids
by name and goal. Another tactic with the same name gets a suffix. Retirement
hides a proof in search but keeps its checked card, statement and id for
revival.

The `unversioned` section lists the exceptions for upstream declarations and
snapshot or harvest evidence.

The file does not capture prose, ranking, result counts, individual upstream
ids, mount keys, proof bodies or types of vendored exports. Review those
separately when changing the pin or serializer.

### Rename a lemma

1. Choose a new qualified name in a different module. Check for collisions in
   Rattle, std, native and the library.
2. Move the proof with its credits and keep the exact statement. Keep the old
   module exported in `src/Lib.antt`. Check that the new module does not import
   the old one: a self-import creates a cycle.
3. In [cli/catalog/renames.mts](../cli/catalog/renames.mts), add an entry such
   as
   `{ old: "rattle_lemmas.Old.first", new: "rattle_lemmas.New.second", since: "0.2.0" }`.
   Point any earlier aliases directly at the new definition.
4. Update the proof's reviewed mapping if it uses a name in
   `scripts/index/registry.mts`.
5. Move `data/cards/<old>.json` to `data/cards/<new>.json`. Update any earlier
   re-export lines to use the final destination.
6. Run the [regeneration command](#keeping-the-library-current). The card writer
   adds `pub from rattle_lemmas.New use second as first` to the old module. This
   re-export preserves implicit arguments, grind hints and rulesets.
7. Check the old import and the old short name and id with `find` and `show`.
   Review [public.json](../public.json), the source diff and the site redirects.
8. Commit the changes and run `npm run ci` with full tags. CI compares with the
   last release. The first baseline is 0.1.1.

To retire the name after a full minor release as an alias, remove both the entry
and re-export in a minor release and repeat the checks. Keep historical review
targets resolvable in `scripts/harvest/reviewed-families.mts` without editing
the queue or its proofs. Follow the [compatibility
policy](USING.md#compatibility).

### Prepare a version

1. Update `package.json`, `package-lock.json` and the exact npm install line in
   [USING.md](USING.md). Keep npx and MCP examples unversioned.
2. Run `npm run ci` on Node 22 and 24 with a separate `PACK_TEST_OUTPUT` path
   for each and compare the tested archives.
3. Run `actionlint`.

For the first release include "0.1.0 was never published" in the GitHub release
notes. Request a fresh rattle-index check and include the setup step for source
installations.

### First version

The first version is published by hand, from the archive that the Release
workflow tested.

The check builds both AnTT binaries from the pinned checkout with a fresh Cargo
target and the npm and checker caches disabled. It installs and tests one
archive, checks its bytes against the install lockfile, then records its file
SHA-256 and uploads it as `release-<attempt>`.

1. Leave publish unapproved and cancel the pending deployment after the check.
2. Download the successful tag check's artifact for that attempt.
3. Unpack the artifact in a private, empty directory. Keep the directory
   unchanged through publication and leave `release.tgz` intact.
4. Get the 64-character `sha256` value from the same check's digest step. If the
   file or digest is unavailable, repeat the check and use the new pair
   together.
5. As the owner with 2FA, run this block in Bash in the download directory.
   Paste only the file digest at the prompt. A mismatch stops the release.

```bash
(
  set -e
  read -rp 'File SHA-256 from the tag check> ' EXPECTED
  [[ "$EXPECTED" =~ ^[0-9a-f]{64}$ ]]
  npm login --registry=https://registry.npmjs.org
  printf '%s  release.tgz\n' "$EXPECTED" | sha256sum --check
  npm publish ./release.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org
)
```

Do not rerun publish for this version.

### Version 0.2.0

The owner publishes this version by hand. First fast-forward main with the
full history. Tag the checked commit. The Release workflow tests the archive
and records its digest. It skips the deployment for this tag. Use the manual
digest check above. Stop if the local archive differs from the checked one.

### Later versions

Set up trusted publishing when the next version is ready, because the first
successful trusted publish must occur within two days of configuration. Delete
and recreate an expired configuration. See [npm trusted
publishing](https://docs.npmjs.com/trusted-publishers/).

Open the npm package's Settings, Trusted publishing, GitHub Actions:

| Field | Value |
| --- | --- |
| Organization or user | `BackendCat` |
| Repository | `rattle-lemmas` |
| Workflow filename | `release.yml` |
| Environment | `npm-release` |
| Allowed actions | Enable direct `npm publish`. Staging alone is insufficient. Leave `npm dist-tag` disabled |

No npm token is needed.

Tag the next version and approve its checked deployment. Publish downloads by
the successful check's artifact ID and verifies the file against the check's
SHA-256 before handing it directly to npm with scripts disabled.
