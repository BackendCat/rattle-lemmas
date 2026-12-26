# Using rattle-lemmas

| You want to | Read |
| --- | --- |
| Find a lemma for a goal | [Search](#search) |
| Know what a result or a JSON field means | [Results](#results) |
| Connect an agent | [MCP](#mcp) |
| Use a lemma in an AnTT project | [Standalone AnTT](#standalone-antt) |
| Import from a module with parameters | [Parameterized imports](#parameterized-imports) |
| Prove a Rattle contract with a lemma | [Rattle with Bazel](#rattle-with-bazel) |
| Know what an upgrade can change | [Compatibility](#compatibility) |

## Search

Use Node 22 or newer. From a project with the package installed, try

```sh
npx rattle-lemmas find '(a b : Bool) -> a && b = true -> b = true'
npx rattle-lemmas find length-reverse
npx rattle-lemmas find length take
npx rattle-lemmas show native.List.length-reverse
```

Without an installation, add `-y` after `npx`.

### Write a query

`find` reads the query in one of three ways. The first line of the output says
which one it chose. `--as` overrides the choice.

| Query | Example | To force it |
| --- | --- | --- |
| A goal | `(a b : Bool) -> a && b = true -> b = true` | `--as goal` |
| A lemma name | `length-reverse` | `--as name` |
| Definitions that the statement uses | `length take` | `--as uses` |

- Paste a goal as the AnTT checker prints it. Include the types and premises
  when you know them.
- ASCII arrows, equality and the comparisons `<=` and `>=` work, with or without
  spaces. Put spaces around other operators, such as `+`, `*` and `<`. If a goal
  without them has no result, `find` adds them, searches again and says so in
  `message`.
- Quote a goal, so that the shell leaves its operators alone.
- A query can have 4096 UTF-16 code units and 64 nested brackets. A letter such as `a` takes one unit. Some mathematical symbols take two.

An exact [search phrase](PHRASES.md) counts as a name in automatic mode.
Use `--as uses` to search for its words as definitions instead.

### If nothing fits

- On a miss, `message` says why. A command that it suggests searches only your
  terms and has a result.
- For a goal with no result, try the definitions it uses.
- The name of a public declaration that is not in the index gets a `message`
  with the module that exports it.

### Search by definitions

Matches for all definitions come first. Partial matches can mention only one of
them. For a single qualified name add `--as uses`, because `find` reads it as a
lemma name.

- A qualified term such as `std.Option.get` means that definition, including
  known re-exports. Use `get` to search across modules.
- A local alias of a module, as in `M.map`, is left out when nothing matches with
  it. `message` says so.
- The search checks the statement shown by `show`, including names like
  `std.Nat.zero`. Use goal search for specialized examples or for operators with
  their operands.
- For several terms, `message` can flag words missing from both the resolved
  definitions and the displayed statements and examples. It skips numbers and
  operators. A successful search can include both results and this message.

### Use it in a script

Add `--json` to `find` or `show`. Output is the same in a pipe and a terminal.

| Exit code | Meaning |
| ---: | --- |
| 0 | Success |
| 1 | `find` found nothing |
| 2 | Wrong input, which includes an unknown id for `show` |
| 3 | The command could not run or could not write its output |

`--help` lists the commands, and `--version` prints the package version and the
Rattle revision.

## Results

### Kinds of results

| Kind | How to use it |
| --- | --- |
| `tactic` | Paste the complete example, including its imports. |
| `rattle` | Use the public Rattle import, even when it re-exports the definition. |
| `rattle-lemmas` | Copy a module or mount the library as described [below](#standalone-antt). |
| `rattle-private` | There is no public import. If present, `instead` gives the replacement id and imports. Run `show` on that id for examples. |
| `link-only` | Consult the sources. If the licence restricts reproduction, the statement is `null`. |

### How well a result matches

| `match` | Meaning |
| --- | --- |
| `same` | The goal text matches after normalization. |
| `similar` | The goal has a related structure. |
| `name` | It was a name search. |
| `uses` | The statement shares definitions with the query. |

Check the premises, argument order and definitions before you use a result. For
example, `native.List.length` and `std.List.length` use different natural
numbers. The selected example may specialize a more general statement.

### The JSON of `find`

| Field | Meaning |
| --- | --- |
| `version`, `rattleCommit` | The package, and the Rattle revision that it was checked with |
| `readAs` | How the query was read: `goal`, `name` or `uses` |
| `results` | Up to five results, best first. Empty on a miss |
| `message` | Advice on a miss, or a remark about the query |
| `equalMatchesNotShown` | How many other lemmas match as well as the last one shown. The text output says so after the results |

If `equalMatchesNotShown` is there, add types and premises to the goal to bring
the right lemma to the top.

### The JSON of a lemma

A result of `find` and the answer of `show` share these fields. Those in the
second half appear only when they apply.

| Field | Meaning |
| --- | --- |
| `id`, `name`, `kind` | What to pass to `show`, the short name and the [kind](#kinds-of-results) |
| `statement` | The type, or `null` when only links may be shown |
| `imports` | The import lines |
| `examples` | Complete files to paste: at most one in `find`, all of them in `show` |
| `checked` | Whether a library proof or an example adds evidence at this revision. Rattle proves its own public lemmas |
| `moduleParameters` | The import needs a module header. See [Parameterized imports](#parameterized-imports) |
| `notice` | What to know about the statement or the import first |
| `instead` | A replacement for a private lemma: `id`, `imports`, and `statement` when it is written differently |
| `related` | The id of a proof of a different goal |
| `evidence` | The hand-proved statement behind a [family id](#family-ids) |
| `renamedFrom` | The old name or id in your query |

Each result of `find` also has `match`, and `sources` if its statement is
`null`. When `instead` uses a more general declaration, its `statement` gives
the type of that import.

### What `show` adds

Pass the exact id to `show`. Inspect `project` before copying its settings.
The bundled lemmas require no axioms. Some upstream projects allow axioms.
Check the `axioms` field against the assumptions your own project permits.

| Field | Meaning |
| --- | --- |
| `project` | A block to merge into `antt-project.json` |
| `steps` | Shell commands, in order. Empty if there is nothing to import |
| `requires` | What the steps cannot provide |
| `uses` | The definitions in the statement |
| `sources` | Where the lemma is proved. `licence` is `null` if unknown |
| `exampleSources` | One entry per example, in the same order. `copiedFrom` identifies the original private declaration when present |
| `importFile` | A complete file for an import with module parameters |

To follow the answer:

1. Run the steps from the directory that contains `antt-project.json`. Paths are
   relative to it. Skip the `git` step if you already have that revision at
   `rattle/`. For another location, change the paths and the argument to
   `setup`.
2. For a fresh project, use the printed name and save one of the files shown.
3. Merge the settings from `show`. Review any project axioms.
4. Run `antt check src`.

The text output links the primary source. For a family, the selected witness
comes first when available. The JSON has all sources.

For public declarations, `uses` gives AnTT's resolved names for explicit
references, including names written through module aliases. Private helpers and
link-only evidence can include local spellings from the source.

For file and stream lemmas, `requires` explains the dependency on
`Rattle.std.types`. A Rattle crate with std supplies that module. For standalone
AnTT, setup extracts the needed SeekFrom type from the pinned std crate. Use the
project from `show` for these imports.

### Family ids

An id such as `family.167` stands for a statement that people proved by hand. If
a declaration covers it, the id resolves to that declaration, with its own id,
statement and imports. Use the declaration id to get all its examples. Otherwise
the result is `link-only`.

The `evidence` field describes the family:

| Field | Meaning |
| --- | --- |
| `id`, `statement`, `sources` | The family, the hand-proved statement and where it was found |
| `application` | Where available, a file that proves that statement with the declaration |
| `warning` | The premises or types differ |

Release checks exercise every import in a separate consumer.

## MCP

Start a stdio server with `npx -y rattle-lemmas mcp`. For clients using a JSON
configuration, add

```json
{
  "mcpServers": {
    "rattle-lemmas": {
      "command": "npx",
      "args": ["-y", "rattle-lemmas", "mcp"]
    }
  }
}
```

| Tool | Input | Output |
| --- | --- | --- |
| `find_lemma` | `{"query":"length take","as":"uses"}` | Same as `find --json`. Omit `as` for automatic interpretation. |
| `show_lemma` | `{"id":"native.List.take-length"}` | Same as `show --json`. |

A miss is an ordinary response with an empty `results` and a `message`. Wrong
input returns `isError`. The [limits of a query](#write-a-query) apply here too.

The [optional skill](../skill/SKILL.md) tells an agent when to search. It also
works with the CLI alone.

## Standalone AnTT

Three ways to use a lemma in a project that `antt` checks:

| Lemma | Way |
| --- | --- |
| A public Rattle import or a tactic | The project and steps that `show` prints |
| `Slice`, `Elem`, `Lookup`, `Powers`, `Cursor`, `Frames`, `Grid`, `Maps`, `Sorted` or `Writes` | [Copy one module](#copy-one-module) |
| Any other module of this library | [Use the package](#use-the-package) |

### Copy one module

In a project with `std`, `native` and the `nat` extension, copy
[Slice.antt](../src/Slice.antt) into `src/`. If the project is named `app`, put
these lines in `src/Lib.antt` before your declarations.

```antt
pub mod Slice
from app.Slice use drop_take_swap
```

Run `antt check src`.

The same approach works for `Elem`, `Lookup`, `Powers`, `Cursor`, `Frames`,
`Grid`, `Maps`, `Sorted` and `Writes`. For the other modules use the full
library with its bundled core definitions.

Keep the credits, [notice](../NOTICE), [Apache licence](Apache-2.0.txt) and
applicable [MIT notices](MIT-notices.txt).

### Use the package

Start in the project root. The commands need a new `rattle` directory.
If you already have a clean checkout at the revision in [UPSTREAM](../UPSTREAM),
skip the middle line and pass its path to `setup`. Stop on any error.

```sh
npm install rattle-lemmas@0.2.0
mkdir rattle && git init -q rattle && git -C rattle fetch --depth 1 --no-tags https://github.com/anthropics/rattle.git "$(node -p "require('node:fs').readFileSync(require.resolve('rattle-lemmas/package.json').replace(/package.json$/, 'UPSTREAM'), 'utf8').trim()")" && git -C rattle checkout -q FETCH_HEAD
npx rattle-lemmas setup rattle
```

Merge the printed mounts and extensions, preserving your project name and other
settings. Repeat setup after reinstalling. To build the checker from the same
revision, see the
[toolchain instructions](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md#pinned-checkout).

For example, this consumer checks after setup.

```antt
from rattle_lemmas.Slice use drop_take_swap
from native.List use drop, take
from Prim.Native.Nat use ℕ, ◌+◌
from std.List use List
from std.Path use ◌≡◌

window : {A : Type 0} → (a b : ℕ) → (xs : List A) → drop a (take (a + b) xs) ≡ take b (drop a xs)
window a b xs = drop_take_swap a b xs
```

Add the imports before existing declarations. Run `antt check src` in the
consuming project.

### Core definitions and generated projects

- `use rattle_lemmas.Vendor.Rattle`, before core imports, refers to the bundled
  definitions.
- `use rattle_lemmas.Vendor.RattleGenerated` opens the bundled Prelude.
- For Rattle specifications, `show` can instead give a `Rattle` mount prepared
  by setup. A raw specs directory lacks its project.

To share core types with an existing generated Rattle project:

1. Run `npx rattle-lemmas setup rattle --generated path/to/core/specs` with the
   directory containing the core specs project file.
2. Use the printed `.cache/generated` mount. Preserve the generated mounts and
   the `nat`, `char` and `string` extensions.
3. Repeat after changes to the library.

## Parameterized imports

If an import needs a module header, `find` lists its parameters. The JSON
commands and MCP tools then include `moduleParameters`. Only `show` and
`show_lemma` supply `importFile`, a complete `src/Lib.antt` for a project named
`Consumer`. Keep the supporting imports above the header and replace `Consumer`
with your project name.

Use the same module arguments for the lemma and the definitions in its
statement. For example, put this alias in `src/Lib.antt` in a project named
`Example` with `std` mounted. Change the module header if you use another
project name.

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
`from solver_examples.Casts {ℓ} {R = R} ⦃F = F⦄ use nat-sub`. The statement uses
operations opened from `F.field` as in the source module.

### Lemmas from an anonymous section

Such a lemma takes the parameters of the section first. Its statement can use
notation that the section opens from them, such as `*` from a ring.

When AnTT accepts the statement only inside the section, `find` and `show` print
it as written there with a `notice`. The import works as for any other lemma. A
`notice` on a private lemma says that Rattle exports it, and which modules a
standalone project lacks for the import.

## Rattle with Bazel

This example proves a slice contract using `drop_take_swap` from
[Slice.antt](../src/Slice.antt). You copy the module into a Bazel
`antt_library`, pass that library to `rattle_logic` and use the lemma in
`proofs/Lib.antt`. Choose either a rule for every goal or a hint for one goal.

### Setup

You need

- x86-64 Linux with AVX2, 16 GiB of memory and about 10 GB of disk for the
  build;
- GCC, network access and Bash with a UTF-8 locale;
- Bazelisk installed as `bazel`;
- a Rattle checkout at the revision in [UPSTREAM](../UPSTREAM) with the compiler
  already built.

If you don't have `rattle/build/rattle` yet, follow Rattle's
[build instructions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source).
Building the AnTT checker alone doesn't produce the compiler.

Start in the rattle-lemmas checkout after `npm ci`. Set `UPSTREAM` to the
absolute path of the Rattle checkout, one level above its `rattle/` directory.
These commands assume the
[default location](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md#pinned-checkout).

```bash
LEMMAS="$PWD"
UPSTREAM="$LEMMAS/.cache/rattle"
git -C "$UPSTREAM" rev-parse HEAD
cat "$LEMMAS/UPSTREAM"
test -x "$UPSTREAM/rattle/build/rattle"
```

Check that the two revisions match and the executable test succeeds.

For an installed package, set `LEMMAS` to the absolute path of
`node_modules/rattle-lemmas` and `UPSTREAM` to your built checkout. Bazel
supplies the mounts, so skip `rattle-lemmas setup`.

### Create the crate

In the same shell, change to an empty directory. The following files define the
local Rattle dependency, the proof library and the `windows` target.

```bash
cp "$UPSTREAM/rattle/.bazelversion" .
cat > MODULE.bazel <<END
bazel_dep(name = "rattle")
local_path_override(module_name = "rattle", path = "$UPSTREAM/rattle")
END

mkdir -p library/src src proofs
cp "$LEMMAS/src/Slice.antt" library/src/
cp "$LEMMAS/docs/Apache-2.0.txt" "$LEMMAS/NOTICE" library/
echo 'pub mod Slice' > library/src/Lib.antt
cat > library/antt-project.json <<'END'
{
  "name": "rattle_lemmas",
  "mounts": {"std": "../antt/lib", "native": "../antt/lib/native"},
  "native-extensions": ["nat"]
}
END
cat > library/BUILD.bazel <<'END'
load("@rattle//bazel:antt.bzl", "antt_library")
antt_library(name = "lemmas")
END
cat > BUILD.bazel <<'END'
load("@rattle//bazel:proofs.bzl", "rattle_logic")
load("@rattle//bazel:rules.bzl", "rattle_library")
rattle_logic(name = "logic", libraries = {"//library:lemmas": "rattle_lemmas"})
rattle_library(name = "windows", logic = ":logic")
END
```

The name `rattle_lemmas` in the project file and the `libraries` mapping becomes
the prefix of the AnTT import. Leave the two relative mounts as shown. Bazel
creates those paths during the build.

### The slice contract

The function returns a window of `count` elements starting at `start`. Its
postcondition describes the window by dropping the prefix first.

```bash
cat > src/lib.rt <<'END'
#[total]
pub fn window(xs: &[u8], start: usize, count: usize) -> &[u8]
    requires { start + count ≤ length xs.now }
    ensures { result.now ≡ take count (drop start xs.now) }
{
    &xs[start..start + count]
}
END
```

The slice specification takes the first `start + count` elements, then drops
`start`. The return goal needs an equality between those two ways of slicing the
list. With only the stock `auto` tactic, the build stops at that goal.

```text
goal returns, line 6 : ⟦result.now ≡ take count (drop start xs.now)⟧ ...
```

Find the lemma using the goal.

```sh
npx -y rattle-lemmas find '(a b : Nat) (xs : List A) -> drop a (take (a + b) xs) = take b (drop a xs)'
```

The results include `native.List.drop-take` from Rattle and
`rattle_lemmas.Slice.drop_take_swap` from this library. Both options below use
the latter. Each replaces the entire `proofs/Lib.antt` file.

### Use a rule for every goal

Add `drop_take_swap` to the rules available to `default_tactic`.

```bash
cat > proofs/Lib.antt <<'END'
from Rattle.core.specs.Lemmas.Auto use auto
from rattle_lemmas.Slice use drop_take_swap

pub ruleset default_tactic = (auto, drop_take_swap)
END
bazel build //:windows
```

### Give a hint for one goal

Keep `auto` as the default. The generated `Rattle.windows.crate.needs` module
names the return goal of `window` as `window-returns-goal`. Only its proof uses
`drop_take_swap`.

```bash
cat > proofs/Lib.antt <<'END'
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
from Rattle.windows.crate.needs use window-returns-goal
from rattle_lemmas.Slice use drop_take_swap

pub window-returns {𝓁} : window-returns-goal {𝓁}
window-returns known = grind drop_take_swap
END
bazel build //:windows
```

The Bazel example was tested with Bazel 9.3.1 and Rattle `3237c14` on
2026-12-21. Both the rule and the hint built. The stock tactic alone failed on
`window-returns`.

## Compatibility

What a release can change, as long as the version is 0.x:

| Part | Promise |
| --- | --- |
| Patch release | Never breaks the interface. |
| Names | A name keeps its statement. A different statement gets a new name. A minor release can retire a name only after it has been an alias for at least one minor release. Look for `renamedFrom` when using an old name or id. |
| Tactic ids | An id stays reserved for its original statement, even when a review temporarily hides the proof from search. |
| JSON | Fields may be added. Ignore the ones you do not know. |
| Search | The order of results may improve. |

Not covered by the promise:

- Rattle's own declaration ids, which can change with the Rattle revision;
- evidence ids (`family.*`, `harvest.*` and `adapted.*`), which refer to snapshots;
- the files under `data/index/`, which are internal.

A module you copied stays unchanged. npm installs the version you choose. Use an
exact version and keep your lockfile to reproduce that choice.
