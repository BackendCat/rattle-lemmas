import assert from "node:assert/strict";
import test from "node:test";
import { requireAccepted } from "./check.mts";
import { promoted } from "./index-ecosystem.mts";
import { upstream } from "./paths.mts";
import { createQuery, readIndex, withStatus } from "./query.mts";
import { verifyCard } from "./registry.mts";

const cards = readIndex();
const registry = cards.filter(c => c.home === "registry");

test("each proof has one public card and copies preserve the upstream fingerprint", () => {
  assert.equal(registry.length, 41 + promoted().length);
  assert.equal(new Set(registry.map(c => c.family)).size, registry.length);
  assert.equal(registry.filter(c => c.copiedFrom).length, 29);
  const query = createQuery(cards);
  for (const card of registry) {
    assert.equal(withStatus(card).status, "accepted");
    assert.equal(query({ name: card.module + "." + card.name })[0].id, card.id);
    const family = cards.find(c => c.id === card.family);
    assert.ok(family && "registry" in family && family.registry === card.id);
    if (!card.copiedFrom) continue;
    const target = cards.find(c => c.id === card.copiedFrom);
    assert.equal(target?.home, "upstream-hidden");
    assert.equal(target.fingerprint, card.fingerprint);
    assert.equal(target.name, card.name);
  }
});

test("the index rejects stale, unchecked and refused cards", () => {
  const card = registry[0];
  verifyCard(card, card);
  assert.throws(() => verifyCard({ ...card, statement: "different" }, card), /Stale/);
  assert.throws(() => verifyCard({ ...card, checked: {} }, card), /not accepted/);
  const refused = { ...card, checked: { [upstream.slice(0, 7)]: "refused" as const } };
  assert.throws(() => verifyCard(refused, card), /not accepted/);
});

test("the report gate checks assumptions, holes and kernel checks in dependencies too", () => {
  const counts = { axioms: 0, with_holes: 0, admitted_by_signature: 0 };
  const module = { name: "dependency", kernel_checked: true, counts };
  const report = {
    verdict: "accepted", exit_status: 0,
    sums: { not_admitted: 0, files_that_are_no_modules: 0, libraries_unchecked: 0 },
    trust: { assumed: [], on_trust_by_module: [] },
    modules: [module], declared: { dependency: ["fact"] },
  };
  assert.deepEqual(requireAccepted(report), report.declared);
  assert.throws(() => requireAccepted({ ...report, verdict: "refused" }));
  assert.throws(() => requireAccepted({ ...report, trust: { ...report.trust, assumed: ["axiom"] } }));
  assert.throws(() => requireAccepted({ ...report, modules: [{ ...module, kernel_checked: false }] }));
  for (const key of Object.keys(counts)) {
    const bad = { ...module, counts: { ...counts, [key]: 1 } };
    assert.throws(() => requireAccepted({ ...report, modules: [bad] }), /dependency/);
  }
});
