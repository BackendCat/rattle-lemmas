# Lemma index

Use Node 22 or newer with npm. In a fresh clone run `npm ci`. The builder
reads the local checkout pinned in `UPSTREAM`. It defaults to
`~/Develop/workbench/rattle-compat-spike/upstream`. Set `RATTLE_UPSTREAM`
to another clean checkout at the same commit if needed. Keep symlinks intact.
The builder runs the checker at `antt/target/release/antt` in that checkout.
For a checkout without the binaries, run `cargo build --release -p antt -p antt-core`
in its `antt` directory.

```sh
npx tsx tools/build-index.mts
npx tsc --noEmit
npm test
```

The builder lists area names in `index/areas.json` and writes an array of
cards per area, e.g. `index/List.json`. Use `readIndex("List")` to load
one area or grep `index/LEMMAS.md` for all of them.

The builder uses declaration signatures with equations and a
syntactic test of the conclusion, adapted from the demand scan. This can
miss unfamiliar predicates or include data definitions. The fingerprint
uses normalized binders and names from local definitions and explicit
imports. Aliases and re-exports can give a definition more than one spelling.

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
`data/queue.json`, compares the signature and definition fingerprint,
and runs the pinned check and declared report without a cache. Only
registry applications can see this library. Scratch projects mount
unmodified library specs and generated logic from the pin with native
nat, char and string enabled. Acceptance applies to that goal and those
definitions. Check any edits in your project.

## Registry imports

Run `npx tsx tools/setup.mts` here after setting `RATTLE_UPSTREAM` to the
pinned checkout. Setup verifies the revision and prepares ignored links
under `.cache`. The builder also runs setup. A registry card's mount
`.` means the root of **this repository**. For example, a sibling project
can add the following entries to its AnTT project and use
`from rattle_lemmas.Elem use is_found`.

```json
{
  "mounts": {
    "rattle_lemmas": "../rattle-lemmas",
    "std": "../rattle-lemmas/.cache/upstream/antt/lib",
    "native": "../rattle-lemmas/.cache/upstream/antt/lib/native",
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

A local checkout at the path above takes precedence over an automatic
depth-one clone under `.cache/` (Git with `clone --revision` support).
Set `RATTLE_UPSTREAM` to use an existing checkout elsewhere. Keep the
release binaries with the checkout that built them. If either is missing,
CI runs Cargo with the upstream lockfile and pinned Rust toolchain.
GitHub Actions caches the binary pair per platform and revision.

Harvesting is separate. With a clean pinned checkout and authenticated
GitHub CLI run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest
```

The first search covers public landscape matches since 2026-12-17.
Later runs refresh the pushed window, with a one-second boundary overlap.
The first 300 unseen or updated repositories are processed newest first.
The remainder, failed reads and per-head results persist in the ignored
`.cache/harvest.json`. Rerun to drain the backlog. Use `--retry owner/repo` after `--` to retry
only a pending entry without advancing discovery. Only temporary shallow
clones are used. Project scripts and hooks are never run. The queue is
rebuilt from cached evidence, so keep the cache between harvests.

For the original scan only, seed an empty cache offline with
`npm run harvest -- --seed <demand-directory>` before the first search.
This keeps singleton evidence and excludes already repeated fingerprints.
The optional `--landscape <scan-directory>` on a live run reuses pinned
local objects where the search and landscape push timestamps agree.

Review [data/queue.json](../data/queue.json) by fingerprint. Rows require
two owner handles and two different proof hashes. The shortest permissive
copy wins, then repository, path and line. A null statement is link only.
Matches are exact fingerprints, including hidden upstream declarations.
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
diff and applicable licence notices before committing. Append helper names after the fingerprint to copy earlier proofs
from the same licensed file as private declarations. Reharvesting keeps a
reviewed answer when the selected witness and statement are unchanged.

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
  M1 infers visibility from source. It leaves checker results empty.

## Family data

`data/families.json` holds the reviewed scan in report order, including
the first permissively licensed independent witness where available.
`witness` indexes `sources` from zero. Null means link only. Each source
identifies a repository, commit, path and line. The optional refresh command
`npx tsx tools/snapshot.mts ~/Develop/workbench/rattle-lemma-demand` needs
reviewed.json, sample.json, heads.json, files.json and the pinned clones.
The snapshot reads file SPDX headers and falls back to known root licence
texts. Unknown and custom licences stay link only. The snapshot stores no proof bodies.
A family with a checked implementation has a `registry` link to the
public card. Its original witness and upstream visibility remain available
as evidence. Only checked declarations and proof lines get accepted status.

## Search

```sh
npx tsx tools/find.mts --name length-take
npx tsx tools/find.mts --names length,take
npx tsx tools/find.mts --statement '(xs : List A) → length (reverse xs) ≡ length xs'
```

The CLI returns up to five JSON results. The shared function
`createQuery(readIndex())` prepares a reusable search over declarations and
checked proof lines and unmatched families. It ignores reviewed links, provenance and owner counts
when ranking. An exact fingerprint wins, followed by matching statement
shapes and then name overlap. Shape matching ignores binder grouping and
recognizes simple equality reversals and implications of an equivalence.
Unqualified searches prefer native over std on ties. Specify qualified
names to distinguish definitions when calculating a fingerprint.

## MCP and skill

After `npm ci`, the stdio server starts with `npx tsx mcp/server.mts`
from the repository root. Search uses the committed index and needs no
upstream checkout. `find_lemma` takes a statement, an array of names or a
lemma name and returns the same summaries as the CLI under `cards`.
Pass a result's exact id to `lemma` for the full card or `how_to_import`
for the route and project setup. Hidden and missing imports have a reason
instead of a route.

To install the skill for Claude, copy `skill/SKILL.md` to
`~/.claude/skills/rattle-lemmas/SKILL.md`. It can also use the CLI alone.

## Evaluation

Run `npx tsx tools/eval.mts`. The evaluator checks the exact upstream
declaration by file, line and name. Public re-exports share that identity.
Separate proofs count separately even if their statements are identical.
For a hidden target, the evaluator requires the accepted registry
copy linked to that exact declaration with an identical fingerprint. The output lists every top-one import miss, the expected
declaration's rank if present and the actual first result.

The 123 reviewed targets split into 122 statement queries and one
names-plus-fingerprint query. The supplementary `data/holdout.json`
uses the next permissive independent owner in scan order where available.
These are new witnesses for previously evaluated families. Ranking was
frozen at `5dd9ad4` before generating the supplementary set. Repeated
statement text stays in the evaluation.
