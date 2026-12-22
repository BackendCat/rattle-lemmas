import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL(".", import.meta.resolve("#manifest")));
export const upstream = readFileSync(join(root, "UPSTREAM"), "utf8").trim();
export const checkout = resolve(process.env.RATTLE_UPSTREAM ?? join(root, ".cache/rattle"));

export function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("Cannot read " + relative(root, path) + ". Reinstall rattle-lemmas.");
  }
}

export function verifyCheckout() {
  const head = statSync(checkout, { throwIfNoEntry: false })?.isDirectory()
    ? spawnSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }) : undefined;
  if (head?.error) throw head.error;
  if (head?.status !== 0 || head.stdout.trim() !== upstream) {
    throw new Error("Set RATTLE_UPSTREAM to a checkout of anthropics/rattle at " + upstream);
  }
  const changes = execFileSync("git", ["diff", "--name-only", "HEAD", "--", "antt", "rattle/library", "rattle/logic"],
    { cwd: checkout, encoding: "utf8" });
  if (changes.trim()) {
    throw new Error("Expected a clean upstream checkout at " + upstream);
  }
}
