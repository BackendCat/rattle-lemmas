import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { promoted, readSnapshot } from "./index-ecosystem.mts";
import { readJson, root } from "./paths.mts";
import { readIndex } from "./query.mts";
import { reviewedAnswers } from "./review.mts";
import { reviewedBaseline, scanResult, type State } from "./state.mts";

const path = join(root, "data/harvest-summary.json");
const refresh = process.argv.includes("--refresh");
function scanCounts() {
  const state = readJson<State>(join(root, ".cache/harvest.json"));
  return { through: state.since, repositoriesSeen: Object.keys(state.seen).length,
    ...scanResult(state), baselineFingerprints: state.baseline.length };
}

const rows = readJson<Queued[]>(join(root, "data/queue.json"));
const cards = readIndex();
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

const scan = refresh ? scanCounts() : readJson<{ scan: ReturnType<typeof scanCounts> }>(path).scan;
const summary = { scan, originalFamilies: readSnapshot().length, families: rows.length, outcomes, upstream, registry };
const json = JSON.stringify(summary, null, 2);
if (refresh) writeFileSync(path, json + "\n");
console.log(json);
