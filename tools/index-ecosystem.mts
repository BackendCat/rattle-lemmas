import { join } from "node:path";
import { ownerCount, type Family, type Signature, type Source, type Upstream } from "./card.ts";
import { readJson, root, upstream } from "./paths.mts";

export interface Snapshot extends Signature {
  id: string;
  upstream: string;
  sources: Source[];
  witness: number | null;
  also_proved_by: number;
  expected: Pick<Upstream, "path" | "line" | "name"> | null;
}

export function readSnapshot(): Snapshot[] {
  return readJson(join(root, "data/families.json"));
}

export function areaOf(names: string[]): string {
  if (names.some(n => n.startsWith("native.List.") || n.startsWith("std.List."))) return "List";
  if (names.some(n => n.includes(".bit_") || n.endsWith(".test_bit"))) return "Bits";
  if (names.some(n => n.startsWith("Prim.Native.Nat."))) return "Nat";
  if (names.some(n => n.startsWith("std.Bool."))) return "Bool";
  return "Other";
}

function addEvidence(target: Upstream, sources: Source[]) {
  for (const source of sources) {
    if (!target.sources.some(s => s.repo === source.repo && s.commit === source.commit &&
        s.path === source.path && s.line === source.line)) target.sources.push(source);
  }
  target.also_proved_by = ownerCount(target.sources);
}

export function promoted(): Snapshot[] {
  return readJson(join(root, "data/promoted.json"));
}

export function indexEcosystem(cards: Upstream[], additions = promoted()): Family[] {
  const byLocation = new Map(cards.map(card => [card.path + ":" + card.line, card]));
  return [...readSnapshot(), ...additions].map(({ expected, ...row }): Family => {
    if (row.upstream !== upstream || row.also_proved_by !== ownerCount(row.sources)) {
      throw new Error("Stale snapshot or owner count for " + row.id);
    }
    const family = { ...row, name: row.id, checked: {}, area: areaOf(row.names) };
    if (!expected) return { ...family, home: "link-only" };
    const target = byLocation.get(expected.path + ":" + expected.line);
    if (target?.name !== expected.name) throw new Error("Missing reviewed target for " + row.id);
    addEvidence(target, row.sources);
    const matched = { ...family, area: target.area, match: target.id };
    return target.home === "upstream"
      ? { ...matched, home: "upstream", publicRoute: target.publicRoute, import: target.import, mount: target.mount }
      : { ...matched, home: "upstream-hidden" };
  });
}
