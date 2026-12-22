import { mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractCore, vendor, verifyVendor } from "./core.mts";
import { checkout, root, verifyCheckout } from "./paths.mts";

verifyCheckout();
verifyVendor(vendor, extractCore());
const cache = join(root, ".cache");
mkdirSync(cache, { recursive: true });
const link = join(cache, "upstream");
const temporary = link + "." + process.pid;
symlinkSync(realpathSync(checkout), temporary, "dir");
renameSync(temporary, link);

// Generated projects need the very same Ordering type as their core specs.
// Prepare a second project using those mounts without changing tracked files.
if (process.env.RATTLE_CORE) {
  const core = realpathSync(process.env.RATTLE_CORE);
  const directory = join(cache, "generated");
  const src = join(directory, "src");
  mkdirSync(src, { recursive: true });
  for (const file of readdirSync(join(root, "src")).filter(f => f.endsWith(".antt"))) {
    const text = readFileSync(join(root, "src", file), "utf8");
    writeFileSync(join(src, file), text.replace(/^(?:pub mod Vendor|use rattle_lemmas\.Vendor\.Rattle(?:Generated)?)\n/gm, ""));
  }
  const mounts = { std: "../upstream/antt/lib", native: "../upstream/antt/lib/native",
    "Rattle.core.specs": core, RattleGenerated: "../upstream/rattle/logic/generated" };
  writeFileSync(join(directory, "antt-project.json"), JSON.stringify({
    name: "rattle_lemmas", mounts, "native-extensions": ["nat", "char", "string"],
  }));
  console.log("For this generated project mount rattle_lemmas at", directory);
}
