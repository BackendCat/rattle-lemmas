import { shell } from "./shell.mts";
import { notice, renamed } from "./renames.mts";
import { join } from "node:path";
import type { Lemma } from "./card.ts";
import { readJson, root } from "./paths.mts";
import { createSubstituteLookup } from "./rank.mts";
import { release } from "./query.mts";
import { detail } from "./output.mts";

type Project = { mounts: Record<string, string>; "native-extensions"?: string[]; axioms?: string[] };
const projects = readJson<Record<string, Project>>(join(root, "index/projects.json"));
const clone = shell("git", "clone", "--depth", "1", "--revision", release.rattle, "--no-tags", "https://github.com/anthropics/rattle.git", "rattle");
const library = "node_modules/rattle-lemmas";

function settings(card: Lemma): { project: Project; steps: string[]; requires?: string } {
  if (!card.mount) return { project: { mounts: {} }, steps: [] };
  const mounts: Record<string, string> = {};
  const applications = "applications" in card ? card.applications ?? [] : [];
  const keys = [card, ...applications].flatMap(c => Object.keys(c.mount ?? {}));
  const specs = keys.some(k => k.startsWith("Rattle."));
  const generated = specs || keys.includes("RattleGenerated");
  const install = card.kind === "rattle-lemmas" || specs;
  if (card.kind === "rattle-lemmas") mounts.rattle_lemmas = library;
  const base = projects[Object.keys(card.mount)[0]] ?? projects.native;
  for (const [key, path] of Object.entries(base.mounts)) mounts[key] = "rattle/" + path;
  if (applications.length || generated || card.kind === "tactic") {
    mounts.std = "rattle/antt/lib";
    mounts.native = "rattle/antt/lib/native";
  }
  if (generated) mounts.RattleGenerated = "rattle/rattle/logic/generated";
  if (specs) mounts.Rattle = library + "/.cache/specs";
  const project = { mounts, "native-extensions": generated ? ["nat", "char", "string"] : base["native-extensions"] ?? ["nat"],
    ...(base.axioms && { axioms: base.axioms }) };
  const steps = install ? [shell("npm", "install", "rattle-lemmas@" + release.version), clone, shell("npx", "rattle-lemmas", "setup", "rattle")] : [clone];
  const needsTypes = card.imports?.some(line => /^from Rattle\.std\.specs\.Lemmas\.(Fs|InMemory|StreamsKnown) /.test(line));
  return { project, steps, ...(needsTypes && {
    requires: "Needs Rattle.std.types from a Rattle crate. Standalone setup extracts SeekFrom from std.",
  }) };
}

export function createShow(cards: Lemma[]) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const substitute = createSubstituteLookup(cards);
  return (raw: string) => {
    const id = raw.trim();
    const rename = renamed(id);
    const card = byId.get(rename?.new ?? id);
    if (!card) return;
    const copy = substitute(card);
    return { ...detail(release, card, copy), ...settings(copy ?? card), ...notice(rename) };
  };
}

export function unknownId(id: string) {
  const revision = id.includes(".") ? " Rattle ids can change with the Rattle revision." : "";
  return `No lemma has the id "${id}".${revision} Search for it: ${shell("rattle-lemmas", "find", "--", id)}`;
}
