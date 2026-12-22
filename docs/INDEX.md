# Lemma index

Use Node 22 or newer with npm. In a fresh clone run `npm ci`. Offline search
uses the committed index. Checking needs a clean checkout at the revision in
`UPSTREAM`. Set `RATTLE_UPSTREAM` to its absolute path or use the default
`.cache/rattle`. Keep symlinks intact. `npm run ci` can create the default
checkout and build missing binaries. To prepare it manually with Git
supporting `clone --revision` and the pinned Rust toolchain, run

```sh
mkdir -p .cache
git clone --depth 1 --revision "$(cat UPSTREAM)" --no-tags https://github.com/anthropics/rattle.git .cache/rattle
(cd .cache/rattle/antt && cargo build --locked --release -p antt -p antt-core)
```

```sh
npx tsx tools/build-index.mts
npx tsc --noEmit
npm test
```

The builder lists area names in `index/areas.json` and writes an array of
cards per area, e.g. `index/List.json`. Use `readIndex("List")` to load
one area or grep `index/LEMMAS.md` for all of them.

The builder uses declaration signatures with equations and a syntactic
test of the conclusion. This can miss unfamiliar predicates or include data definitions. The fingerprint
uses normalized binders and names from local definitions and explicit
imports. Aliases and re-exports can give a definition more than one spelling.

## Reading a result

Use the returned `id` for follow-up requests. Upstream ids use the defining
module and name, for example `native.List.drop-take`. Tactic ids use
`tactic.` and the recipe name. Collisions add a fingerprint prefix and,
for identical signatures, an occurrence number. Source lines are metadata.

| Home | Next step |
| --- | --- |
| `tactic` | Use the checked line with its imports. |
| `upstream` | Resolve mounts from the pin and import the declaration. |
| `upstream-hidden` | No public route exists in the pin. Ask `how_to_import` about a checked copy. |
| `registry` | Mount this library and copy its checked import. |
| `link-only` | Review the source evidence. A family may point to a separate registry card. |

For `upstream`, status `accepted` means a checked proof line used that exact
import on this pin. Other public routes are `inferred` from exports.
The check covers the import in that environment. Recheck your own project.
Hidden and link-only evidence is `unchecked`. Skip refused cards.

## Parameterized imports

Use the module arguments in the import and the same arguments for the
definitions in the statement. For example, in a consumer with the indexed
container parameters in scope the following alias checks. Match the
`mod Example` header to the consuming module. For this block in
`src/Lib.antt`, use a project named `Example`.

```antt
from std.Path use ◌≡◌
mod Example {ι ℓ ℓ'} {I : Type ι} (S : I → Type ℓ) (P : (i : I) → S i → Type ℓ')
    (next : (i : I) (s : S i) → P i s → I) where
from std.M.Indexed S P next use out-hold
from std.M.Indexed S P next use F, M, hold, out
probe : (i : I) (t : F M i) → out i (hold i t) ≡ t
probe = out-hold
```

For `solver_examples.Casts`, supply the level, carrier and instance as in
`from solver_examples.Casts {ℓ} {R = R} ⦃F = F⦄ use nat-sub`. The statement
uses operations opened from `F.field` as in the source module.

## Checked proof lines

For a `tactic` result, copy `imports` and use `proof` as the body of
the goal. No library lemma is needed. For example, searching for
`(p q : Bool) → p || q ≡ true → (p ≡ true) ⊎ (q ≡ true)` returns
the line `grind`. The card lists `p`, `q` and `hyp2` in `parameters`.

A declaration has one result even when several goals match. Its
`application` field gives the matched goal, checked status and proof
line for that use of the declaration. The full card and setup guide
list all checked `applications`. The declaration's own statement and
status stay separate. Copy all of the application's `imports`, including
the target import. Use the explicit `parameters` in order, or rename
them consistently in the proof. If `unfold` is present, put the directive
`unfolding <name>` immediately below the signature. For mixed mounts,
resolve `rattle_lemmas` here and upstream dependencies in the pinned checkout.

The builder regenerates a separate scratch module per answer from
`data/answers.json`, compares the signature and definition fingerprint,
and runs the pinned check and declared report without a cache. Only
registry applications can see this library. Scratch projects mount
unmodified library specs and generated logic from the pin with native
nat, char and string enabled. Acceptance applies to that goal and those
definitions. Check any edits in your project.

## Registry imports

The core definitions and Prelude exports are checked in under
[`src/Vendor`](../src/Vendor). To check a plain clone with an AnTT
toolchain, point just `std` and `native` in the root `antt-project.json`
at its `antt/lib` and `antt/lib/native`, then run `antt check src`.
No Node installation or setup is needed for this check. Both sets of
definitions belong to the root project so they use the same toolchain.

