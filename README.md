![rattle-lemmas: find lemmas that are already proved](https://raw.githubusercontent.com/BackendCat/rattle-lemmas/main/docs/banner.png)

# rattle-lemmas

[![CI](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml/badge.svg)](https://github.com/BackendCat/rattle-lemmas/actions/workflows/ci.yml)
[![License: MIT AND Apache-2.0](https://img.shields.io/badge/license-MIT%20AND%20Apache--2.0-blue.svg)](#licence-and-provenance)
[![Node >= 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](package.json)
[![MCP server](https://img.shields.io/badge/MCP-server-8A2BE2.svg)](#for-agents)

Find Rattle lemmas that are already proved. Search by goal or name and get
an import or proof to try. A match is a candidate. It can need assumptions
that your goal lacks. The command line and MCP server search the same
local index and do not check your project.

4,162 lemmas to import from Rattle, 152 in this library and 216 checked example proofs.

## Try a search

Your proof is stuck on a goal. Ask for it as you would write it, with Node 22 or newer:

<!-- script -->
```sh
npx -y rattle-lemmas find '(a b : Bool) -> a && b = true -> b = true'
```

The first of five results is a proof to try:

<!-- output -->
```text
Read as a goal. 5 results.

tactic.and-right   tactic, checked

from std.Bool use ◌&&◌, Bool, true
from std.Path use ◌≡◌

and-right : (a b : Bool) → a && b ≡ true → b ≡ true
and-right a b hyp2 = grind

...
```

You can also search by a name, by words, or look at one lemma:

```sh
npx -y rattle-lemmas find drop_take_swap
npx -y rattle-lemmas find length reverse
npx -y rattle-lemmas show rattle_lemmas.Slice.drop_take_swap
```

To search from `antt check --goals src`, copy one message from the goal
header through the line marked `⊢`. Keep the hypotheses. Save it
as `goal.txt`. In Bash, run the following command.

```bash
npx -y rattle-lemmas find "$(cat goal.txt)"
```

A successful search means there are candidates. If none fits, try two
names from the goal, such as `length take`.

The installed version determines the results. For repeatable searches,
[install the package](docs/USING.md#use-the-package) and keep the lockfile.
Use a fresh directory for the checkout commands from `show`. Version 0.2.0 can
switch an existing `rattle` checkout to a different commit.
If you save output, check the file before using it. Version 0.2.0 can
exit successfully even when the disk is full.

Compare the premises and definitions with your goal. For an import, pass the id
to `show` for project settings and sources. Run `antt check src` in your project.

[Copy one module or set up a project](docs/USING.md#standalone-antt) |
[Use a Rattle crate](docs/USING.md#rattle-with-bazel) |
[Read the JSON](docs/USING.md#results)

If a pasted search finds nothing, check standard error. `find` points out
a zero-width space (U+200B) in the query. It leaves the query as typed.
The hint is off with `--json`.

### Search by phrase

Try `npx -y rattle-lemmas find 'parse one item exactly'` or
`npx -y rattle-lemmas find 'little endian injective'`. An exact phrase
selects the lemma by name. Capital letters and repeated spaces do not
matter. Use `--as uses` to search by definitions even when the words match a phrase.

Browse the [phrases by module](docs/PHRASES.md). They are also in the
`-- Search` comments beside the proofs. For other wording, paste your
goal or try the names of the functions in it.

## For agents

```sh
claude mcp add rattle-lemmas -- npx -y rattle-lemmas mcp
```

Call `find_lemma` with `{"query":"length reverse"}`, then `show_lemma`
with the `id` of a result. MCP lets an agent run these searches locally. See the [client configuration](docs/USING.md#mcp)
and [skill](skill/SKILL.md).

## Help improve the library

[Report a missing lemma or a wrong result](https://github.com/BackendCat/rattle-lemmas/issues/new/choose).

[Architecture](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/architecture/overview.md) |
[Maintenance and releases](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md) |
[Search evaluation](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md#evaluation) |
[Compatibility](docs/USING.md#compatibility)

## Repository layout

- [cli/](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/cli/README.md) is the program: the command, the MCP server and the search.
- [src/](src/Lib.antt) is the lemma library, in AnTT.
- [data/](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/data/README.md) holds the reviewed records and the generated index
  that search reads.
- [scripts/](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/scripts/README.md) builds and checks all of this. It is not in the package.
- [docs/](docs/USING.md) has the user guide, the [design](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/DESIGN.md) and the
  [maintenance guide](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/docs/MAINTAINING.md).

Start with [CONTRIBUTING.md](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/CONTRIBUTING.md) to change something.
[CHANGELOG.md](https://github.com/BackendCat/rattle-lemmas/blob/HEAD/CHANGELOG.md) lists what changed for users.

## Licence and provenance

The project uses the [MIT licence](LICENSE). Code copied from Rattle and some
of the copied proofs are under [Apache-2.0](docs/Apache-2.0.txt), so the package
is `MIT AND Apache-2.0`. Adapted proofs retain their source credits in the
module headers and author lines. See [NOTICE](NOTICE) and the
[MIT notices](docs/MIT-notices.txt).
When a source does not permit copying, the index links to it.

## Related tools

[Rattle Index](https://safdafang.github.io/rattle-index/) lists projects
and inspired this catalogue. [AnTT-lemma-search](https://github.com/ozayyyy/AnTT-lemma-search)
searches local sources. [rattle-doc](https://github.com/by77er/rattle-doc)
documents functions. Here you search a fixed index of proof statements.

AI agents (Claude and Codex) wrote the code, the proofs and the texts. [docs/guarantees.md](docs/guarantees.md) says what is proved, what is tested and what is trusted.
