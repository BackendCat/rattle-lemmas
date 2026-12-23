# cli

The program that users install: the `rattle-lemmas` command and its MCP server.
`npm run build` compiles `cli.mts` and everything it imports to `dist/`.

To follow one search, start at `commands/main.mts` and go on to
`commands/find.mts`. It calls, in this order:

1. `catalog/read-index.mts` -- loads the cards from `data/index/`.
2. `query/plan.mts` -- decides whether the text is a goal, a name or a list of
   definitions.
3. `search/rank.mts` -- picks and orders the results. See
   [search/README.md](search/README.md).
4. `search/result.mts` -- the JSON of one result. The part that `find` shares
   with `show` is in `show/output.mts`.

`show/show.mts` builds the full answer for one id. `mcp/server.mts` gives the
same JSON as `--json`. `setup/setup.mts` connects the library to a Rattle
checkout. Its `setupLibrary` is there for `scripts/`, not for the command.

## Rules

- A folder imports only from the ones before it: `catalog/` and `setup/`, then
  `query/` and `show/`, then `search/`, `mcp/` and `commands/`. A test keeps
  this, `scripts/checks/layers.test.mts`. `paths.mts` is for all of them.
- Nothing here imports from `scripts/`, which is not in the package. Biome
  refuses such an import. Test files are exempt, and a few of them use it.
- `testing.mts` holds the helpers of the tests in `cli/` and `scripts/`. The
  program does not import it.
- A change to a command, flag, exit code or JSON field changes the public
  contract. See [public.json](../data/README.md#publicjson).
