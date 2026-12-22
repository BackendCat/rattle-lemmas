import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { group, type Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { select } from "./promotion.mts";
import { readIndex } from "./query.mts";
import { propose, removalsPath, witnessesPath, type Witness } from "./review.mts";
import { reviewedBaseline } from "./state.mts";

// The historical queue records locations but omits proof digests and lengths.
// Synthetic values exercise grouping only. Never write this replay to data/.
const file = readFileSync(process.argv[2]);
const hash = (s: Buffer | string) => createHash("sha256").update(s).digest("hex");
assert.equal(hash(file), "637dec25891558624bc35f272db69aac17bd894f18a647bc86726cd4bbca3325");
const historical: Queued[] = JSON.parse(file.toString());
const candidates = historical.flatMap(row => [row.source, ...row.witnesses].map((source, i) => ({
  fingerprint: row.fingerprint, source, statement: i ? null : row.statement,
  length: i + 1, proof: hash(String(i)),
})));
const found = group(candidates, readIndex(), new Set(reviewedBaseline));
assert.equal(found.length, 588);
const restricted = found.find(row => row.fingerprint.startsWith("90eb194a2086"))!;
assert.equal(restricted.statement, null);
const singleton = candidates.filter(c => c.fingerprint === restricted.fingerprint && c.source.commit.startsWith("f7288f8"));
assert.equal(singleton.length, 1);
assert.equal(propose([restricted], [], group(singleton, []), singleton, []).rows[0].statement, null);
for (const prefix of ["1a56661ee500", "b65e98a0f7ee"]) assert.equal(select(found, prefix).status, "known");
assert.throws(() => select(found, "0aa002e9e668"));
const prior = readJson<Queued[]>(join(root, "data/queue.json"));
const saved = readJson<Witness[]>(witnessesPath);
const removals = readJson<string[]>(removalsPath);
const frozen = prior.map(row => JSON.stringify(row));
const next = propose(prior, saved, found, candidates, removals);
for (const [i, bytes] of frozen.entries()) assert.equal(JSON.stringify(next.rows[i]), bytes);
const expected = new Set([...prior, ...historical].map(row => row.fingerprint).filter(f => !removals.includes(f)));
assert.deepEqual(new Set(next.rows.map(row => row.fingerprint)), expected);
const repeated = propose(next.rows, next.witnesses, found, candidates, removals);
assert.deepEqual(repeated.evidence, []);
console.log({ preserved: prior.length, families: next.rows.length, extraLocations: next.witnesses.length - saved.length });
