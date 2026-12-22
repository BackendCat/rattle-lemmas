import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { readJson, root } from "./paths.mts";

test("tracked harvest counts reconcile with the queue and indexed answers offline", () => {
  const output = execFileSync(process.execPath, ["--import", "tsx", "tools/numbers.mts"],
    { cwd: root, encoding: "utf8" });
  const result = JSON.parse(output);
  const { upstream, registry, tactic, "link-only": links, new: pending, known } = result.outcomes;
  assert.equal(result.families, upstream + registry + tactic + links + pending + known);
  assert.equal(upstream, result.upstream.applications + result.upstream.public + result.upstream.hidden);
  assert.equal(registry, result.registry.applications + result.registry.promotions + result.registry.direct);
  assert.deepEqual(result, readJson(join(root, "data/harvest-summary.json")));
});
