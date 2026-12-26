# Guarantees

## Promises

### Find a candidate

| Promise | Held by | Where |
| --- | --- | --- |
| Either [listed phrase](PHRASES.md) puts the named import first in automatic mode. | tests | `all adaptation phrases select their import, and explicit modes still win` in `scripts/index/registry.test.mts` |
| A pasted goal can retain a hypothesis about every input to a function. | tests | `a function hypothesis stays a single premise in a pasted goal` in `cli/query/plan.test.mts` |
| An unknown command or invalid id gives a usage error. | tests | `checkCommandLine` in `scripts/release/pack-test.mts` |

### Use a result

| Promise | Held by | Where |
| --- | --- | --- |
| A one-item list whose first read gives `a` is exactly `[ a ]`. | proof | `Frames.just_one` |
| Equal suffixes of one list identify the same offset if both offsets are at most its length. | proof | `Cursor.unique_offset` |
| Two natural numbers below `256 ^ width` with the same little-endian encoding of that width are equal. | proof | `Bytes.one-number` |

The [list](PHRASES.md) gives the conditions for the new imports. Use
`show` for the full statement. In particular, at width one both 0 and
256 encode as a zero byte. The bound matters.

## Together

| Promise | Held by | Where |
| --- | --- | --- |
| The archive carries the same library sources as the checkout and they check together with the pinned dependencies. | tests | `checkShippedFiles` and `checkStandaloneSources` in `scripts/release/pack-test.mts` |
| The installed program runs the example searches in the guide. | tests | `checkPrintedDirections` in `scripts/release/pack-test.mts` |

## What we rely on

The bundled library checks without holes or axioms. The index also
describes other projects. Upstream `reals_classical` allows excluded
middle and choice, and `solver_examples` allows excluded middle. Read
`project` in `show --json` before using a result from another project.

- The [pinned Rattle revision](../UPSTREAM) supplies AnTT, its kernel,
  native arithmetic and the standard library. A bug there can invalidate
  a result. A different revision can change a name or a definition.
- Node 22 or newer reads the local index. A damaged or mixed installation
  can give wrong results. Reinstall the locked version before relying on it.
- Source links need the cited repositories and commits to remain available.

## What we do not promise

- Search can miss an existing lemma. A match can use a different type or
  require extra premises. Try one operation at a time, compare definitions
  and run `antt check src` in the project that uses the answer.
- A proof about lists or pointwise updates says nothing about how a parser,
  file or map implementation produces those lists or values. Prove that
  connection in the caller.
- A private declaration or a source link need not be importable. Check the
  [result kind](USING.md#kinds-of-results) and its licence before reuse.
- Rankings can change. Keep ids and [pin the version](USING.md#compatibility)
  when you need repeatable results.