To use the default paths, run `npx tsx tools/setup.mts` here with the
pinned checkout available. Setup checks the pin and extracted files
and links `.cache/upstream`. The builder runs setup too. A registry
card's mount `.` means the root of **this repository**. A sibling
project can use `from rattle_lemmas.Elem use is_found` with just

```json
{
  "name": "app",
  "mounts": { "rattle_lemmas": "../rattle-lemmas" },
  "native-extensions": ["nat"]
}
```

For direct imports, mount `std` and `native` from the same checkout you
passed to setup as `RATTLE_UPSTREAM`. To use the standalone core definitions, write
`use rattle_lemmas.Vendor.Rattle` before `from Rattle.core.specs...`.
Likewise, `use rattle_lemmas.Vendor.RattleGenerated` brings the extracted
Prelude into scope.

For a generated project, set `RATTLE_CORE` to its core specs AnTT
project directory during setup. Mount `rattle_lemmas` at
`../rattle-lemmas/.cache/generated` in that case. This second project
uses your core specs so the proofs share the same `Ordering` datatype.
Keep the generated project's mounts and native extensions. Repeat setup
after updating the library and check your project after importing.

For a Rattle crate built with Bazel, see [USING.md](USING.md).

## Registry checks

`antt check --no-cache src` must exit zero. The builder also runs
`antt report --declared --no-cache src` and checks the verdict,
module kernel checks, holes, axioms and declaration names. The native nat
extension is trusted. A temporary consumer checks every import line.
The builder compares the resulting cards against `cards/*.json`, failing
on stale, missing, extra or unaccepted entries. To refresh cards after
editing the library, run `npx tsx tools/write-cards.mts` and then rebuild.

## Keeping the registry current

Run `npm ci` once, then `npm run ci`. This runs TypeScript and tests,
checks the pin and the registry, rebuilds the index and compares it with
HEAD. Run `npx tsx tools/build-index.mts` to regenerate before committing
changes. CI also rejects obsolete and untracked files under `index/`.
The queue and its reviewed proof digests (`data/queue.json` and
`data/queue-proofs.json`) are append-only. CI protects both byte prefixes
and rejects overrides of existing digests. It compares against HEAD and
the merge base with `origin/main` (or local `main`). When HEAD is that
merge base, CI uses its first parent. Actions supplies the PR base or
the previous tip for a push to main. A root commit or an all-zero
previous tip has no earlier baseline. The HEAD check still applies.
A file absent at a baseline has no prefix to protect. An unavailable
nonzero commit fails the check. Use full history (`git fetch --unshallow`
for a shallow clone or `fetch-depth: 0` in Actions).

Keep the release binaries with the checkout that built them. On a pin
change, update `UPSTREAM` and the checkout, then regenerate the vendored
files with `npx tsx tools/vendor.mts`. Review the licence headers, source
paths, equations and NOTICE. Setup and CI compare the full tree with
extraction from the pin and fail on changed, missing or extra files.
Run `npx tsx tools/audit-sections.mts` and review the exclusions
in `data/unprintable.json`. Review both `data/families.json` and
`data/promoted.json` against the new pin. Recheck every non-null
`expected` target by path, line and name (123 at the current pin).
Verify the private helpers' upstream citations and exact signatures
in `src/` and review any moves or signature changes. Update each
snapshot's `upstream` field after verifying its evidence. Regenerate
with `npx tsx tools/write-cards.mts` then `npx tsx tools/build-index.mts`.
Review the diff, commit the updated files and run `npm run ci`.
For named parameterized modules the audit checks one external consumer
per public declaration, including re-exports. It excludes failures in
the aliases or their dependencies. CI checks every retained import and
matching family signature together in a clean consumer project, using
the pinned checker without a cache. This project permits `Prim.Axiom.lem`
for the classical reals. The registry and proof-line checks remain axiom-free.
An alias check does not change the proof-line status of a card.

For the first release and later trusted publishes, follow
[RELEASING.md](RELEASING.md). Release builds both checkers from the pin
with an empty Cargo target. Both publication paths verify the SHA-256 of
the archive installed and tested by the tag check.

### Local harvest and review

