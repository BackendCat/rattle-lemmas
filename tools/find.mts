import { runFind } from "./search-cli.mts";

runFind(process.argv.slice(2), "npx tsx tools/find.mts");
