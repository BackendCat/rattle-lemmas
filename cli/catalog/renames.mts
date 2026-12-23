/**
 * Lemmas of this library that have a new name. The old import, id and short name keep working.
 * `docs/MAINTAINING.md` describes the procedure.
 * @module
 */

import type { Lemma } from './card.mts';
import { lastComponent } from './syntax.mts';

export interface Rename {
  old: string;
  new: string;
  since: string;
}

export const RENAMES: Rename[] = [];

/** Finds a rename by the old id or by its last component. */
export function renamed(name: string): Rename | undefined {
  return RENAMES.find((rename) => rename.old === name || lastComponent(rename.old) === name);
}

/** The card with this id, or with the id that replaced it. */
export function findCard(byId: ReadonlyMap<string, Lemma>, id: string): Lemma | undefined {
  return byId.get(renamed(id)?.new ?? id);
}

/** The public field that tells users about a rename. */
export function renameNotice(rename: Rename | undefined) {
  return rename ? { renamedFrom: rename.old } : {};
}
