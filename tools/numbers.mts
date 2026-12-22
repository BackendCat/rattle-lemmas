import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { promoted, readSnapshot } from "./index-ecosystem.mts";
import { readJson, root } from "./paths.mts";
import { readAllCards } from "./query.mts";
import { checkLocations, readRetirements, reviewedAnswers, witnessesPath, witnessSources, type Witness } from "./review.mts";
import { reviewedBaseline } from "./state.mts";

const path = join(root, "data/harvest-summary.json");
const refresh = process.argv.includes("--refresh");
const rows = readJson<Queued[]>(join(root, "data/queue.json"));
const cards = readAllCards();
const reviewed = new Map(reviewedAnswers().map(row => [row.fingerprint, row.status]));
const promotions = new Set(promoted().map(row => row.fingerprint));
const outcomes = { tactic: 0, upstream: 0, registry: 0, "link-only": 0, new: 0, known: 0 };
const upstream = { applications: 0, public: 0, hidden: 0 };
const registry = { applications: 0, promotions: 0, direct: 0 };
const seen = new Set<string>();
for (const { fingerprint, status, family, target } of rows) {
  if (seen.has(fingerprint)) throw new Error("Duplicate queue fingerprint");
  seen.add(fingerprint);
  outcomes[status]++;
  if (reviewed.has(fingerprint)) {
    if (reviewed.get(fingerprint) !== status) throw new Error("Changed answer status");
    if (status === "upstream") upstream.applications++;
    if (status === "registry") registry.applications++;
    continue;
  }
  if (status === "known") {
    const link = cards.find(c => "witness" in c && c.fingerprint === fingerprint);
    if ((!link && !reviewedBaseline.includes(fingerprint)) || family !== link?.id ||
        target !== (link && "witness" in link ? link.registry ?? ("match" in link ? link.match : undefined) : undefined)) {
      throw new Error("Unresolved prior evidence " + fingerprint);
    }
    continue;
  }
  const matches = cards.filter(c => c.fingerprint === fingerprint && !("witness" in c));
  if (status === "upstream" && matches.some(c => c.home === "upstream")) upstream.public++;
  else if (status === "upstream" && matches.some(c => c.home === "upstream-hidden")) upstream.hidden++;
  else if (status === "registry" && matches.some(c => c.home === "registry")) {
    if (promotions.has(fingerprint)) registry.promotions++;
    else registry.direct++;
  } else if (status !== "link-only" && status !== "new") throw new Error("Unresolved family " + fingerprint);
}
if (reviewed.size !== outcomes.tactic + upstream.applications + registry.applications ||
    registry.promotions !== promotions.size) throw new Error("Missing reviewed rows");

const result = join(root, ".cache/harvest-result.json");
const scan = refresh && existsSync(result) ? readJson(result) : readJson<{ scan: unknown }>(path).scan;
const saved = readJson<Witness[]>(witnessesPath);
checkLocations([], rows, saved);
const retired = readRetirements().map(({ fingerprint, scan }) => {
  const row = rows.find(row => row.fingerprint === fingerprint);
  if (!row || witnessSources(row, saved).some(s => !Object.hasOwn(scan.heads, s.repo.toLowerCase()))) {
    throw new Error("Missing retirement witness heads for " + fingerprint);
  }
  return fingerprint;
});
if (new Set(retired).size !== retired.length || retired.some(key => promotions.has(key))) {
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
