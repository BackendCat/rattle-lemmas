/**
 * The families that a review has settled: the first ones, from before the queue, and those
 * whose proof was copied into the library, with the ids that their lemmas have now.
 * @module
 */

import { join } from 'node:path';
import type { Signature, Source, Upstream } from '../../cli/catalog/card.mts';
import { records } from '../../cli/catalog/jsonl.mts';
import { renamed } from '../../cli/catalog/renames.mts';
import { ROOT, readJson } from '../../cli/paths.mts';

export const SAME_PARTS = 'list.same_parts';
export const APPEND_INJ = 'std.List.append_inj';

/** The review ledger preserves the exact import and proof recorded at discovery. */
export const MOVED = new Map([
  ['elem.is_found', 'rattle_lemmas.List.get_or-of-get_elem?'],
  ['elem.at_dropped', 'rattle_lemmas.Elem.get_elem?-drop'],
  ['elem.at_map', 'rattle_lemmas.Elem.get_elem?-map'],
  ['endian.joined_again', 'rattle_lemmas.Endian.of_little_endian-little_endian'],
  [SAME_PARTS, APPEND_INJ],
]);

/** A family as `data/review/families.jsonl` stores it. */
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
  return records(join(ROOT, 'data/review/families.jsonl'), { unique: 'id' });
}

/** The families whose proof was copied into the library. */
export function readPromoted(): Snapshot[] {
  return readJson(join(ROOT, 'data/review/promoted.json'));
}

/** The present id of a library lemma that a review recorded under an older one. */
export function reviewedId(id: string) {
  const original = MOVED.get(id) ?? qualified(id);
  return renamed(original)?.new ?? original;
}

export function qualified(id: string) {
  return id.startsWith('rattle_lemmas.')
    ? id
    : `rattle_lemmas.${id[0].toUpperCase()}${id.slice(1)}`;
}
