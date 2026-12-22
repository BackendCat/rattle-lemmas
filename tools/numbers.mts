import { reviewedId } from "./answers.mts";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { records } from "./jsonl.mts";
import { promoted, readSnapshot } from "./index-ecosystem.mts";
import { countOutcomes } from "./outcomes.mts";
import { readJson, root } from "./paths.mts";
import { readAllCards } from "./query.mts";
import { checkLocations, checkRetirementHeads, readRetirements, reviewedAnswers, witnessesPath, type Witness } from "./review.mts";
import { reviewedBaseline } from "./state.mts";

const path = join(root, "data/harvest-summary.json");
const refresh = process.argv.includes("--refresh");
const rows = records<Queued>(join(root, "data/queue.jsonl"), { unique: "fingerprint" });
const cards = readAllCards();
const answers = reviewedAnswers();
const promotions = promoted();
const { outcomes, families } = countOutcomes(rows, answers, promotions);
const upstream = { applications: 0, public: 0, hidden: 0 };
const registry = { applications: 0, promotions: 0, direct: 0 };
const seen = new Set<string>();
for (const { row, status, kind } of families) {
  const { fingerprint, family, target } = row;
  if (seen.has(fingerprint)) throw new Error("Duplicate queue fingerprint");
  seen.add(fingerprint);
  if (kind === "answer") {
    if (status === "upstream") upstream.applications++;
    if (status === "registry") registry.applications++;
    continue;
  }
  if (status === "known") {
    const link = cards.find(c => "witness" in c && c.fingerprint === fingerprint);
    const expected = link && "witness" in link ? link.library ?? ("declaration" in link ? link.declaration : undefined) : undefined;
    const actual = target && link && "witness" in link && link.library ? reviewedId(target) : target;
    if ((!link && !reviewedBaseline.includes(fingerprint)) || family !== link?.id || actual !== expected) {
      throw new Error("Unresolved prior evidence " + fingerprint);
    }
    continue;
  }
  const matches = cards.filter(c => c.fingerprint === fingerprint && !("witness" in c));
  if (status === "upstream" && matches.some(c => c.kind === "rattle")) upstream.public++;
  else if (status === "upstream" && matches.some(c => c.kind === "rattle-private")) upstream.hidden++;
  else if (status === "registry" && matches.some(c => c.kind === "rattle-lemmas" || (c.kind === "tactic" && c.copiedFrom))) {
    if (kind === "promotion") registry.promotions++;
    else registry.direct++;
  } else if (status !== "link-only" && status !== "new") throw new Error("Unresolved family " + fingerprint);
}
if (answers.length !== outcomes.tactic + upstream.applications + registry.applications ||
    registry.promotions !== promotions.length) throw new Error("Missing reviewed rows");

const result = join(root, ".cache/harvest-result.json");
const scan = refresh && existsSync(result) ? readJson(result) : readJson<{ scan: unknown }>(path).scan;
const saved = readJson<Witness[]>(witnessesPath);
checkLocations([], rows, saved);
const retired = readRetirements().map(entry => {
  checkRetirementHeads(entry, rows, saved);
  return entry.fingerprint;
});
if (new Set(retired).size !== retired.length || promotions.some(row => retired.includes(row.fingerprint))) {
  throw new Error("Invalid retired family");
}
if (Object.values(outcomes).reduce((a, b) => a + b) !== rows.length ||
    outcomes.upstream !== upstream.applications + upstream.public + upstream.hidden ||
    outcomes.registry !== registry.applications + registry.promotions + registry.direct) {
  throw new Error("Harvest counts do not reconcile");
}
export const summary = { scan, retired, originalFamilies: readSnapshot().length, families: rows.length, outcomes, upstream, registry };
const json = JSON.stringify(summary, null, 2);
if (refresh) writeFileSync(path, json + "\n");
console.log(json);
