import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const upstream = readFileSync(join(root, "UPSTREAM"), "utf8").trim();
const local = join(homedir(), "Develop/workbench/rattle-compat-spike/upstream");
export const checkout = resolve(process.env.RATTLE_UPSTREAM ??
  (existsSync(local) ? local : join(root, ".cache/rattle-" + upstream)));

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function verifyCheckout() {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: checkout, encoding: "utf8" }).trim();
  if (git("rev-parse", "HEAD") !== upstream || git("diff", "--name-only", "HEAD", "--", "antt", "rattle/library", "rattle/logic")) {
    throw new Error("Expected a clean upstream checkout at " + upstream);
  }
}