With a clean pinned checkout and authenticated GitHub CLI run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest
```

The first search starts at the date in [github.mts](../tools/github.mts).
Later batches refresh the pushed window with a one-second boundary overlap.
Overlapping results keep the newest push per repository. Fixed-list
lookups always start at the original date. Missed lookups stay outstanding
until a direct read succeeds, including a 404 for a known witness. Run discovery
again to retry them. A targeted read alone cannot clear a missed lookup.
Each batch reads up to 300 repositories. Up to 30 places go to older pending
reads. The least recently attempted eligible retry gets one place.
Untried reads have priority for the rest. After three failures a repository
waits four weeks from the last failed attempt before automatic retry. Use
`npm run harvest -- --retry owner/repo` to retry a pending read immediately.
A manual retry leaves the discovery cursor unchanged.
Local and weekly harvests validate [the reviewed baseline](../data/harvest-baseline.json)
before discovery. It must be an array of 64-character lowercase hexadecimal
fingerprints. New checkpoints omit the baseline.
The ignored `.cache/harvest.json` stores push times, skipped paths and
reasons, proof hashes, lengths and eligible statement text. Losing it
restarts local discovery. Temporary shallow clones are discarded. The
scanner never runs project scripts or hooks. Git clones inherit HTTP, HTTPS,
ALL and NO proxy environment variables in upper or lower case. They do
not inherit the GitHub token or global Git configuration.

Discovery adds families and witness locations and revives retired
families. For a local review, repeat the harvest until all reads
finish, including all known witness paths.
Check `.cache/missing-answers.json` and review the pinned sources. Run one
of these commands with the full fingerprint.

- `npm run harvest -- --review-update "$fingerprint"` replaces a newly
  appended row with the full scan's current choice before its first commit.
  Witnesses from earlier batches that now appear in the row leave
  `data/harvest-witnesses.json`. Distinct proofs displaced by the update
  stay there as additional evidence. Committed rows, committed witnesses
  and families with a reviewed answer or promotion stay pinned.
- `npm run harvest -- --review-retire "$fingerprint"` retires a family
  only after complete discovery, no outstanding lookups or reads, and no
  surviving witness, even a singleton. The command refuses to retire a
  promoted declaration, which needs a separate review.

Commit [the retirements](../data/review-retirements.json) with the date,
reason, scan cursor, repository count and a head for each witness
repository (null for an empty repository). Count verification checks
these records against the queue and additional locations.

Retirement and count verification reject any scan head that matches
a recorded witness commit for that family, even in a fork. Inspect the
source and repeat the complete scan with a fresh checkpoint. If a change
to the extraction rules deliberately excludes the proof, document why
the same revision no longer qualifies with
`npm run harvest -- --review-retire "$fingerprint" --extraction-change "$explanation"`.
Review the nonempty `extractionChange` explanation in the retirement record.
This exception still requires a complete scan with no surviving witnesses.

Maintainer validation rejects future retirement dates. The CLI and MCP
validate the reviewed snapshot without consulting the consumer's clock.
The scan cursor must still be at or before retirement.
The queue, reviewed answers and extra locations stay intact. CLI and MCP
hide retired proof lines and unresolved family cards. Independent
declarations remain available.
Restart a running MCP server after a retirement or revival.
One witness can lift retirement after a successful read in a later local
or weekly run. The collector schedules cached matches for confirmation
even without a new push. A current HEAD matching the cached commit
suffices. An offline seed, a failed read or a skipped retry cannot revive
a family.

Run `npx tsx tools/numbers.mts --refresh`, rebuild and review the diff.
The summary lists retired fingerprints separately. Totals still count
all retained rows.

### Weekly additions and revivals

The read-only job runs `npm run harvest -- --weekly` on main. It starts
with the versioned baseline and a fresh search from 2026-12-17. It saves
and restores no harvest checkpoint. If more than 300 repositories match,
it takes the 240 most recent pushes and samples 60 others by hashing the
week and repository name. A failed repository lookup or read is skipped.
Global search failure stops the job. The summary describes this sample.
Unread repositories have no persistent queue or guaranteed turn. A later
sample or a full local scan can find missed families.

New families go to the end of [data/queue.json](../data/queue.json). Admission
requires two owner handles and two distinct normalized proof hashes in the
scan. The shortest permitted copy in that scan wins, then repository, path
and line. A null statement stays withheld. New rows store normalized proof
SHA-256 digests in `proofs`, starting with the selected source and then in
witness order. [data/queue-proofs.json](../data/queue-proofs.json) supplies
the same lists by fingerprint for the original immutable rows. Review new
digests against the pinned sources. CI checks consistency and preserves
committed entries without fetching those sources.

Within a family, a witness is identified by repository (case insensitive),
file path and proof digest. A later commit or line shift alone adds nothing.
A different proof, file or fork counts separately. New witnesses for existing
families, even singletons, append a fingerprint, source and proof digest to
[data/harvest-witnesses.json](../data/harvest-witnesses.json). The source
keeps the commit and line for review. Copies at the same commit, path and
line must agree on family and proof hash, and scans must agree on normalized
length. Observations leave the queue's witnesses, licence, text and owner
count unchanged.

Additions and revivals trigger a count refresh and `npm run ci`. Before the
writer receives the four JSON files and PR body, the renderer checks
the queue and extra witnesses against the original main revision.
It allows retirement records to disappear only with a returning witness
and lists each revival for review. Each returning proof in the artifact must match a
witness of the revived family in the proposed queue or additional witnesses.
The same revision must also match the recorded line. The renderer checks the
digest format and requires a positive normalized length.
The checklist links a 90-day artifact with locations, SHA-256 proof digests and normalized block lengths
for additions and returning witnesses. No backlog-only PR is created.

Normally one harvest review is open at a time. The writer leaves an open
`harvest/queue` or `harvest/queue-<run>-<attempt>` PR untouched, even when
its content is already on main. Close a superseded PR after comparing the
data. Closing without merging allows rediscovery. Each proposal gets a
fresh branch. The writer checks main and open PRs before and after creating
the branch and verifies the head before opening the PR. It then reads back
all open harvest PRs and checks the new URL, head branch and commit, and
base branch and commit. A race can leave an unused branch, a changed
head or a second PR if another review reopens. On a readback failure,
compare the open proposals and reconcile them before merging. Always
compare the head and base with the checklist again at review time.
Keep hand edits on a separate branch. A maintainer may
need to [approve the PR's CI run](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
on open, update or reopen. The bot's push alone does not start push CI.

GitHub [disables schedules in public repositories after 60 days of inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
Under Actions, choose Weekly harvest, Enable workflow, then Run workflow on
`main` to catch up.

### Promotion

Matches are exact fingerprints, including hidden upstream declarations.
`known` identifies matches to the [reviewed baseline](../data/harvest-baseline.json)
or indexed families without a direct declaration match. Check the `family`
and `target` fields when present. Review new permissive evidence for
previously link-only families separately.
A new row can still be a specialization or use another name for a known
definition. Compare premises, conclusion and imports with search results.

After review, a `new` or `known` family with a permissive selected source
and no target or indexed answer can enter promotion. Use its fingerprint
or a unique prefix.

```sh
GITHUB_TOKEN="$(gh auth token)" npm run promote -- "$fingerprint"
```

The command verifies the GitHub tree and licence at the recorded revision,
stages the declaration and imports, and checks the complete project.
A refusal leaves the original project intact. A success updates the source,
card, frozen evidence in `data/promoted.json` and index. Counts use the
promotion record to classify the family as `registry` while the original
queue row stays unchanged. Run
`npx tsx tools/numbers.mts --refresh` and review the diff and applicable
licence notices before committing. Append helper names
after the fingerprint to copy earlier proofs from the same licensed file as
private declarations. Promotion requires the source MIT licence text or
Apache NOTICE. For Apache sources it records the full notices at each
repository revision in `data/apache-notices.json` and appends credits to
`NOTICE`. A null entry records a previously reviewed revision with no
root notice. When updating a pin, inspect that repository's own tree,
including any fork-specific additions. Tests check all author lines
and the primary source of each registry card against this record offline.
Review licence boundaries in files containing material from multiple sources.

## Upstream imports

- `index/projects.json` records the pinned AnTT projects' mounts,
  native extensions and any declared axioms for `how_to_import`.
  Review assumptions before using a project that declares axioms.
- AnTT mounts are project directories relative to the pinned checkout.
  Resolve them relative to your own project when adding them to
  `antt-project.json`. For native numbers include the std and native
  projects and enable the nat native extension. Check the mounted
  project's configuration for other extensions, dependencies or axioms.
- For Rattle specs the mount maps the compiler namespace to its source
  directory. Use the generated Rattle project for that crate. The
  directory alone lacks the generated types. Parameterized modules
  require the indicated level or arguments in scope.
- A public import may go through a re-export such as `std.List`.
  The module and path fields identify the original declaration.
  `publicRoute` gives the exported module and name.
  Private declarations, local helpers and crate proof trees are hidden.
  Visibility is inferred from the pinned source.

## Family data

`data/families.json` holds the reviewed scan in report order, including
the first permissively licensed independent witness where available.
`witness` indexes `sources` from zero. Null means link only. Each source
identifies a repository, commit, path and line. The snapshot stores no proof bodies.
The scanner checks licence tags against normalized full templates where
licence files are present. Ambiguous or modified terms stay link-only.
A family with a checked implementation has a `registry` link to the
public card. Its original witness and upstream visibility remain available
as evidence. Only checked declarations and proof lines get accepted status.

## Search

```sh
npx tsx tools/find.mts --name length-take
npx tsx tools/find.mts --names length,take
npx tsx tools/find.mts length take
npx tsx tools/find.mts --statement '(xs : List A) → length (reverse xs) ≡ length xs'
```

Both interfaces limit statements to 4,096 characters and 64 levels of
nesting, and accept up to 128 names. Each name or id can contain up to
256 characters. The CLI returns up to five JSON results with a match kind and score.
It accepts ASCII spellings such as `->`, `=`, `/=`, `Nat` and `&&`.
When confidence is low, `cards` is empty and `closest` lists suggestions
separately. Statement searches count only free identifiers that the index
resolves as definitions. Imports used inside private proofs contribute to
this vocabulary, but local abbreviations in those proofs do not establish
global short names. Operators and punctuation alone cannot match names. The shared function
`createQuery(readIndex())` prepares a reusable search over declarations and
checked proof lines and unmatched families. It ignores reviewed links, provenance and owner counts
when ranking. An exact fingerprint wins, followed by matching statement
shapes and then name overlap. Shape matching ignores binder grouping and
recognizes simple equality reversals and implications of an equivalence.
Unqualified searches prefer native over std on ties. Specify qualified
names to distinguish definitions when calculating a fingerprint.

## MCP and skill

After `npm ci`, run this command from the repository root to register the
stdio server with Claude. The shell expands both absolute paths at install
time, so the client can start in another directory.

```sh
claude mcp add rattle-lemmas -- "$PWD/node_modules/.bin/tsx" "$PWD/mcp/server.mts"
```

For other clients use the first absolute path as the executable and
the second as its sole argument. The server loads the index and
`data/review-retirements.json` at startup. Restart it after changing
either in a checkout. An installed package uses its bundled snapshot. Search uses the committed index and needs no
upstream checkout. `find_lemma` takes a statement, an array of names or a
lemma name and returns the same summaries as the CLI under `cards`.
Pass a result's exact id to `lemma` for the full card or `how_to_import`
for the route and project setup. For a hidden target with an accepted registry copy,
the guide returns that copy. Other unavailable imports have a reason.

To install the skill for Claude, copy `skill/SKILL.md` to
the rattle-lemmas skill directory in your Claude configuration. It can also use the CLI alone.

## Harvest counts

Run `npx tsx tools/numbers.mts` to recompute the outcome counts from the
queue, accepted recipes, promotions and index. The [harvest summary](../data/harvest-summary.json)
records the scan time, repositories seen, unread repositories and baseline
size from the last run in `.cache/harvest-result.json`. After a harvest,
review the queue and rebuild the index before running
`npx tsx tools/numbers.mts --refresh` to update that snapshot. If there
is no local scan, refreshing counts preserves the recorded scan details.

Each committed queue row freezes the discovery record. To answer a family
discovered as `new`, add the reviewed recipe with the same fingerprint to
[data/answers.json](../data/answers.json) and rebuild the index. Leave the
queue unchanged. Search uses the checked recipes and declarations in the
index. The harvest log and summary use the reviewed outcome by fingerprint
when present. A recipe supplies its `tactic`, `upstream` or `registry` status,
and a promotion supplies `registry`. Each family can have only one review.
Otherwise the discovery status still applies.

The original family snapshot and the subsequent harvest queue cover
different samples. Some upstream matches are hidden and some registry
answers apply a declaration to a different statement. The queue itself
holds the new link-only references.
Two different handles and proof hashes do not establish independent authorship.

## Evaluation

Run `npx tsx tools/eval.mts`. The evaluator checks the exact upstream
declaration by file, line and name. Public re-exports share that identity.
Separate proofs count separately even if their statements are identical.
For a hidden target, the evaluator requires the accepted registry
copy linked to that exact declaration with an identical fingerprint.
The output lists every top-one miss, the expected declaration's rank if present and the actual first result.

The 123 reviewed targets split into 122 statement queries and one
names-plus-fingerprint query. The supplementary `data/holdout.json`
uses the next permissive independent owner in scan order where available.
These are new witnesses for previously evaluated families.
The ASCII variant mechanically transliterates every holdout query.
Strict scoring requires the exact card. Import-equivalent scoring accepts
the same public import line. Repeated statement text stays in the evaluation.

The final replay queries the statements of reviewed answers and promotions
already present in the index. The target card is the tactic, promotion
or declaration supplying the proof. The exact goal column also checks
which application was selected by comparing fingerprints. Report replay
and second-owner results separately.
