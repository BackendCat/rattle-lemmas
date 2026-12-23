# Changelog

Changes that users of the package can see. What a release may change is in
[Compatibility](docs/USING.md#compatibility).

## 0.1.1 -- unreleased

The first version for npm. 0.1.0 exists only as a tag on GitHub, so the changes
below that break it have no aliases for the old names.

### Added

- `rattle-lemmas show <id>` prints what it takes to use a lemma: the file to
  save, the project settings, the commands to run and the source.
- `find` reads a goal as the AnTT checker prints it, with its context, holes and
  free variables, or a whole declaration.
- `find` says how it read the query. `--as goal`, `--as name` and `--as uses`
  override that.
- `find` says how many more lemmas match a goal or carry a name as well as the
  last one shown, `equalMatchesNotShown` in the JSON.
- A search without results says why and, where it can, suggests a command that
  has some.
- Every public name of Rattle gets an answer. A name without a lemma in the index
  is said to be exported, with its module.
- A `notice` on a lemma says when its statement is shown as written inside its
  section, or why Rattle exports it and a standalone project cannot import it.
- A private Rattle lemma in the results names the import or proof to use instead.
- An import that needs module parameters is marked, and `show` prints a complete
  file for it.
- `--version`, and separate exit codes for nothing found (1), wrong input (2)
  and a command that could not run (3).
- `setup` prints the settings to merge into `antt-project.json`. `setup` and
  `show` find the package when an npm workspace installed it above the project.

### Changed

- `find` prints text. Use `--json` for JSON.
- `find` takes the query as plain words. The options `--statement`, `--names` and
  `--name` are gone.
- `setup` takes the path of the Rattle checkout as an argument instead of
  `RATTLE_UPSTREAM`, and `--generated <path>` replaces `RATTLE_CORE`.
- The JSON has new field names and values: `kind` instead of `home`, `checked`
  instead of `status`, `imports` instead of `import`, `rattleCommit` instead of
  `upstream`. The command line and the MCP server now return the same JSON.
- The MCP tool `show_lemma` replaces `lemma` and `how_to_import`. `find_lemma`
  takes one `query` and an optional `as`.
- An operator with a suffix, such as `<=±` or `\/₁`, is one word in an ASCII goal
  too.
- Library ids are the full AnTT names: `rattle_lemmas.Slice.drop_take_swap`
  instead of `slice.drop_take_swap`.
- A search by definitions lists lemmas that use all of them first. A qualified
  name such as `std.Option.get` also matches its re-exports.

### Removed

- 16 library lemmas that a Rattle import or a short tactic proof covers. Search
  for the private Rattle name to get the replacement.
- The library modules `Bool`, `Bytes`, `Compare` and `Prelude`. What remains of
  `Prelude` is in the other modules.
