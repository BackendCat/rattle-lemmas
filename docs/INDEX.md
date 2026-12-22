# Lemma index

[Install from a checkout](../README.md#install) and run the commands
below from the rattle-lemmas root unless a step names another directory.
The CLI and MCP server search the committed index offline. For imports
and proof checks, see [Pinned checkout](#pinned-checkout).

- [Search](#search) and [read a result](#reading-a-result)
- [Connect an MCP client](#mcp-and-skill)
- [Import from Rattle](#upstream-imports), [mount this library](#registry-imports)
  or [use a lemma in a Bazel crate](USING.md)
- [Rebuild the index](#keeping-the-registry-current), [review new proofs](#local-harvest-and-review)
  or [check search accuracy](#evaluation)

## Search

Use `--name` for a lemma name or an exact result ID. Use `--names` or
positional arguments for definitions that occur in the goal. If you know
the whole statement, quote it so the shell passes it as one argument.

```sh
npx tsx tools/find.mts --name length-take
npx tsx tools/find.mts --names length,take
npx tsx tools/find.mts length take
npx tsx tools/find.mts --statement '(xs : List A) → length (reverse xs) ≡ length xs'
```

The first command finds `native.List.length-take`, which gives the length
of a prefix, `length (take i l) ≡ min i (length l)`. The next two commands
are equivalent. Both rank `native.List.take-length` first, which says
`take (length l) l ≡ l`. The statement query finds `native.List.length-reverse`.

With a local npm install, replace `npx tsx tools/find.mts` with
`node_modules/.bin/rattle-lemmas find` in the consuming project.
Both CLI and MCP accept ASCII spellings such as `->`, `=`, `/=`, `Nat`
and `&&`. The limits are 4,096 characters and 64 levels of nesting per
statement, 128 names per query and 256 characters per name or ID.

## Reading a result

The CLI prints a JSON array of up to five results. If there's no confident
match, it prints an object with an empty `cards` array and any suggestions
under `closest`. Try the names from your goal before writing a local proof.

Compare `statement` with your goal, including premises, parameter order
and the definitions behind each name. The `home` field tells you what
you can use.

| `home` | Next step |
| --- | --- |
| `tactic` | Copy the [imports and proof line](#checked-proof-lines). |
| `upstream` | Use the [Rattle checkout](#upstream-imports) and the returned `import`. |
| `upstream-hidden` | This Rattle revision has no public import. Ask `how_to_import` for a checked copy or look for a public equivalent. |
| `registry` | [Mount this library](#registry-imports) and use the returned `import`. |
| `link-only` | Inspect the sources with `lemma`. If no checked copy is available, prove the fact locally. |

If `statement` is null, the index withholds the text and gives a
`source` location. Check the original statement there.

- `status` describes the evidence at the revision in `upstream`.
  `accepted` means AnTT checked the registry declaration or proof line.
  For an upstream import, it means a checked proof line used that exact
  import. `inferred` means the index found a public export. Hidden and
  link-only results are `unchecked`. Skip refused results.
- `match` and `score` describe similarity. An exact name can match a
  different goal. A `shape` match can reverse an equality or use one
  direction of an equivalence. A `names` match can share only vocabulary.
- `also_proved_by` counts distinct repository owners in the recorded
  proof family. It doesn't affect ranking or establish independent authorship.
- `id` identifies a full record, called a card. Use the returned ID even
  when it includes a suffix distinguishing declarations with the same name.

Search prefers `native` over `std` on ties. Use a qualified name such as
`--name std.List.length-take` to select a module. Operators alone don't
count as shared names.

## Checked proof lines

For a `tactic` result, copy `imports` and use `proof` as the body of the
goal. Use `parameters` in order, or rename them consistently. The
[README example](../README.md#find-a-proof) shows the complete declaration.

For that Boolean example, mount `std` at `antt/lib` in the
[pinned checkout](#pinned-checkout) and include `"native-extensions": ["nat"]` in
`antt-project.json`. The `grind` tactic uses arithmetic theorems even
for this goal. The result's `mount` lists paths, while `how_to_import`
also gives the required extensions.

A declaration can solve several goals. Search returns it once. When
`application` is present, compare its own statement with your goal. The
outer statement and status describe the declaration. The inner ones
describe one checked use of it. Copy all the application's `imports`,
including the target import. If `unfold` is present, put `unfolding <name>`
immediately below the signature. The full card and import guide list all
checked `applications`. Run the checker in your own project after
copying a proof.

## MCP and skill

The MCP server communicates over stdio. From the checkout root, use
this command to register it with Claude Code.

```sh
claude mcp add rattle-lemmas -- "$PWD/node_modules/.bin/tsx" "$PWD/mcp/server.mts"
```

For another client, use the absolute path to `node_modules/.bin/tsx` as
the executable and the absolute path to `mcp/server.mts` as its argument.
With a local npm install, use the absolute path to
`node_modules/.bin/rattle-lemmas` and the argument `mcp`.
Restart the server after changing the index or
[data/review-retirements.json](../data/review-retirements.json).

| Tool | Example input | Result |
| --- | --- | --- |
| `find_lemma` | `{"names":["length","take"]}` | CLI summaries under `cards`. You can also pass `statement` or `name`. |
| `lemma` | `{"id":"native.List.take-length"}` | Full card with sources and checked applications. |
| `how_to_import` | `{"id":"native.List.take-length"}` | Import and project setup, a checked copy for a hidden declaration when available, or a reason the import is unavailable. |

The optional [Claude skill](../skill/SKILL.md) also works with the CLI
alone. Copy it to the `rattle-lemmas/SKILL.md` file in your Claude skills
directory.

## Pinned checkout

[UPSTREAM](../UPSTREAM) pins the Git revision of Rattle used for the
index and proof checks. Use a clean checkout with symlinks intact. If
you have one already, set `RATTLE_UPSTREAM` to its absolute path in
your shell. Otherwise, with Git supporting `clone --revision`, run

```sh
mkdir -p .cache
git clone --depth 1 --revision "$(cat UPSTREAM)" --no-tags https://github.com/anthropics/rattle.git .cache/rattle
```

To build the checker on x86-64 Linux, install rustup and a C toolchain.
Run Cargo from the `antt` directory so rustup picks up its toolchain file.

```sh
export RATTLE_UPSTREAM="${RATTLE_UPSTREAM:-$PWD/.cache/rattle}"
(cd "$RATTLE_UPSTREAM/antt" && cargo build --locked --release -p antt -p antt-core)
export PATH="$RATTLE_UPSTREAM/antt/target/release:$PATH"
```

Keep these binaries with the checkout that built them. For the Bazel
example you also need the [Rattle compiler](USING.md#setup).

## Upstream imports

An AnTT mount maps a namespace to a project directory. Upstream `mount`
paths start at the Rattle checkout. Convert them to absolute paths or
paths relative to your `antt-project.json`. For example, `native.List`
uses `antt/lib/native` for `native`, `antt/lib` for `std` and the `nat`
native extension. Check [index/projects.json](../index/projects.json)
or `how_to_import` for dependencies, extensions and declared axioms.

Use the returned `import` even if it goes through a re-export such as
`std.List`. The full card's `module` and `path` identify the definition,
while `publicRoute` identifies the exported name and module.

Rattle specifications need the crate's generated project. The source
directory alone lacks the generated types. Private declarations, local
helpers and crate proof trees have no public import.

## Parameterized imports

Use the same module arguments for the lemma and the definitions in its
statement. For example, put this alias in `src/Lib.antt` in a project
named `Example` with `std` mounted. Change the module header if you use
another project name.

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

## Registry imports

For a Rattle crate, follow the [Bazel guide](USING.md). For a standalone
AnTT project, use one of the following layouts. A registry card's
`"rattle_lemmas": "."` means the root of this library. An application's
mounts can refer to both this root and the [pinned checkout](#pinned-checkout).

### From a source checkout

With the [pinned checkout and checker](#pinned-checkout) available, run

```sh
npx tsx tools/setup.mts
antt check src
```

Setup verifies the Rattle revision and the bundled core and Prelude
files in [src/Vendor](../src/Vendor). It links `.cache/upstream` to the
checkout. If you only want to check the library with AnTT and have no
Node installation, point `std` and `native` in the root `antt-project.json`
directly at the pin's `antt/lib` and `antt/lib/native`, then run
`antt check src`.

For a new sibling project, run `mkdir -p ../app/src` and save the
following as `../app/antt-project.json`. These paths assume the library
directory is named `rattle-lemmas`. Both projects must use the same
`std` and `native` when importing them directly.

```json
{
  "name": "app",
  "mounts": {
    "rattle_lemmas": "../rattle-lemmas",
    "std": "../rattle-lemmas/.cache/upstream/antt/lib",
    "native": "../rattle-lemmas/.cache/upstream/antt/lib/native"
  },
  "native-extensions": ["nat"]
}
```

Run `npx tsx tools/find.mts --name is_found`. Copy the first result's
`import` into `../app/src/Lib.antt`.

```antt
from rattle_lemmas.Elem use is_found
```

Run `(cd ../app && antt check src)`. An unused import warning is
expected until you use the lemma.

### From a local npm install

If you installed the [npm package](../README.md#guides), work from the
consuming project. Set `RATTLE_UPSTREAM` to the absolute path of a Rattle
checkout at the revision in `node_modules/rattle-lemmas/UPSTREAM`, then run

```sh
node_modules/.bin/rattle-lemmas setup
```

In your project's `antt-project.json`, use the mounts and extension
above, replacing `../rattle-lemmas` in all three paths with
`node_modules/rattle-lemmas`. Repeat setup after reinstalling.

### Core types and generated projects

In a standalone module, write `use rattle_lemmas.Vendor.Rattle` before
`from Rattle.core.specs...` to use the bundled core definitions.
`use rattle_lemmas.Vendor.RattleGenerated` brings the extracted Prelude
into scope.

If your project already has generated Rattle types, set `RATTLE_CORE`
to the directory containing its core specs `antt-project.json` during
setup. Mount `rattle_lemmas` at the printed `.cache/generated` path.
This uses your core specs so that both projects share the same `Ordering`
type. Keep the generated mounts, including `RattleGenerated`, and the
`nat`, `char` and `string` extensions. Repeat setup after library changes
and check the consuming project.

## Keeping the registry current

Use a full clone of rattle-lemmas. Run `npm ci` once, then `npm run ci`
to check the starting state. CI can clone the [pinned Rattle checkout](#pinned-checkout)
and build missing checkers with the tools listed there. If you set
`RATTLE_UPSTREAM`, that checkout must already exist.

- [Change the Rattle revision](#changing-the-rattle-revision)
- [Scan public projects](#local-harvest-and-review) or [review a weekly proposal](#weekly-additions-and-revivals)
- [Promote a proof](#promotion) or [retire a family](#retirement-and-revival)
- [Verify the queue](#queue-checks) and [refresh counts](#harvest-counts)

Edit the sources and reviewed data. After a library change, regenerate
the cards before the index. After a change only to checked proof lines,
start with the index.

```sh
npx tsx tools/write-cards.mts
npx tsx tools/build-index.mts
npx tsx tools/numbers.mts --refresh
git diff --stat
```

Review the diff and any new files. Commit the sources and regenerated
files together, then run `npm run ci`. It checks the queue, TypeScript,
tests, proofs, imports, counts and installed package. It compares the
rebuilt index to HEAD and rejects stale or untracked index files.

The [area list](../index/areas.json) names each JSON file, such as
[index/List.json](../index/List.json). Browse [index/LEMMAS.md](../index/LEMMAS.md)
to see all areas together. In TypeScript, import `readIndex` and
`createQuery` from [tools/query.mts](../tools/query.mts). Use
`readIndex("List")` for one area or `createQuery(readIndex())` for
repeated searches across the index. See [DESIGN.md](DESIGN.md) for how the index
resolves names and ranks results, and [RELEASING.md](RELEASING.md) for
release checks.

### Registry checks

The builder runs `antt check --no-cache src` and
`antt report --declared --no-cache src`. It checks the verdict, kernel
checks, declaration names and absence of holes and axioms. It tests each
registry import from another project and compares the generated cards
against `cards/*.json`. The native `nat` extension is trusted.

Each reviewed proof line in [data/answers.json](../data/answers.json)
gets its own module with the recorded imports and parameters. The builder
checks the statement and resolved definitions before running AnTT. These
projects use the pinned specs and generated logic with `nat`, `char` and
`string` enabled. Only proofs that apply registry lemmas can import this
library.

### Changing the Rattle revision

1. Update `UPSTREAM` and the checkout together. Build both checkers from
   the new revision. Run `npx tsx tools/vendor.mts` to extract the core
   and Prelude files. Review headers, paths, equations and NOTICE. Setup
   and CI compare the whole extracted tree with the pin.
2. Run `npx tsx tools/audit-sections.mts` and review the exclusions in
   [data/unprintable.json](../data/unprintable.json). The audit tries
   aliases outside anonymous sections and imports named parameterized
   modules from separate consumers. A failure in a dependency also
   excludes the alias.
3. Review [data/families.json](../data/families.json) and
   [data/promoted.json](../data/promoted.json). Verify each non-null
   `expected` target by path, line and name. Check private helpers'
   upstream citations and signatures in `src/`. Update each snapshot's
   `upstream` field after verifying the evidence.
4. Regenerate and check as [above](#keeping-the-registry-current). CI
   checks the retained aliases together without a cache. This separate
   audit permits `Prim.Axiom.lem` for the classical reals. It leaves the
   proof-line status unchanged.

### Family data

A **fingerprint** combines a normalized statement with the names of its
definitions. A **family** groups occurrences with the same fingerprint.
Aliases and re-exports can give the same definition different names.
Compare the actual premises, conclusion and imports before deciding a
proof is new.

The original [family snapshot](../data/families.json) and the subsequent
[harvest queue](../data/queue.json) cover different samples. In the
snapshot, `witness` is a zero-based index into `sources`. A null value
means only a link is available. The snapshot stores no proof bodies.
A `registry` link points to a separate checked declaration. On a registry
card with `copiedFrom`, the first source identifies the upstream
declaration by revision, path and line.

A harvest scans public repositories for repeated proofs. Admission to
the queue requires at least two owner handles and two distinct hashes
of normalized proofs. These checks don't establish independent authorship.
The scanner selects the shortest permitted copy, breaking ties by
repository, path and line. If no copy qualifies, the statement stays
null. Check the licence and source before copying any text.

Within a family, a **witness** identifies a proof by repository
(case insensitive), file path and proof digest. A later commit or line
shift alone adds nothing. A different proof, file or fork counts
separately. The source retains the revision and line for review.
Observations at the same commit, path and line must agree on family,
digest and normalized length.

New rows list SHA-256 digests in `proofs`, selected source first, then
the other witnesses in order. [data/queue-proofs.json](../data/queue-proofs.json)
supplies these lists for the original rows. Even a single new witness
for an existing family goes to [data/harvest-witnesses.json](../data/harvest-witnesses.json).
The queue's text, licence, owner count and sources stay unchanged.

### Local harvest and review

With the pinned checkout and an authenticated GitHub CLI, run

```sh
GITHUB_TOKEN="$(gh auth token)" npm run harvest
```

Local and weekly scans validate [data/harvest-baseline.json](../data/harvest-baseline.json)
before discovery. It lists previously reviewed fingerprints, each with
64 lowercase hexadecimal characters.

The first search starts on 2026-12-17. Later searches include the last
second of the previous window and keep the newest push per repository.
The scanner reads temporary shallow clones without running repository
scripts or hooks. Git inherits proxy variables but no GitHub token or
global Git configuration. The ignored `.cache/harvest.json` stores push
times, skipped paths and reasons, proof hashes, lengths and eligible
statements. Losing it restarts discovery.

Discovery appends new families and witnesses and can restore retired
families. Review the diff and `.cache/harvest-review.json` after each
batch. For an update or retirement, finish the scan first. If the
command reports `Harvest partial`, check what remains.

- **Pending reads.** Each batch reads up to 300 repositories, reserving
  up to 30 places for older requests. The least recently attempted
  eligible retry gets one place. Untried requests take priority for
  the rest. After three failures automatic retries wait four weeks
  from the last attempt. To retry one pending read immediately, run
  `GITHUB_TOKEN="$(gh auth token)" npm run harvest -- --retry owner/repo`.
  This leaves the discovery time unchanged.
- **Missed lookups.** Rerun normal discovery. A manual retry cannot clear
  a missed repository lookup. Direct lookups use the original start date
  and must succeed, including after a 404 for a known witness.

Once the command reports `Harvest complete`, check that no witness
path was skipped. Inspect `.cache/missing-answers.json` and compare
the recorded source revisions. Set `fingerprint` to the full value
from the queue for the family you want to review.

- `npm run harvest -- --review-update "$fingerprint"` refreshes a newly
  appended row before its first commit. It moves newly selected witnesses
  into the row and saves displaced proofs as extra witnesses. If the
  queue write fails, fix the write error and rerun the same command
  before another harvest or count refresh. It recognizes the exact
  uncommitted copies left by the failed update. Committed rows and
  witnesses, reviewed answers and promotions stay fixed.
- `npm run harvest -- --review-retire "$fingerprint"` retires a family
  only after complete discovery with no surviving witness. Even a single
  occurrence prevents retirement. Promoted declarations need a separate
  review.

After review, [refresh the counts](#harvest-counts) before committing.

### Retirement and revival

Review [data/review-retirements.json](../data/review-retirements.json)
before committing. Each record needs the date, reason, scan time,
repository count and a head for each witness repository (null for an
empty repository). The scan must precede or coincide with retirement.
Maintainer checks reject future dates. Search reads the reviewed
snapshot without relying on the user's clock.

Retirement and count checks reject a head matching a recorded witness
commit, even in a fork. Inspect the source, move `.cache/harvest.json`
aside and repeat the complete scan. If an intentional change to the
extraction rules excluded the proof, set `explanation` to the reason
that revision no longer qualifies. The following exception still
requires a complete scan with no witnesses.

```sh
npm run harvest -- --review-retire "$fingerprint" --extraction-change "$explanation"
```

Check the resulting `extractionChange` field before committing.

Retirement keeps the evidence and hides the proof lines and unresolved
family cards from search. Independent declarations stay available.
One confirmed returning witness restores a family. The collector
rechecks cached matches even without a push. A matching current HEAD
suffices. An offline seed, failed read or skipped retry cannot restore
a family. Restart running MCP servers after the change.

### Weekly additions and revivals

The [weekly workflow](../.github/workflows/harvest.yml) runs
`npm run harvest -- --weekly` on main with a fresh search from 2026-12-17.
It uses the [reviewed baseline](../data/harvest-baseline.json) and
no local checkpoint. If more than 300 repositories match, it takes the
240 most recent pushes and samples 60 others by hashing the week and
repository name. Search failure stops the job. Individual failed lookups
and reads are skipped. A missed repository may appear in a later sample
but only a local scan keeps a backlog.

Additions or revivals trigger a count refresh and `npm run ci`. The
read-only job compares the queue and extra witnesses with the original
main revision. It passes the queue, extra witnesses, retirements, summary
and pull request (PR) body to a separate job that opens the proposal.
Review each proposal in three steps.

1. Compare the head and base commits with the checklist. Check the
   source locations, proof hashes and normalized lengths in the linked
   artifact, retained for 90 days. CI checks format and consistency
   without downloading those sources.
2. Check each new family's owners, distinct proofs and shortest permitted
   copy. Review additional witnesses separately.
3. Inspect every revival. A retirement can disappear only with a confirmed
   returning witness. Its digest and source must match the proposed
   evidence, including the line number at the same revision.

The writer leaves an open `harvest/queue` or
`harvest/queue-<run>-<attempt>` PR untouched. Each proposal gets a fresh
branch. The job checks main and existing PRs before and after creating
the branch, then verifies the new PR's URL, head and base. Concurrent
updates can leave an unused branch or competing proposals. If verification
fails, compare open PRs and close superseded ones before merging. Closing
without merging allows rediscovery. Keep manual edits on a separate branch.

The bot's push alone doesn't start push CI. A maintainer may need to
[approve the PR run](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).
If the [schedule is disabled after inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule),
open Weekly harvest in Actions, enable it and run it on main to catch up.

### Promotion

Promotion copies a licensed proof into the registry. A `known` row matches
the reviewed baseline or an indexed family. Check its `family` and
`target` if present. A `new` row might still specialize an existing
declaration. Check for equivalent definitions and hidden upstream matches.
Review new evidence for a link-only family separately.

Choose an active `new` or `known` row with a permissively licensed
selected source, no target and no indexed answer. Set `fingerprint` to
its full fingerprint or a unique prefix. Append any helper names after
the fingerprint to include earlier proofs from the same file as private
declarations.

```sh
GITHUB_TOKEN="$(gh auth token)" npm run promote -- "$fingerprint"
```

The command verifies the source and licence at the recorded revision,
then stages and checks the project. If AnTT refuses the proof, the
original project stays intact. On success review the source, cards,
[data/promoted.json](../data/promoted.json), index and notices. Refresh
the [counts](#harvest-counts) before committing.

Keep the source MIT licence text and applicable Apache notices. For
Apache sources review [data/apache-notices.json](../data/apache-notices.json)
and [NOTICE](../NOTICE). A null entry records a reviewed revision with
no root notice. Inspect each repository's own tree for fork-specific
additions and files with multiple licences. Tests check author lines and
the primary source on each registry card offline.

### Queue checks

Committed discoveries and proof digests are append-only. CI protects
the existing bytes of `data/queue.json` and `data/queue-proofs.json` and
rejects overrides of existing digests. It checks HEAD and, when available,
an earlier revision.

- Locally the earlier revision is the merge base with `origin/main`
  (or local `main`). If the merge base is HEAD, CI uses its first parent.
- Actions supplies the PR base or the previous tip for a push to main.
  A root commit or an all-zero previous tip has only the HEAD check.
- A file absent at the baseline has no prefix to protect. A missing
  nonzero commit fails the check. Use `git fetch --unshallow` for a
  shallow clone or `fetch-depth: 0` in Actions.

## Harvest counts

Run `npx tsx tools/numbers.mts` to recompute the counts. After a harvest
or review, rebuild the index as needed and run
`npx tsx tools/numbers.mts --refresh` to update
[data/harvest-summary.json](../data/harvest-summary.json). It takes the
scan details from `.cache/harvest-result.json` when present and otherwise
keeps the recorded scan. Retired fingerprints appear separately and
remain in the totals.

A committed queue row describes discovery. To answer a `new` family, add
a checked proof line with its fingerprint to [data/answers.json](../data/answers.json)
or promote the proof. Leave the queue unchanged. The log and summary count
the reviewed outcome in place of the original status. A promotion counts
as `registry`. Each family can have only one review. Search uses the
rebuilt index, so a queue addition alone doesn't create a result.

The [2026-12-21 summary](https://github.com/BackendCat/rattle-lemmas/blob/ea721251efc6b900022488c31038d74ede94690b/data/harvest-summary.json)
recorded 1,373 repositories seen, 16 pending and 292 families in the
[queue](https://github.com/BackendCat/rattle-lemmas/blob/ea721251efc6b900022488c31038d74ede94690b/data/queue.json).
The table counts those families. Several can use the same lemma.

| Outcome | Families | Breakdown |
| --- | ---: | --- |
| `tactic` | 99 | A checked proof line needs no lemma |
| `upstream` | 109 | 8 public matches, 86 applications, 15 hidden matches |
| `registry` | 47 | 29 promotions, 15 applications, 3 direct matches |
| `link-only` | 37 | Source references only |

## Evaluation

Run `npx tsx tools/eval.mts` to measure ranking. The evaluator
identifies declarations by file, line and name. Re-exports share that
identity. Separate declarations with identical statements count
separately. For a hidden target, the checked registry copy must identify
the original declaration and have the same fingerprint.

The following results use the index at `v0.1.0`.

- Of the original 123 targets, 122 had statement queries. The exact card
  ranked first for 87 and in the top five for 117. The remaining query
  used names and a fingerprint and missed the top five.
- [Second-owner queries](../data/holdout.json) use another owner's
  statement for a previously evaluated family. The exact card ranked
  first for 68 of 89 and in the top five for 87, with identical counts
  after ASCII conversion. The evaluator also reports results accepting
  the same public import.
- Replay uses statements already in the index. The top five included
  the supplying card for all 229 reviewed proof lines and promotions.
  For 222 the selected proof also matched the goal's fingerprint.
  A single card can supply several proofs.
