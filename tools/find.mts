import { parseArgs } from "node:util";
import { createSearch, readIndex } from "./query.mts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" },
    names: { type: "string", multiple: true },
    statement: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
const terms = values.names ? "" : positionals.join(" ").trim();
const names = values.names?.concat(positionals).flatMap(s => s.split(/[,\s]+/)).filter(Boolean);
const name = values.name ?? (terms && !/\s/.test(terms) ? terms : undefined);
const statement = values.statement ?? (name ? undefined : terms);
if (values.help || !(name || names?.length || statement)) {
  console.log("Usage: npx tsx tools/find.mts --statement '...' | --names length,take | --name length-take");
  if (!values.help) process.exitCode = 1;
} else {
  const query = createSearch(readIndex());
  const results = query({ statement, names, name });
  console.log(JSON.stringify(results.cards.length ? results.cards : results, null, 2));
}
