import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { group, type Queued } from "./candidates.mts";
import { validateState } from "./checkpoint.mts";
import { cloneAndScan, scanTree, type Scan } from "./corpus.mts";
import { discover, github, ReadFailure, stamp, validateRepo, type Push } from "./github.mts";
import { checkout, readJson, root, upstream, verifyCheckout } from "./paths.mts";
import { readIndex } from "./query.mts";
import { answersPath, mergeHarvest, removalsPath, removeReviewed, reviewEvidence, reviewedAnswers } from "./review.mts";
import { failedRead, initial, record, reviewedBaseline, scanResult, schedule } from "./state.mts";

const { values } = parseArgs({ options: {
  "review-remove": { type: "string" }, seed: { type: "string" }, landscape: { type: "string" }, retry: { type: "string", multiple: true },
} });
const cache = join(root, ".cache/harvest.json");
const queue = join(root, "data/queue.json");
mkdirSync(join(root, ".cache"), { recursive: true });
const state = existsSync(cache) ? validateState(readJson(cache)) : initial();
state.baseline = [...new Set([...reviewedBaseline, ...state.baseline])];
const cards = readIndex();
const prior = existsSync(queue) ? readJson<Queued[]>(queue) : [];

function write(path: string, data: unknown, indent?: number) {
  const temporary = path + "." + process.pid;
  writeFileSync(temporary, JSON.stringify(data, null, indent) + "\n");
  renameSync(temporary, path);
}

verifyCheckout();
const tree = execFileSync("git", ["ls-tree", "-rz", upstream], { cwd: checkout, encoding: "utf8", maxBuffer: 64 << 20 });
const pinned = new Set(tree.split("\0").filter(line => line.endsWith(".antt")).map(line => line.slice(12, line.indexOf("\t"))));
function families() {
  return group(Object.values(state.seen).flatMap(row => row.candidates), cards, new Set(state.baseline));
}

const reviewed = reviewedAnswers();
if (values["review-remove"] !== undefined) {
  if (Object.keys(values).length !== 1) throw new Error("Review removals separately");
  const key = values["review-remove"];
  const remaining = removeReviewed(state, families(), reviewed, key);
  write(queue, prior.filter(r => r.fingerprint !== key), 2);
  write(answersPath, remaining, 2);
  write(removalsPath, [...new Set([...readJson<string[]>(removalsPath), key])].sort(), 2);
  console.log("Removed reviewed answer", key);
  process.exit(0);
}

// Import the previous sample from its local Git objects, without a GitHub request.
if (values.seed) {
  if (existsSync(cache)) throw new Error("Cannot seed an existing harvest");
  const sample = readJson<(Push & { rev: string })[]>(join(values.seed, "sample.json"));
  for (const row of sample) {
    const directory = join(values.seed, "clones", validateRepo(row.repo).replace("/", "__"));
    record(state, row, scanTree(directory, row.repo, row.rev, pinned));
  }
  state.baseline = families().map(row => row.fingerprint);
  write(cache, state);
  console.log("Seeded", sample.length, "heads and", state.baseline.length, "repeated fingerprints");
  process.exit(0);
}

const local = new Map<string, { pushed: string; commit: string }>();
if (values.landscape) {
  const pushes = readJson<{ fullName: string; pushedAt: string }[]>(
    join(values.landscape, "clones/.landscape-search.json"));
  const dates = new Map(pushes.map(p => [p.fullName, p.pushedAt]));
  const text = readFileSync(join(values.landscape, "landscape.md"), "utf8");
  for (const [, repo, commit] of text.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([a-f0-9]{64}|[a-f0-9]{40})/g)) {
    const pushed = dates.get(repo);
    if (pushed) local.set(repo, { pushed, commit });
  }
}

async function nextBatch() {
  if (values.retry) {
    const pending = state.pending.filter(row => values.retry!.includes(row.repo));
    if (pending.length !== values.retry.length || pending.length > 300) throw new Error("Expected pending repos");
    return pending;
  }
  const until = stamp(Date.now());
  const found = await discover(state.since, until);
  const batch = schedule(state, found, until);
  write(cache, state);
  console.log("Discovered", found.length, "repos through", until, "pending", state.pending.length);
  return batch;
}

const batch = await nextBatch();
const updated: Scan[] = [];
let reused = 0, cloned = 0, unchanged = 0;
async function scan(push: Push) {
  const { repo, pushed } = push;
  const previous = state.seen[repo.toLowerCase()];
  const cached = local.get(repo);
  if (cached?.pushed === pushed && values.landscape) {
    reused++;
    return scanTree(join(values.landscape, "clones", repo.replace("/", "__")), repo, cached.commit, pinned);
  }
  if (previous?.commit) {
    const response = await github("repos/" + validateRepo(repo) + "/commits/HEAD", "application/vnd.github.sha");
    if ((await response.text()).trim() === previous.commit) return previous;
  }
  cloned++;
  return cloneAndScan(repo, pinned);
}

const reads = new Map<string, Scan>();
const failures: string[] = [];
for (let i = 0; i < batch.length; i += 2) {
  const pair = batch.slice(i, i + 2);
  const scans = await Promise.allSettled(pair.map(scan));
  for (const [j, result] of scans.entries()) {
    const push = pair[j];
    if (result.status === "rejected") {
      if (!(result.reason instanceof ReadFailure)) throw result.reason;
      failedRead(state, push);
      failures.push(push.repo);
      console.error("Pending retry:", push.repo, result.reason.message.split("\n")[0]);
    } else {
      reads.set(push.repo.toLowerCase(), result.value);
      if (!record(state, push, result.value)) {
        unchanged++;
        continue;
      }
      if (!result.value.commit) console.log("Empty repository:", push.repo);
      updated.push(result.value);
    }
  }
  write(cache, state);
  if ((i + pair.length) % 20 === 0) console.log(i + pair.length, "of", batch.length);
}
const found = families();
const previous = process.env.HARVEST_PREVIOUS ? readJson<Queued[]>(process.env.HARVEST_PREVIOUS) : [];
const proposed = mergeHarvest(prior, found, reviewed, reads);
const included = new Set(proposed.map(row => row.fingerprint));
const rows = mergeHarvest(previous.filter(row => included.has(row.fingerprint)), proposed, reviewed, reads);
const current = new Set(found.map(row => row.fingerprint));
write(join(root, ".cache/missing-answers.json"), reviewed.filter(r => !current.has(r.fingerprint))
  .map(r => r.fingerprint), 2);
write(queue, rows, 2);
write(join(root, ".cache/harvest-review.json"),
  reviewEvidence(prior, rows, Object.values(state.seen).flatMap(row => row.candidates)), 2);
console.log({ seen: batch.length, changed: updated.length, unchanged, reused, cloned, failures: failures.length,
  pending: state.pending.length, files: updated.reduce((n, r) => n + r.files, 0),
  candidates: updated.reduce((n, r) => n + r.candidates.length, 0), families: rows.length });
for (const status of ["new", "known", "upstream", "registry", "tactic", "link-only"]) {
  console.log(status, rows.filter(row => row.status === status).length);
}
for (const reason of new Set(updated.flatMap(row => row.skipped.map(file => file.reason)))) {
  console.log(reason, updated.flatMap(row => row.skipped).filter(file => file.reason === reason).length);
}
write(cache, validateState(state));
const result = scanResult(state);
write(join(root, ".cache/harvest-result.json"), result);
console.log("Harvest", result.outcome, "quarantined", result.quarantined);
