import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL(".", import.meta.resolve("#manifest")));
export const upstream = readFileSync(join(root, "UPSTREAM"), "utf8").trim();
export const checkout = resolve(process.env.RATTLE_UPSTREAM ?? join(root, ".cache/rattle"));

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function verifyCheckout() {
  if (!statSync(checkout, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error("Set RATTLE_UPSTREAM to a checkout of anthropics/rattle at " + upstream);
  }
  const git = (...args: string[]) => execFileSync("git", args, { cwd: checkout, encoding: "utf8" }).trim();
  if (git("rev-parse", "HEAD") !== upstream || git("diff", "--name-only", "HEAD", "--", "antt", "rattle/library", "rattle/logic")) {
    throw new Error("Expected a clean upstream checkout at " + upstream);
  }
}
