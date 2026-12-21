import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { answerCard, scratchModule } from "./answers.mts";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { readIndex } from "./query.mts";

const queue = readJson<Queued[]>(join(root, "data/queue.json"));
const index = readIndex();
const targets = new Map(index.filter(c => "path" in c || "family" in c).map(c => [c.id, c]));

test("a tactic replays the goal with the recorded definitions and no library imports", () => {
  const row = queue.find(r => r.status === "tactic")!;
  const card = answerCard(row, targets);
  const text = scratchModule(card);
  assert.ok(text.endsWith(" = " + card.proof + "\n"));
  assert.equal(card.import, undefined);
  assert.equal(card.target, undefined);
  const recipe = row.answer!;
  for (const change of [
    { imports: ["from rattle_lemmas.List use take_add", ...recipe.imports] },
    { proof: "grind\nprobe = sorry" }, { proof: "grind (foo)" }, { unfold: "replicate" },
    { imports: [] }, { parameters: ["(suc n)"] },
  ]) assert.throws(() => answerCard({ ...row, answer: { ...recipe, ...change } }, targets));
  assert.throws(() => answerCard({ ...row, statement: row.statement + " x" }, targets));
});

test("one-step applications require the exact public target, import and proof", () => {
  for (const row of queue.filter(r => r.answer?.target)) {
    const card = answerCard(row, targets);
    const saved = index.find(c => c.id === card.id);
    assert.deepEqual(card, saved);
    const recipe = row.answer!;
    for (const change of [
      { target: "missing" }, { proof: "grind (unknown)" }, { imports: recipe.imports.slice(0, -1) },
    ]) assert.throws(() => answerCard({ ...row, answer: { ...recipe, ...change } }, targets));
  }
});
