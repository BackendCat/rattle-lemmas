# Using a registry lemma in a Rattle crate

A crate takes registry lemmas the same way it takes any AnTT library: copy the
modules it needs into a small `antt_library` and pass that library to
`rattle_logic`. The proof then imports a lemma either into `default_tactic`,
for every goal, or as a hint for one goal.

The steps below were built end to end with the Rattle compiler at the
revision in [UPSTREAM](../UPSTREAM) (see [Verified](#verified)).

## Setup

Use Bash with a UTF-8 locale and Bazelisk installed as `bazel`. Set `UPSTREAM`
to a checkout of anthropics/rattle at the pinned revision with a built
compiler (`rattle/build/rattle`). Set `LEMMAS` to the absolute path of this
repository or the installed `node_modules/rattle-lemmas` directory. For an npm
install, read the pin from `$LEMMAS/UPSTREAM`. Skip `rattle-lemmas setup`.
Bazel supplies its own mounts here. In a standalone project that uses
`setup`, your own `std` and `native` mounts must point into the same
checkout you passed as `RATTLE_UPSTREAM`. Start in an empty directory.

```bash
cp "$UPSTREAM/rattle/.bazelversion" .
cat > MODULE.bazel <<END
bazel_dep(name = "rattle")
local_path_override(module_name = "rattle", path = "$UPSTREAM/rattle")
END

mkdir -p registry/src src proofs
cp "$LEMMAS/src/Slice.antt" registry/src/
cp "$LEMMAS/docs/Apache-2.0.txt" registry/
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

Bazel supplies the AnTT paths, so the mounts above need no editing. The
library name `rattle_lemmas` is the prefix of every import.

Copy each module you need and add a `pub mod` line for it to
`registry/src/Lib.antt`. Keep the copyright lines at the top of each copied
file. Their licence notices are in [NOTICE](../NOTICE) and
[MIT-notices.txt](MIT-notices.txt).

## Which modules can be copied

Modules that build only on the standard library load in a crate:
`Bool`, `Bytes`, `Elem`, `Lookup`, `Powers` and `Slice`. They do not import
each other, so any subset works.

The other modules (`Bits`, `Compare`, `Decimal`, `Endian`, `List`, `Nat`
and `Prelude`) also need `src/Vendor`. If you copy one of those modules,
copy that whole directory into `registry/src/`, add `pub mod Vendor` to
`registry/src/Lib.antt` and keep the Rattle notice. The vendored
`Ordering` is distinct from a generated crate's own type. The crate
builds below verified the six standard-only modules. For standalone
use or shared core types see [Registry imports](INDEX.md#registry-imports).

## The crate

A function whose `ensures` the default tactic cannot close on its own:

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

With the stock `proofs/Lib.antt` the build fails on that goal:

```text
goal returns, line 6 : ⟦result.now ≡ take count (drop start xs.now)⟧ ...
```

Asked with
`find.mts --statement '(a b : Nat) (xs : List A) -> drop a (take (a + b) xs) = take b (drop a xs)'`,
the registry returns upstream `native.List.drop-take` and its own
`drop_take_swap` from `Slice`. The example uses `drop_take_swap`.

## Option 1: a rule for every goal

```bash
cat > proofs/Lib.antt <<'END'
from Rattle.core.specs.Lemmas.Auto use auto
from rattle_lemmas.Slice use drop_take_swap

pub ruleset default_tactic = (auto, drop_take_swap)
END
bazel build //:windows
```

## Option 2: a hint for one goal

The goal's name comes from the crate's generated `needs` module:
`window-returns-goal` is the return goal of `window`.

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

A rule that does not fit the goal changes nothing. With `take_add` in place of
`drop_take_swap` the build fails with the same goal as before.

## Verified

Built with Bazel 9.3.1 and a compiler bootstrapped from the pinned revision,
using the plain `bazel build //:windows` shown above. Without flags the rules
take the compiler at `rattle/build/rattle` in the checkout. The same crate was
built six ways before the core definitions were bundled. The last row
records the missing dependency in that earlier layout.

| `proofs/Lib.antt`                       | Registry library        | Result |
|-----------------------------------------|-------------------------|--------|
| stock `auto`                            | `Slice`                 | fails on `window-returns` |
| ruleset with `drop_take_swap`           | `Slice`                 | builds |
| hint `grind drop_take_swap`             | `Slice`                 | builds |
| ruleset with `take_add`                 | `Slice`                 | fails on `window-returns` |
| ruleset with `drop_take_swap`           | six standard-only modules | builds |
| ruleset, plus `List`                    | six modules and `List`  | fails: `module Rattle: not found` |
