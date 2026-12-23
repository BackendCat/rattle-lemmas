/**
 * Links the reviewed families, proofs of one statement by several people, to the lemmas of
 * Rattle that they are evidence for.
 * @module
 */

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

/** A family as `data/families.jsonl` stores it. */
export interface Snapshot extends Signature {
  id: string;
  upstream: string;
  sources: Source[];
  witness: number | null;
  also_proved_by: number;

  /** The lemma of Rattle with the same statement, found in review. */
  expected: Pick<Upstream, 'path' | 'line' | 'name'> | null;
}

export function readSnapshot(): Snapshot[] {
  return records(join(ROOT, 'data/families.jsonl'), { unique: 'id' });
}

/** The families whose proof was copied into the library. */
export function readPromoted(): Snapshot[] {
  return readJson(join(ROOT, 'data/promoted.json'));
}

/** Returns the families, and adds their sources to the matching Rattle lemmas. */
export function indexEcosystem(cards: Upstream[], additions = readPromoted()): Family[] {
  const byLocation = new Map(cards.map((card) => [`${card.path}:${card.line}`, card]));
  const snapshots = [...readSnapshot(), ...additions];
  return snapshots.map((snapshot) => familyOf(snapshot, byLocation));
}

function familyOf(snapshot: Snapshot, byLocation: Map<string, Upstream>): Family {
  const { expected, upstream: rattle, ...row } = snapshot;
  if (rattle !== UPSTREAM || row.also_proved_by !== ownerCount(row.sources)) {
    throw new Error(`Stale snapshot or owner count for ${row.id}`);
  }

  const family = { ...row, name: row.id, rattle, checked: false, area: areaOf(row.names) };
  if (!expected) return { ...family, kind: Kind.LINK_ONLY };

  const target = byLocation.get(`${expected.path}:${expected.line}`);
  if (target?.name !== expected.name) throw new Error(`Missing reviewed target for ${row.id}`);
  addEvidence(target, row.sources);
  return { ...family, area: target.area, declaration: target.id, kind: target.kind };
}

function addEvidence(target: Upstream, sources: Source[]) {
  for (const source of sources) {
    const isKnown = target.sources.some((known) => isSameLocation(known, source));
    if (!isKnown) target.sources.push(source);
  }
  target.also_proved_by = ownerCount(target.sources);
}

function isSameLocation(left: Source, right: Source): boolean {
  return (
    left.repo === right.repo &&
    left.commit === right.commit &&
    left.path === right.path &&
    left.line === right.line
  );
}

/** The area of the index for a statement with these names. */
export function areaOf(names: string[]): string {
  if (names.some((name) => name.startsWith('native.List.') || name.startsWith('std.List.'))) {
    return 'List';
  }
  if (names.some((name) => name.includes('.bit_') || name.endsWith('.test_bit'))) return 'Bits';
  if (names.some((name) => name.startsWith('Prim.Native.Nat.'))) return 'Nat';
  if (names.some((name) => name.startsWith('std.Bool.'))) return 'Bool';
  return 'Other';
}
