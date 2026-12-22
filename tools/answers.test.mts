import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { answerCard, scratchModule } from "./answers.mts";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { createQuery, readAllCards } from "./query.mts";

const queue = readJson<Queued[]>(join(root, "data/answers.json"));
const index = readAllCards();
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
    assert.ok(card.target);
    const declaration = targets.get(card.target);
    assert.ok(declaration?.import);
    const saved = declaration.applications?.find(c => c.fingerprint === row.fingerprint);
    assert.deepEqual(card, saved);
    const recipe = row.answer!;
    for (const change of [
      { target: "missing" }, { proof: "grind (unknown)" }, { imports: recipe.imports.slice(0, -1) },
    ]) assert.throws(() => answerCard({ ...row, answer: { ...recipe, ...change } }, targets));
  }
});

test("Markdown lists declarations and every checked statement", () => {
  const markdown = readFileSync(join(root, "index/LEMMAS.md"), "utf8");
  const rows = markdown.split("\n").filter(line => line.startsWith("| ["));
  const goals = index.flatMap(c => "applications" in c ? c.applications ?? [] : []);
  assert.equal(rows.length, index.length + goals.length);
  assert.ok(rows.some(line => line.includes("| tactic |") && line.includes("`grind`")));
});

test("lookup by statement and definitions returns one hit per declaration and the right application", () => {
  const query = createQuery(index);
  for (const c of index) {
    if (!("applications" in c)) continue;
    for (const goal of c.applications ?? []) {
      const hits = query({ statement: goal.statement, names: goal.names });
      assert.equal(new Set(hits.map(h => h.id)).size, hits.length);
      assert.equal(hits[0].id, c.id);
      assert.equal(hits[0].application?.fingerprint, goal.fingerprint);
    }
  }
});
