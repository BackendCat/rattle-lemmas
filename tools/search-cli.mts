import { searchError } from "./input.mts";
import { parseArgs } from "node:util";
import { createSearch, readIndex, type Query } from "./query.mts";

function argumentsForSearch(args: string[]): Query | undefined {
  const { values, positionals, tokens } = parseArgs({
    args, allowPositionals: true, tokens: true,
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
  const name = values.name;
  let statement = values.statement;
  const terms = positionals.join(" ");
  const groups = values.names ?? [];
  if (/[\u2192\u2261:]|->/.test(terms) && !statement && !name) statement = terms;
  else groups.push(...positionals);
  const names = groups.flatMap(group => {
    if (!group.trim() || group.split(",").some(s => !s.trim())) throw new Error();
    return group.trim().split(/[,\s]+/);
  });
  return { name, statement, names: names.length ? names : undefined };
}

export function runFind(args: string[], command: string) {
  const usage = "Usage: " + command + " --statement '...' | --names length,take | length take | --name length-take";
  try {
    const input = argumentsForSearch(args);
    if (!input) console.log(usage);
    else {
      const reason = searchError(input);
      if (reason) {
        console.error(reason);
        throw new Error();
      }
      const results = createSearch(readIndex())(input);
      console.log(JSON.stringify(results.cards.length ? results.cards : results, null, 2));
    }
  } catch {
    console.error(usage);
    process.exitCode = 1;
  }
}
