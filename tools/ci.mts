import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkAliases } from "./compiler.mts";
import { auditConsumers } from "./audit-consumers.mts";
import { checkout, readJson, root, upstream, verifyCheckout } from "./paths.mts";

function run(command: string, args: string[], cwd = root) {
  execFileSync(command, args, { cwd, stdio: "inherit" });
}

if (!/^[a-f0-9]{40}$/.test(upstream)) throw new Error("Invalid UPSTREAM revision");
if (!existsSync(checkout) && !process.env.RATTLE_UPSTREAM) {
  run("git", ["clone", "--depth", "1", "--revision", upstream, "--no-tags",
    "https://github.com/anthropics/rattle.git", checkout]);
}
verifyCheckout();
const directory = join(checkout, "antt");
const binaries = ["antt", "antt-core"].map(name => join(directory, "target/release", name));
if (!binaries.every(existsSync)) {
  run("cargo", ["build", "--locked", "--release", "-p", "antt", "-p", "antt-core"], directory);
}
if (!binaries.every(existsSync)) throw new Error("Missing pinned checker binaries");

const aliases = readJson<Record<string, string>>(join(root, "index/reexports.json"));
const { inventory, families, bindings } = await import("./build-index.mts");
checkAliases(bindings, aliases);
const { checkPublic } = await import("./public.mts");
checkPublic();
run(process.execPath, ["--import", "tsx", "--test", "tools/public.check.mts", "tools/specs.check.mts", "tools/sources.check.mts"]);
const { summary } = await import("./numbers.mts");
assert.deepEqual(summary, readJson(join(root, "data/harvest-summary.json")));

const failed = auditConsumers(inventory, families);
if (failed.length) throw new Error("Unusable public imports: " + failed.map(c => c.id).join(", "));
const areas = Object.keys(readJson<object>(join(root, "index/areas.json")));
const expected = new Set(["areas.json", "counts.json", "projects.json", "reexports.json", "LEMMAS.md", ...areas.map(area => area + ".jsonl")]);
for (const name of readdirSync(join(root, "index"))) {
  if (!expected.has(name)) throw new Error("Stale index file: " + name);
}
run("git", ["diff", "--exit-code", "--stat", "HEAD", "--", "index", "README.md"]);
const untracked = execFileSync("git", ["ls-files", "--others", "--", "index"], { cwd: root, encoding: "utf8" });
if (untracked) throw new Error("Untracked index files: " + untracked);
