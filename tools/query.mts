import { readRecords, RecordError } from "./jsonl.mts";
import { join } from "node:path";
import { sha256, type Application, type Lemma } from "./card.ts";
import { readJson, root, upstream } from "./paths.mts";
import { retirementSnapshot } from "./evidence.mts";
import { retirementsPath } from "./review.mts";
import * as rank from "./rank.mts";

export { type Query } from "./rank.mts";

function reexports() {
  return readJson<Record<string, string>>(join(root, "index/reexports.json"));
}

export function createQuery(cards: Lemma[]) {
  return rank.createQuery(cards, sha256, reexports());
}

export const release = { version: readJson<{ version: string }>(join(root, "package.json")).version, rattle: upstream };

export function createSearch(cards: Lemma[]) {
  return rank.createSearch(cards, sha256, release, reexports());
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

function strings(value: unknown) {
  return Array.isArray(value) && value.every(s => typeof s === "string");
}

function validCard(card: Lemma | Application): boolean {
  if (!["rattle", "rattle-private", "link-only", "rattle-lemmas", "tactic"].includes(card.kind) ||
      typeof card.name !== "string" || typeof card.fingerprint !== "string" || typeof card.checked !== "boolean" ||
      !strings(card.names) || (card.uses !== undefined && !strings(card.uses)) || !Array.isArray(card.sources) || !card.sources.every(s => s && typeof s.repo === "string")) return false;
  if ("witness" in card) return (card.statement === null || typeof card.statement === "string") &&
    (card.witness === null || !!card.sources[card.witness]);
  if (typeof card.statement !== "string") return false;
  if (card.kind === "rattle-private") return true;
  if (!strings(card.imports) || !card.mount || typeof card.mount !== "object") return false;
  if ("proof" in card) return typeof card.proof === "string" && strings(card.parameters);
  return !!card.publicRoute &&
    (!card.applications || (Array.isArray(card.applications) && card.applications.every(a => a && typeof a === "object" && "proof" in a && validCard(a))));
}

// Audits and discovery still need the complete checked evidence.
export function readAllCards(area?: string): Lemma[] {
  const directory = join(root, "index");
  const areas = readJson<Record<string, number>>(join(directory, "areas.json"));
  const seen = new Set<string>();
  function readArea(name: string) {
    const path = join(directory, name + ".jsonl");
    try {
      return Array.from(readRecords<Lemma>(path, { count: areas[name] }), ({ value: card }, i) => {
        const fail = (message: string) => { throw new RecordError(path, " line " + (i + 1) + ": " + message); };
        if (typeof card.id !== "string" || !card.id) fail("Missing id");
        if (seen.has(card.id)) fail("Duplicate id " + card.id);
        if (!validCard(card)) fail("Invalid card " + card.id);
        if (card.area !== name) fail("Wrong area for " + card.id);
        seen.add(card.id);
        return card;
      });
    } catch (error) {
      const detail = error instanceof RecordError ? error.detail : "";
      throw new Error("Cannot read index/" + name + ".jsonl" + detail + ". Reinstall rattle-lemmas.");
    }
  }
  if (area === undefined) return Object.keys(areas).flatMap(readArea).sort(scanOrder);
  if (!Object.hasOwn(areas, area)) throw new Error("Unknown lemma area: " + area);
  return readArea(area).sort(scanOrder);
}
