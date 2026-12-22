#!/usr/bin/env node
import { runFind } from "./search-cli.mts";

const [command, ...args] = process.argv.slice(2);
const usage = "Usage: rattle-lemmas find <query> | mcp | setup\nRun rattle-lemmas find --help for search options.";

if (command === "find") runFind(args, "rattle-lemmas find");
else if (command === "setup" && !args.length) {
  try {
    await import("./setup.mts");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
} else if (command === "mcp" && !args.length) await import("../mcp/server.mts");
else if (command === "--help" || command === "-h" || !command) console.log(usage);
else {
  console.error(usage);
  process.exitCode = 1;
}
