import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const upstream = readFileSync(join(root, "UPSTREAM"), "utf8").trim();
export const checkout = process.env.RATTLE_UPSTREAM ??
  join(homedir(), "Develop/workbench/rattle-compat-spike/upstream");

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8"));
}
