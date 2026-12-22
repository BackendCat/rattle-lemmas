import { parseArgs } from "node:util";
import { join } from "node:path";
import { createPlanner, searchError } from "./input.mts";
import { createSearch, readIndex } from "./query.mts";
import { readJson, root, upstream } from "./paths.mts";

const { version } = readJson<{ version: string }>(join(root, "package.json"));
const title = "rattle-lemmas " + version + " (Rattle " + upstream.slice(0, 7) + ")";
const help = title + `
Find out whether a Rattle or AnTT lemma is already proved, and how to use it.

  rattle-lemmas find <query>    search by goal, lemma name or definitions
  rattle-lemmas setup <path>    link the library to your Rattle checkout
  rattle-lemmas mcp             start the MCP server on stdio

Examples
  rattle-lemmas find '(xs : List A) -> length (reverse xs) = length xs'
  rattle-lemmas find drop_take_swap
  rattle-lemmas find length take

Options
  --help, --version

Exit codes: 0 found, 1 nothing found, 2 wrong input, 3 cannot run`;

export function argumentsForSearch(args: string[], plan: ReturnType<typeof createPlanner>) {
  const { values, positionals } = parseArgs({
    args: args.map(arg => /^-(?:>|[^a-zA-Z-])/.test(arg) ? " " + arg : arg),
    allowPositionals: true,
    options: {
      name: { type: "string" }, names: { type: "string", multiple: true }, statement: { type: "string" },
    },
  });
  return plan(values, positionals.map(s => s.trim()));
}

function invalid(message: string, usage = false) {
  console.error(message);
  if (usage) console.error(help);
  process.exitCode = 2;
}

export async function main([command, ...args]: string[]) {
  if (!command || command === "help" || [command, ...args].some(a => a === "-h" || a === "--help")) return console.log(help);
  if (command === "--version") return console.log(title);
  if (command === "mcp" && !args.length) {
    await import("../mcp/server.mts");
    return;
  }
  if (command === "setup" && !args.length) {
    await import("./setup.mts");
    return;
  }
  if (command !== "find") return invalid("Unknown command or arguments: " + command, true);
  if (!args.length) return invalid("Give a goal, a lemma name or definitions to search for.", true);
  const cards = readIndex();
  let input;
  try {
    input = argumentsForSearch(args, createPlanner(cards));
  } catch (error) {
    return invalid(error instanceof Error ? error.message.split(". ")[0] : "Invalid query.", true);
  }
  const reason = searchError(input);
  if (reason) return invalid(reason);
  const result = createSearch(cards)(input);
  console.log(JSON.stringify(result.cards.length ? result.cards : result, null, 2));
  if (!result.cards.length) process.exitCode = 1;
}
