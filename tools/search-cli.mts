import { parseArgs } from "node:util";
import { createPlanner, searchError } from "./input.mts";
import { createSearch, readIndex, type Query } from "./query.mts";

export function argumentsForSearch(args: string[], plan: ReturnType<typeof createPlanner>): Query | undefined {
  const { values, positionals, tokens } = parseArgs({
    // parseArgs would treat an ASCII arrow or a leading minus as an option.
    args: args.map(arg => /^-(?:>|[^a-zA-Z-])/.test(arg) ? " " + arg : arg),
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
  return plan(values, positionals.map(s => s.trim()));
}

export function runFind(args: string[], command: string) {
  const usage = "Usage: " + command + " <name-or-id> | length take | 'a = b' | --statement '...' | --names length,take | --name length-take";
  try {
    const cards = readIndex();
    const input = argumentsForSearch(args, createPlanner(cards));
    if (!input) console.log(usage);
    else {
      const reason = searchError(input);
      if (reason) {
        console.error(reason);
        throw new Error();
      }
      const results = createSearch(cards)(input);
      console.log(JSON.stringify(results.cards.length ? results.cards : results, null, 2));
    }
  } catch {
    console.error(usage);
    process.exitCode = 1;
  }
}
