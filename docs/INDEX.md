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
container parameters in scope the following alias checks.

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

Run `npx tsx tools/setup.mts` here with the pinned checkout available.
Setup verifies the revision and prepares ignored links under `.cache`. The builder also runs setup. A registry card's mount
`.` means the root of **this repository**. For example, a sibling project
can add the following entries to its AnTT project and use
`from rattle_lemmas.Elem use is_found`.

```json
{
  "mounts": {
    "rattle_lemmas": "../rattle-lemmas",
    "std": "../rattle-lemmas/.cache/upstream/antt/lib",
    "native": "../rattle-lemmas/.cache/upstream/antt/lib/native",
    "RattleGenerated": "../rattle-lemmas/.cache/extracted-prelude",
    "Rattle.core.specs": "../rattle-lemmas/.cache/core"
  },
  "native-extensions": ["nat"]
}
```

Setup extracts standalone core definitions from Traits/Cmp.antt,
Numbers/Decimal.antt, Numbers/Bits.antt and Text/Utf8.antt. The library
also mounts a subset of the standard and native re-exports from
rattle/logic/generated/src/Prelude.antt. For a generated project,
set `RATTLE_CORE` to its core specs AnTT project directory during setup
so both projects share definitions, particularly the Ordering datatype.
Keep the generated project's own mounts. Check your project after importing.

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

Keep the release binaries with the checkout that built them. On a pin
change run `npx tsx tools/audit-sections.mts` and review the exclusions
in `data/unprintable.json` before refreshing the cards and index.
For named parameterized modules the audit checks one external consumer
per public declaration, including re-exports. It excludes failures in
the aliases or their dependencies. CI checks every retained import and
matching family signature together in a clean consumer project, using
the pinned checker without a cache. This project permits `Prim.Axiom.lem`
for the classical reals. The registry and proof-line checks remain axiom-free.
An alias check does not change the proof-line status of a card.

Harvesting is separate. With a clean pinned checkout and authenticated
GitHub CLI run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest
```

The first search starts at the date in `initial()` in [state.mts](../tools/state.mts).
Later runs refresh the pushed window, with a one-second boundary overlap.
Each batch takes up to 300 repositories, reserving up to 30 places for
the oldest eligible backlog entries. The remaining places go to the newest
pushes. The ignored `.cache/harvest.json` stores per-head results and pending
reads. A partial scan completes successfully and reports pending reads.
After three consecutive read failures a repository waits four weeks before
automatic retry. Use `npm run harvest -- --retry owner/repo` to retry a
pending entry immediately without advancing discovery. Fatal discovery or
validation errors stop the run. Only temporary shallow clones are used.
Project scripts and hooks are never run.

The weekly workflow runs on main. Its read-only job validates the restored
state, scans, saves a new checkpoint, refreshes counts and runs `npm run ci`.
The writer receives only the queue, summary and PR body. Keep hand edits off
the bot-owned `harvest/queue` branch. Each open, update or reopen can require
a maintainer to [approve the PR's CI run](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).
The bot's push alone does not start push CI.

GitHub [disables schedules in public repositories after 60 days of inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
Under Actions, choose Weekly harvest, Enable workflow, then Run workflow on
`main` to catch up.

The workflow keeps each validated checkpoint as a 90-day artifact as well
as an Actions cache entry. It warns on invalid data and tries older
checkpoints before restarting cold. Delete a corrupt `harvest-v2-<run>-<attempt>`
entry under Actions, Caches and its matching artifact on the run to
invalidate both. A cold restart may miss earlier pending reads.

Temporary clones are discarded. The ignored cache keeps push times, skipped
paths and reasons, proof hashes, lengths and eligible statement text. Removing
it loses the backlog and per-head results. The committed queue and reviewed
answers survive. Discovery merges
new rows into the queue. It never writes reviewed recipes. Inspect
`.cache/missing-answers.json` after draining the backlog. To remove a
reviewed answer run `npm run harvest -- --review-remove "$fingerprint"`
with the full fingerprint. This requires a complete scan covering the
witnesses and a family absent from the scan. Commit the resulting
`data/review-removals.json` record with the queue and answer changes. Rebuild
and review the diff. The workflow rejects unexplained losses from the open
PR and refuses to overwrite a branch that moved during the scan.

Review [data/queue.json](../data/queue.json) by fingerprint. Rows require
two owner handles and two different proof hashes. The shortest permissive
copy wins, then repository, path and line. A null statement is link only.
The PR checklist links a 90-day artifact with locations, SHA-256 proof
digests and normalized block lengths for changed families. Recheck retained
locations marked `unavailable` against their pinned revisions.
Matches are exact fingerprints, including hidden upstream declarations.
`known` identifies matches to the [reviewed baseline](../data/harvest-baseline.json)
or indexed families without a direct declaration match. Check the `family`
and `target` fields when present. Review new permissive evidence for
previously link-only families separately.
A new row can still be a specialization or use another name for a known
definition. Compare premises, conclusion and imports with search results.

To try a reviewed new family, use its fingerprint or a unique prefix.

```sh
GITHUB_TOKEN="$(gh auth token)" npm run promote -- "$fingerprint"
```

The command verifies the GitHub tree and licence at the recorded revision,
stages the declaration and imports, and checks the complete project.
A refusal leaves the original project intact. A success updates the source,
card, queue, frozen evidence in `data/promoted.json` and index. Review the
diff and applicable licence notices before committing. Append helper names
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
the second as its sole argument. Search uses the committed index and needs no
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
records the scan time, repositories seen, pending reads and baseline size
from the ignored cache. After a harvest, review the queue and rebuild the
index before running `npx tsx tools/numbers.mts --refresh` to update that snapshot.

The original family snapshot and the subsequent harvest queue cover
different samples. Queue outcomes describe discovery. Some upstream
matches are hidden and some registry answers apply a declaration to a
different statement. The queue itself holds the new link-only references.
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
