import { join } from 'node:path';
import {
  type Family,
  Kind,
  ownerCount,
  type Signature,
  type Source,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { records } from '../../cli/catalog/jsonl.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';

export interface Snapshot extends Signature {
  id: string;
  upstream: string;
  sources: Source[];
  witness: number | null;
  also_proved_by: number;
  expected: Pick<Upstream, 'path' | 'line' | 'name'> | null;
}

export function readSnapshot(): Snapshot[] {
  return records(join(ROOT, 'data/families.jsonl'), { unique: 'id' });
}

export function areaOf(names: string[]): string {
  if (names.some((n) => n.startsWith('native.List.') || n.startsWith('std.List.'))) return 'List';
  if (names.some((n) => n.includes('.bit_') || n.endsWith('.test_bit'))) return 'Bits';
  if (names.some((n) => n.startsWith('Prim.Native.Nat.'))) return 'Nat';
  if (names.some((n) => n.startsWith('std.Bool.'))) return 'Bool';
  return 'Other';
}

function addEvidence(target: Upstream, sources: Source[]) {
  for (const source of sources) {
    if (
      !target.sources.some(
        (s) =>
          s.repo === source.repo &&
          s.commit === source.commit &&
          s.path === source.path &&
          s.line === source.line,
      )
    ) {
      target.sources.push(source);
    }
  }
  target.also_proved_by = ownerCount(target.sources);
}

export function promoted(): Snapshot[] {
  return readJson(join(ROOT, 'data/promoted.json'));
}

export function indexEcosystem(cards: Upstream[], additions = promoted()): Family[] {
  const byLocation = new Map(cards.map((card) => [`${card.path}:${card.line}`, card]));
  return [...readSnapshot(), ...additions].map(({ expected, upstream: rattle, ...row }): Family => {
    if (rattle !== UPSTREAM || row.also_proved_by !== ownerCount(row.sources)) {
      throw new Error(`Stale snapshot or owner count for ${row.id}`);
    }
    const family = { ...row, name: row.id, rattle, checked: false, area: areaOf(row.names) };
    if (!expected) return { ...family, kind: Kind.LINK_ONLY };
    const target = byLocation.get(`${expected.path}:${expected.line}`);
    if (target?.name !== expected.name) throw new Error(`Missing reviewed target for ${row.id}`);
    addEvidence(target, row.sources);
    const matched = { ...family, area: target.area, declaration: target.id };
    return { ...matched, kind: target.kind };
  });
}
