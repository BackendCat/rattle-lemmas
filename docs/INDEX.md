# M1 index

Use Node 22 or newer with npm. In a fresh clone run `npm ci`. The builder
reads the local checkout pinned in `UPSTREAM`. It defaults to
`~/Develop/workbench/rattle-compat-spike/upstream`. Set `RATTLE_UPSTREAM`
to another clean checkout at the same commit if needed. Keep symlinks intact.

```sh
npx tsx tools/build-index.mts
npx tsc --noEmit
npm test
```

The builder writes an array of cards to `index/lemmas.json` and tables to
`index/LEMMAS.md`. It uses declaration signatures with equations and a
syntactic test of the conclusion, adapted from the demand scan. This can
miss unfamiliar predicates or include data definitions. The fingerprint
uses normalized binders and names from local definitions and explicit
imports. Aliases and re-exports can give a definition more than one spelling.

## Imports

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
  The module and path fields always identify the original declaration.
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
texts. Unknown and custom licences stay link only. No proofs are stored.
