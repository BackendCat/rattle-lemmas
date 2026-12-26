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
  type Source,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { readPromoted, readSnapshot, type Snapshot } from '../harvest/reviewed-families.mts';

export function indexEcosystem(cards: Upstream[], additions = readPromoted()): Family[] {
  const byLocation = new Map(cards.map((card) => [`${card.path}:${card.line}`, card]));
  // Adaptations have a checked proof in this repository. Keep them separate from queue reviews.
  const adapted = readJson<Snapshot[]>(join(ROOT, 'data/review/adapted.json'));
  const snapshots = [...readSnapshot(), ...additions, ...adapted];
  return snapshots.map((snapshot) => familyCard(snapshot, byLocation));
}

function familyCard(snapshot: Snapshot, byLocation: Map<string, Upstream>): Family {
  const { expected, upstream: rattle, also_proved_by: alsoProvedBy, ...row } = snapshot;
  if (rattle !== UPSTREAM || alsoProvedBy !== ownerCount(row.sources)) {
    throw new Error(`Stale snapshot or owner count for ${row.id}`);
  }

  const family = {
    ...row,
    name: row.id,
    rattle,
    alsoProvedBy,
    checked: false,
    area: areaOf(row.names),
  };
  if (!expected) return { ...family, kind: Kind.LINK_ONLY };

  const target = byLocation.get(`${expected.path}:${expected.line}`);
  if (target?.name !== expected.name) {
    throw new Error(`Missing reviewed target for ${row.id}`);
  }
  return { ...family, area: target.area, declaration: target.id, kind: target.kind };
}

/** Adds the sources of each family to the lemma that it is evidence for. */
export function addEvidence(cards: Upstream[], families: Family[]) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const family of families) {
    if (family.kind === Kind.LINK_ONLY) continue;

    const target = byId.get(family.declaration)!;
    for (const source of family.sources) {
      const isKnown = target.sources.some((known) => isSameLocation(known, source));
      if (!isKnown) {
        target.sources.push(source);
      }
    }
    target.alsoProvedBy = ownerCount(target.sources);
  }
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
  if (names.some((name) => name.includes('.bit_') || name.endsWith('.test_bit'))) {
    return 'Bits';
  }
  if (names.some((name) => name.startsWith('Prim.Native.Nat.'))) {
    return 'Nat';
  }
  if (names.some((name) => name.startsWith('std.Bool.'))) {
    return 'Bool';
  }
  return 'Other';
}
