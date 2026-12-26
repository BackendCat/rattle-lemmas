# Changelog

Changes that users of the package can see. What a release may change is in
[Compatibility](docs/USING.md#compatibility).

## 0.2.1 -- 2026-12-26

- A command that cannot write its output now says so and ends with status 3.
  0.2.0 could end with 0 and leave an empty or cut file.
- The checkout lines that `show` prints stop if `rattle` already exists.
  Those of 0.2.0 could switch a checkout of your own to another commit.

## 0.2.0 -- 2026-12-26

- Added 100 checked imports for byte conversions, arithmetic, lists, writes,
  loops, tables, parser offsets, sorted keys and point updates to maps.
- Added exact phrase lookup in automatic mode for those imports. See
  [the list of phrases](docs/PHRASES.md). An exact match now reads as a
  name. Use `--as uses` for the old search by definitions.
- Kept the 0.1.1 imports and module paths. Results and ranks can change.
- Kept function types together when reading a pasted hypothesis.
- Read the original goal when AnTT displays both it and its computed form.
- Point out a pasted zero-width space (U+200B) on standard error after
  a failed text search. This leaves JSON and exit codes unchanged.
- Added source notes and pinned evidence under `adapted.*`. The search
  index still distinguishes checked imports from source links.
- Exported Frames and SharedWrites from the Git checkout for Bazel users.

## 0.1.1 -- 2026-12-23

The first version for npm. 0.1.0 exists only as a tag on GitHub, so the changes
below that break it have no aliases for the old names.

### Added

- `rattle-lemmas show <id>` prints what it takes to use a lemma: the file to
  save, the project settings, the commands to run and the source.
- `find` reads a goal as the AnTT checker prints it, with its context, holes and
  free variables, or a whole declaration.
- `find` says how it read the query. `--as goal`, `--as name` and `--as uses`
  override that.
- Goals work without spaces around operators, as in `n+0=n`. `message` shows
  how such a goal was read.
- `find` says how many more lemmas match a goal or carry a name as well as the
  last one shown, `equalMatchesNotShown` in the JSON.
- A search without results says why and, where it can, suggests a command that
  has some.
- Every public name of Rattle gets an answer. A name without a lemma in the
  index is said to be exported, with its module.
- A `notice` on a lemma says when its statement is shown as written inside its
  section, or why Rattle exports it and a standalone project cannot import it.
- A private Rattle lemma in the results names the import or proof to use
  instead.
- An import that needs module parameters is marked, and `show` prints a complete
  file for it.
- `--version`, and separate exit codes for nothing found (1), wrong input (2)
  and a command that could not run (3).
- `setup` prints the settings to merge into `antt-project.json`. `setup` and
  `show` find the package when an npm workspace installed it above the project.

### Changed

- `find` prints text. Use `--json` for JSON, which is now always an object with
  the lemmas in `results`. 0.1.0 printed an array when it found something.
- `find` takes the query as plain words. The options `--statement`, `--names`
  and `--name` are gone.
- `setup` takes the path of the Rattle checkout as an argument instead of
  `RATTLE_UPSTREAM`, and `--generated <path>` replaces `RATTLE_CORE`.
- The JSON has new field names and values: `kind` instead of `home`, `checked`
  instead of `status`, `imports` instead of `import`, `rattleCommit` instead of
  `upstream`. `match` is `same`, `similar`, `name` or `uses`. The fields
  `score`, `mount` and `also_proved_by` are gone. The command line and the MCP
  server now return the same JSON.
- A search without results exits with 1 instead of 0, and wrong input with 2
  instead of 1.
- The MCP tool `show_lemma` replaces `lemma` and `how_to_import`. `find_lemma`
  takes one `query` and an optional `as`.
- An operator with a suffix, such as `<=±` or `\/₁`, is one word in an ASCII
  goal too.
- Library ids are the full AnTT names: `rattle_lemmas.Slice.drop_take_swap`
  instead of `slice.drop_take_swap`.
- 25 library lemmas have a new name or module. See [New names](#new-names).
- A search by definitions lists lemmas that use all of them first. A qualified
  name such as `std.Option.get` also matches its re-exports.

### Removed

- 16 library lemmas that a Rattle import, a short tactic proof or another
  library lemma covers. Search for the private Rattle name to get the
  replacement.
- `Lookup.get_elem?-append-singleton` and `Decimal.length-digits_within`, with
  the module `Decimal`. No source that permits copying has a proof of them, so
  the index only links to the proofs.
- The library modules `Bool`, `Bytes`, `Compare` and `Prelude`. What remains of
  `Prelude` is in the other modules.

### New names

The names are below `rattle_lemmas`. The statements are the same. An import of
an old name has to be changed.

| 0.1.0 | 0.1.1 |
| --- | --- |
| `Bits.fewer_zeros` | `Bits.mod-two-pow_of_le` |
| `Elem.after_set` | `Elem.drop-suc-set` |
| `Elem.alike` | `Elem.ext_get_or_zero` |
| `Elem.at_dropped` | `Elem.get_elem?-drop` |
| `Elem.at_map` | `Elem.get_elem?-map` |
| `Elem.in_second` | `Elem.get_elem?-append_right` |
| `Elem.last_of` | `Elem.get_elem?-append-last` |
| `Elem.same_lists` | `Elem.ext_get_elem?_of_length` |
| `Endian.joined_again` | `Endian.of_little_endian-little_endian` |
| `List.extend_prefix` | `List.take-append-drop-take` |
| `List.four_more` | `List.append-four` |
| `List.from_the_end` | `List.nil-or-snoc` |
| `List.front_of_front` | `List.take-take_of_le` |
| `List.get_or_at` | `List.get_or-of-get_elem?` |
| `List.win-take` | `List.take-drop-take` |
| `Nat.shifted-back` | `Nat.div-mod-unique-scaled` |
| `Prelude.drop-at` | `List.drop-at` |
| `Prelude.drop-off` | `List.drop-off` |
| `Prelude.encode_all_append` | `List.encode_all_append` |
| `Prelude.get_map` | `List.get_elem?-of-map` |
| `Prelude.le_replicate0` | `Endian.of_little_endian-zeros` |
| `Prelude.le_zeros` | `Endian.of_little_endian-append-zeros` |
| `Prelude.little_endian-length` | `Endian.little_endian-length` |
| `Prelude.pop_split` | `List.eq-take-append-last` |
| `Slice.take_add` | `Slice.take-append-take-drop` |
