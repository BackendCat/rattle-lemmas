import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { extractCore } from "./core.mts";
import { checkout, root, upstream } from "./paths.mts";

const path = realpathSync(checkout);
const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: path, encoding: "utf8" }).trim();
if (revision !== upstream) throw new Error("Expected Rattle " + upstream + ", got " + revision);
const cache = join(root, ".cache");
mkdirSync(cache, { recursive: true });
const link = join(cache, "upstream");
const temporary = link + "." + process.pid;
symlinkSync(path, temporary, "dir");
renameSync(temporary, link);
extractCore();
