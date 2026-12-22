# Using a registry lemma in a Rattle crate

This example proves a slice contract using `drop_take_swap` from
[Slice.antt](../src/Slice.antt). You'll copy the module into a Bazel
`antt_library`, pass that library to `rattle_logic` and use the lemma
in `proofs/Lib.antt`. Choose either a rule for every goal or a hint for
one goal.

## Setup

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
directory. These commands assume the [default location](INDEX.md#pinned-checkout).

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

## Create the crate

In the same shell, change to an empty directory. The following files
define the local Rattle dependency, the proof library and the `windows`
target.

```bash
cp "$UPSTREAM/rattle/.bazelversion" .
cat > MODULE.bazel <<END
bazel_dep(name = "rattle")
local_path_override(module_name = "rattle", path = "$UPSTREAM/rattle")
END

mkdir -p registry/src src proofs
cp "$LEMMAS/src/Slice.antt" registry/src/
cp "$LEMMAS/docs/Apache-2.0.txt" "$LEMMAS/NOTICE" registry/
echo 'pub mod Slice' > registry/src/Lib.antt
cat > registry/antt-project.json <<'END'
{
  "name": "rattle_lemmas",
  "mounts": {"std": "../antt/lib", "native": "../antt/lib/native"},
  "native-extensions": ["nat"]
}
END
cat > registry/BUILD.bazel <<'END'
load("@rattle//bazel:antt.bzl", "antt_library")
antt_library(name = "lemmas")
END
cat > BUILD.bazel <<'END'
load("@rattle//bazel:proofs.bzl", "rattle_logic")
load("@rattle//bazel:rules.bzl", "rattle_library")
rattle_logic(name = "logic", libraries = {"//registry:lemmas": "rattle_lemmas"})
rattle_library(name = "windows", logic = ":logic")
END
```

The name `rattle_lemmas` in the project file and the `libraries` mapping
becomes the prefix of the AnTT import. Leave the two relative mounts as
shown. Bazel creates those paths during the build.

## The slice contract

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

If you have a source checkout, run this search in a subshell so you
stay in the crate directory. With a local npm install, use the same
`--statement` argument with `"$LEMMAS/../.bin/rattle-lemmas" find`.

```bash
(cd "$LEMMAS" && npx tsx tools/find.mts --statement '(a b : Nat) (xs : List A) -> drop a (take (a + b) xs) = take b (drop a xs)')
```

The results include `native.List.drop-take` from Rattle and
`slice.drop_take_swap` from the registry. The two options below use
the registry import. Each replaces the entire `proofs/Lib.antt` file.

## Option 1 — a rule for every goal

Add `drop_take_swap` to the rules available to `default_tactic`.

```bash
cat > proofs/Lib.antt <<'END'
from Rattle.core.specs.Lemmas.Auto use auto
from rattle_lemmas.Slice use drop_take_swap

pub ruleset default_tactic = (auto, drop_take_swap)
END
bazel build //:windows
```

## Option 2 — a hint for one goal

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

## Which modules can be copied

The six modules checked in a crate use only the standard library.
You can copy any subset of `Bool`, `Bytes`, `Elem`, `Lookup`, `Powers` and
`Slice` into `registry/src/`. Add one `pub mod` line per module to
`registry/src/Lib.antt`. Keep the source credits and the applicable
[notices](../NOTICE) and [MIT notices](MIT-notices.txt).

`Bits`, `Compare`, `Decimal`, `Endian`, `List`, `Nat` and `Prelude` also need
the core definitions in [src/Vendor](../src/Vendor). If you try one of
these in a crate, copy that directory into `registry/src/`, add
`pub mod Vendor` and keep the Rattle notice. The bundled `Ordering`
is a distinct type from the one in a generated crate. See
[registry imports](INDEX.md#registry-imports) for standalone use and
for projects that need to share core types.

## Verified

The table records builds on 2026-12-21 with Bazel 9.3.1, the compiler
bootstrapped at `3237c14` and `bazel build //:windows` without extra flags.
The last row used a copy of `List` without the core definitions now in
`src/Vendor`. It shows the missing dependency in that layout.

| `proofs/Lib.antt`                       | Registry library        | Result |
|-----------------------------------------|-------------------------|--------|
| stock `auto`                            | `Slice`                 | fails on `window-returns` |
| ruleset with `drop_take_swap`           | `Slice`                 | builds |
| hint `grind drop_take_swap`             | `Slice`                 | builds |
| ruleset with `take_add`                 | `Slice`                 | fails on `window-returns` |
| ruleset with `drop_take_swap`           | six standard-only modules | builds |
| ruleset, plus `List`                    | six modules and `List`  | fails: `module Rattle: not found` |
