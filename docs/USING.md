# Using rattle-lemmas

[Search](#search) | [Results](#results) | [MCP](#mcp) |
[Standalone AnTT](#standalone-antt) | [Rattle with Bazel](#rattle-with-bazel) |
[Compatibility](#compatibility)

## Search

Use Node 22 or newer. From a project with the package installed, try

```sh
npx rattle-lemmas find '(a b : Bool) -> a && b = true -> b = true'
npx rattle-lemmas find length-reverse
npx rattle-lemmas find length take
npx rattle-lemmas show native.List.length-reverse
```

Paste a goal as the AnTT checker prints it.
Include the types and premises when you know them. Quote shell operators.
ASCII arrows and equality work. The first line of output tells you how
`find` read the query. Use `--as goal`, `--as name` or `--as uses` to
override that choice. The name of a public declaration that is not in the index
gets a `message` with the module that exports it. On a miss, a suggested command searches only your terms and has a result.
For a goal with no result, try the definitions it
uses. Matches for all definitions come first. Partial matches can mention
only one of them. A qualified term
such as `std.Option.get` means that definition, including known re-exports.
Use `get` to search across modules. Definition search checks the statement
shown by `show`, including names like `std.Nat.zero`. Use goal search for
specialized examples or for operators with their operands. For several
terms, `message` can flag words missing from both resolved definitions
and the displayed statements and examples. It skips numbers and operators.
A successful search can include both results and this message.

Use `--json` with `find` or `show` in scripts. Output is the same in a pipe
and a terminal. Exit 0 means success, 1 means nothing found, 2 means
wrong input and 3 means the command could not run. Use `--help` for the
command list and `--version` for the package and Rattle revision.

## Results

Both JSON commands include the package `version` and the `rattleCommit` that
it was checked with. Search returns `readAs` and up to five `results` in order. A miss
has an empty array and a `message`. If other lemmas match as well as the fifth
result, `equalMatchesNotShown` counts them, and the text output says so after
the results. Add types and premises to the goal to bring the right one to the
top. Each result gives its `id`, `name`,
`kind`, `statement`, `match`, `checked`, `imports` and `examples`.

| Kind | How to use it |
| --- | --- |
| `tactic` | Paste the complete example, including its imports. |
| `rattle` | Use the public Rattle import, even when it re-exports the definition. |
| `rattle-lemmas` | Copy a module or mount the library as described below. |
| `rattle-private` | There is no public import. If present, `instead` gives the replacement id and imports. Run `show` on that id for examples. |
| `link-only` | Consult the sources. If the licence restricts reproduction, the statement is `null`. |

A family id such as `family.167` resolves to the declaration, with its own
id, statement and imports. The separate `evidence` field gives the family
id, the hand-proved statement and sources. Where available, `application`
checks that statement with the declaration. A `warning` flags different
premises or types. A `related` id links to a proof of a different goal.
Use the declaration id for all its examples. When `instead` uses a more
general declaration, its `statement` gives the type of that import.

Release checks exercise every import in a separate consumer. `checked`
records additional evidence from a library proof or an example at this
revision. Rattle proves its own public lemmas.

A `match` of `same` means the goal text matches after normalization,
`similar` indicates a related structure, `name` is a name search and
`uses` indicates shared definitions. Check the premises, argument order
and definitions. For example, `native.List.length` and `std.List.length`
use different natural numbers. The selected example may specialize a
more general statement.

Pass the exact id to `show`. It returns the lemma, all examples,
`uses` (definitions in the statement), `sources`, a `project` block to merge into
`antt-project.json` and ordered `steps`. Run the steps from the directory
containing that file. Paths are relative to it. For a fresh project, use
the printed name and save one of the files shown. Merge the settings
from `show` and run `antt check src`. Skip the clone if you
already have that revision at `rattle/`. For another location, change
the paths and the argument to `setup`. Review any project axioms.

For public declarations, `uses` gives AnTT's resolved names for explicit
references, including names written through module aliases. Private helpers
and link-only evidence can include local spellings from the source.

Text shows the primary source. For a family, the selected witness comes
first when available. JSON includes all sources and an
`exampleSources` entry per example in order. Its `copiedFrom` identifies
the original private declaration when present. A source's `licence` is
`null` if unknown.

For file and stream lemmas, `requires` explains the dependency on
`Rattle.std.types`. A Rattle crate with std supplies that module. For
standalone AnTT, setup extracts the needed SeekFrom type from the pinned
std crate. Use the project from `show` for these imports.

## MCP

Start a stdio server with `npx -y rattle-lemmas mcp`. For clients using
a JSON configuration, add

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

A miss is an ordinary response. Wrong input returns `isError`.
The query limit is 4096 characters and 64 nested brackets.
The [optional skill](../skill/SKILL.md) also works with the CLI alone.

## Standalone AnTT

### Copy one module

In a project with `std`, `native` and the `nat` extension, copy
[Slice.antt](../src/Slice.antt) into `src/`. If the project is named
`app`, put these lines in `src/Lib.antt` before your declarations.

```antt
pub mod Slice
from app.Slice use drop_take_swap
```

Run `antt check src`. The same approach works for `Elem`, `Lookup` and
`Powers`. Keep the credits, [notice](../NOTICE), [Apache licence](Apache-2.0.txt)
and applicable [MIT notices](MIT-notices.txt). These modules need no
package mount or setup. For `Bits`, `Decimal`, `Endian`, `List` and `Nat`
use the full library with its bundled core definitions.

### Use the package

Start in the project root. With Git supporting `clone --revision`, run

```sh
npm install rattle-lemmas@0.1.1
git clone --depth 1 --revision "$(node -p "require('node:fs').readFileSync(require.resolve('rattle-lemmas/package.json').replace(/package.json$/, 'UPSTREAM'), 'utf8').trim()")" --no-tags https://github.com/anthropics/rattle.git rattle
npx rattle-lemmas setup rattle
```

Merge the printed mounts and extensions, preserving your project name
and other settings. Repeat setup after reinstalling. To build the checker
from the same revision, see the [toolchain instructions](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md#pinned-checkout).
For a proof using only a public Rattle import or a tactic, use the
smaller project and steps returned by `show`.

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

Add the imports before existing declarations. Run `antt check src` in
the consuming project.

### Core definitions and generated projects

Use `use rattle_lemmas.Vendor.Rattle` before core imports to refer to the
bundled definitions. `use rattle_lemmas.Vendor.RattleGenerated` opens the
bundled Prelude. For Rattle specifications, `show` can instead give a
`Rattle` mount prepared by setup. A raw specs directory lacks its project.

When sharing core types with an existing generated Rattle project, run
`npx rattle-lemmas setup rattle --generated path/to/core/specs` with the
directory containing the core specs project file. Use the printed
`.cache/generated` mount. Preserve the generated mounts and the
`nat`, `char` and `string` extensions. Repeat after changes to the library.

## Parameterized imports

If an import needs a module header, `find` lists its parameters.
In that case both JSON commands and MCP tools include `moduleParameters`.
Only `show` and `show_lemma` supply `importFile`, a complete `src/Lib.antt`
for a project named `Consumer`. Keep the supporting imports above the header and replace
`Consumer` with your project name.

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

A lemma from an anonymous section takes the parameters of the section first.
Its statement can use notation that the section opens from them, such as `*`
from a ring. When AnTT accepts the statement only inside the section, `find`
and `show` print it as written there with a `notice`. The import works
as for any other lemma. A `notice` on a private lemma says that Rattle exports
it, and which modules a standalone project lacks for the import.

## Rattle with Bazel

This example proves a slice contract using `drop_take_swap` from
[Slice.antt](../src/Slice.antt). You'll copy the module into a Bazel
`antt_library`, pass that library to `rattle_logic` and use the lemma
in `proofs/Lib.antt`. Choose either a rule for every goal or a hint for
one goal.

### Setup

Use x86-64 Linux with AVX2, GCC, network access, Bash with a UTF-8
locale and Bazelisk installed as `bazel`. Allow 16 GiB of memory and
about 10 GB of disk for the build. You need a Rattle checkout at the
revision in [UPSTREAM](../UPSTREAM)
with the compiler already built. Follow Rattle's
[build instructions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source)
if you don't have `rattle/build/rattle` yet. Building the AnTT checker
alone doesn't produce the compiler.

Start in the rattle-lemmas checkout after `npm ci`. Set `UPSTREAM` to
the absolute path of the Rattle checkout, one level above its `rattle/`
directory. These commands assume the [default location](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md#pinned-checkout).

```bash
LEMMAS="$PWD"
UPSTREAM="$LEMMAS/.cache/rattle"
git -C "$UPSTREAM" rev-parse HEAD
cat "$LEMMAS/UPSTREAM"
test -x "$UPSTREAM/rattle/build/rattle"
```

Check that the two revisions match and the executable test succeeds. For
an installed package, set `LEMMAS` to the absolute path of
`node_modules/rattle-lemmas` and `UPSTREAM` to your built checkout.
Bazel supplies the mounts, so skip `rattle-lemmas setup`.

### Create the crate

In the same shell, change to an empty directory. The following files
define the local Rattle dependency, the proof library and the `windows`
target.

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

The name `rattle_lemmas` in the project file and the `libraries` mapping
becomes the prefix of the AnTT import. Leave the two relative mounts as
shown. Bazel creates those paths during the build.

### The slice contract

The function returns a window of `count` elements starting at `start`.
Its postcondition describes the window by dropping the prefix first.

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

The slice specification takes the first `start + count` elements, then
drops `start`. The return goal needs an equality between those two ways
of slicing the list. With only the stock `auto` tactic, the build stops at
that goal.

```text
goal returns, line 6 : ⟦result.now ≡ take count (drop start xs.now)⟧ ...
```

Find the lemma using the goal.

```sh
npx -y rattle-lemmas find '(a b : Nat) (xs : List A) -> drop a (take (a + b) xs) = take b (drop a xs)'
```

The results include `native.List.drop-take` from Rattle and
`rattle_lemmas.Slice.drop_take_swap` from this library. Both options below
use the latter. Each replaces the entire `proofs/Lib.antt` file.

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

Keep `auto` as the default. The generated `Rattle.windows.crate.needs`
module names the return goal of `window` as `window-returns-goal`.
Only its proof uses `drop_take_swap`.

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
2026-12-21. Both the rule and the hint built. The stock tactic alone
failed on `window-returns`.

## Compatibility

In 0.x a patch release never breaks the interface. A minor release can
retire a name only after it has been an alias for at least one minor
release. Look for `renamedFrom` when using an old name or id. A name keeps
its statement. A different statement gets a new name.

Fields may be added. Ignore the ones you do not know. The order of
results may improve. A tactic id stays reserved for its original statement,
even when a review temporarily hides the proof from search. Rattle's own
declaration ids can change with the Rattle revision. Evidence ids
(`family.*` and `harvest.*`) refer to snapshots and are outside the
compatibility promise. The files under `data/index/` are internal.

A module you copied stays unchanged. npm installs the version you choose.
Use an exact version and keep your lockfile to reproduce that choice.
