import { records, RecordError } from "./jsonl.mts";
import { join } from "node:path";
import { sha256, type Lemma } from "./card.ts";
import { readJson, root, upstream } from "./paths.mts";
import { retirementSnapshot } from "./evidence.mts";
import { retirementsPath } from "./review.mts";
import * as rank from "./rank.mts";

export { type Query } from "./rank.mts";

export function createQuery(cards: Lemma[]) {
  return rank.createQuery(cards, sha256);
}

export const release = { version: readJson<{ version: string }>(join(root, "package.json")).version, rattle: upstream };

export function createSearch(cards: Lemma[]) {
  return rank.createSearch(cards, sha256, release);
}

// Stable ranking breaks ties in the original scan order, even across areas.
function scanOrder(a: Lemma, b: Lemma): number {
  if ("path" in a && "path" in b) {
    if (a.path === b.path) return a.line - b.line;
    return a.path < b.path ? -1 : 1;
  }
  if ("path" in a) return -1;
  if ("path" in b) return 1;
  // Preserve the original tie order independently of display names.
  const key = (c: Lemma) => c.kind === "tactic" && !c.copiedFrom ? "answer." + c.fingerprint : c.id;
  return key(a).localeCompare(key(b), "en", { numeric: true });
}

export function readIndex(area?: string): Lemma[] {
  const retired = new Set(retirementSnapshot.parse(readJson(retirementsPath)).map(r => r.fingerprint));
  const cards = readAllCards(area);
  if (!retired.size) return cards;
  // Keep independent declarations available when a harvested proof retires.
  return cards.filter(c => !((c.kind === "tactic" || ("witness" in c && !c.library)) && retired.has(c.fingerprint)))
    .map(c => "applications" in c && c.applications
      ? { ...c, applications: c.applications.filter(a => !retired.has(a.fingerprint)) } : c);
}

// Audits and discovery still need the complete checked evidence.
export function readAllCards(area?: string): Lemma[] {
  const directory = join(root, "index");
  const areas = readJson<Record<string, number>>(join(directory, "areas.json"));
  function readArea(name: string) {
    const path = join(directory, name + ".jsonl");
    try {
      return records<Lemma>(path, { count: areas[name] });
    } catch (error) {
      const detail = error instanceof RecordError ? error.message.slice(path.length) : "";
      throw new Error("Cannot read index/" + name + ".jsonl" + detail + ". Reinstall rattle-lemmas.");
    }
  }
  if (area === undefined) return Object.keys(areas).flatMap(readArea).sort(scanOrder);
  if (!Object.hasOwn(areas, area)) throw new Error("Unknown lemma area: " + area);
  return readArea(area).sort(scanOrder);
}
