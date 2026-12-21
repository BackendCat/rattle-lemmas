import { join } from "node:path";
import { readSnapshot, type Snapshot } from "./index-ecosystem.mts";
import { readJson, root } from "./paths.mts";
import { transliterate } from "./spelling.mts";
import { createQuery, readIndex } from "./query.mts";

const cards = readIndex();
const query = createQuery(cards);
const rows = readSnapshot().filter(row => row.expected);
if (rows.length !== 123) throw new Error("Expected all 123 covered families");

interface Witness {
  id: string;
  witness: number;
  statement: string;
}

function secondOwners(): Snapshot[] {
  const extra = readJson<Witness[]>(join(root, "data/holdout.json"));
  if (new Set(extra.map(w => w.id)).size !== 89 || extra.length !== 89) {
    throw new Error("Expected 89 independent second-owner queries");
  }
  return extra.map(({ id, witness, statement }) => {
    const row = rows.find(r => r.id === id);
    const source = row?.sources[witness];
    if (!row || row.witness === null || !source || !["MIT", "Apache-2.0"].includes(source.licence ?? "") ||
        source.repo.split("/")[0] === row.sources[row.witness].repo.split("/")[0]) {
      throw new Error("Invalid second witness for " + id);
    }
    return { ...row, statement, witness };
  });
}

function rate(n: number, total: number): string {
  return n + "/" + total + " (" + (100 * n / total).toFixed(1) + "%)";
}

function score(row: Snapshot) {
  const expected = row.expected!;
  const declaration = cards.find(c => "path" in c && c.path === expected.path &&
    c.line === expected.line && c.name === expected.name);
  if (!declaration) throw new Error("Missing upstream target for " + row.id);
  const target = declaration.home === "upstream-hidden"
    ? cards.find(c => c.home === "registry" && c.copiedFrom === declaration.id &&
        c.fingerprint === declaration.fingerprint && c.checked[c.upstream.slice(0, 7)] === "accepted")
    : declaration;
  if (!target) throw new Error("Missing checked copy for " + declaration.id);
  const answers = query(row.statement
    ? { statement: row.statement }
    : { names: row.names, fingerprint: row.fingerprint });
  const rank = answers.findIndex(answer => answer.id === target.id) + 1;
  const equivalent = answers.findIndex(answer => !!target.import && answer.import === target.import) + 1;
  return { id: row.id, target, rank, equivalent, first: answers[0]?.id ?? "(no result)" };
}

function evaluate(label: string, cases: Snapshot[], listMisses = true) {
  const results = cases.map(score);
  const misses = results.filter(r => !r.target.import || r.rank !== 1);
  console.log(label);
  const copies = results.filter(r => r.target.home === "registry");
  if (copies.length) {
    console.log("Hidden targets with a top-5 registry import", rate(copies.filter(r => r.rank).length, copies.length));
  }
  for (const k of [5, 1]) {
    const hits = results.filter(r => r.rank > 0 && r.rank <= k);
    const imports = results.filter(r => r.equivalent > 0 && r.equivalent <= k);
    console.log("Top-" + k, "strict", rate(hits.length, results.length),
      "| import-equivalent", rate(imports.length, results.length));
  }
  if (!listMisses) return;
  console.log("All top-1 import misses (" + misses.length + "). A dash means outside the top five.");
  console.log("Family | Target visibility | Target rank | Expected | First answer");
  for (const { id, target, rank, first } of misses) {
    console.log([id, target.home, rank || "-", target.id, first].join(" | "));
  }
  console.log();
}

const holdout = secondOwners();
const different = holdout.filter(w => w.statement !== rows.find(r => r.id === w.id)!.statement);
evaluate("Second-owner holdout (same families)", holdout);
evaluate("ASCII second-owner holdout", holdout.map(row => ({ ...row, statement: transliterate(row.statement!) })), false);
evaluate("Second-owner subset with different text (misses listed above)", different, false);
evaluate("Original permissive statement queries", rows.filter(r => r.statement !== null));
evaluate("Link-only queries by names and fingerprint", rows.filter(r => r.statement === null));
