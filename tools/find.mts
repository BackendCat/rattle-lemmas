import { parseArgs } from "node:util";
import { createSearch, readIndex, type Query } from "./query.mts";

const usage = "Usage: npx tsx tools/find.mts --statement '...' | --names length,take | length take | --name length-take";

function argumentsForSearch(): Query | undefined {
  const { values, positionals, tokens } = parseArgs({
    allowPositionals: true, tokens: true,
    options: {
      name: { type: "string" },
      names: { type: "string", multiple: true },
      statement: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) return;
  for (const key of ["name", "statement"]) {
    if (tokens.filter(t => t.kind === "option" && t.name === key).length > 1) throw new Error();
  }
  const name = values.name?.trim();
  let statement = values.statement?.trim();
  if (name === "" || statement === "") throw new Error();
  const terms = positionals.join(" ");
  const groups = values.names ?? [];
  if (/[→≡:]|->/.test(terms) && !statement && !name) statement = terms.trim();
  else groups.push(...positionals);
  const names = groups.flatMap(group => {
    if (!group.trim() || group.split(",").some(s => !s.trim())) throw new Error();
    return group.trim().split(/[,\s]+/);
  });
  if (!name && !statement && !names.length) throw new Error();
  return { name, statement, names: names.length ? names : undefined };
}

try {
  const input = argumentsForSearch();
  if (!input) console.log(usage);
  else {
    const results = createSearch(readIndex())(input);
    console.log(JSON.stringify(results.cards.length ? results.cards : results, null, 2));
  }
} catch {
  console.error(usage);
  process.exitCode = 1;
}
