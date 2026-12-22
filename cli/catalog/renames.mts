/**
 * Lemmas of this library that have a new name. The old import, id and short name keep working.
 * `docs/MAINTAINING.md` describes the procedure.
 * @module
 */

import { lastComponent } from '../query/syntax.mts';

export interface Rename {
  old: string;
  new: string;

  /** The version that introduced the new name. */
  version: string;
}

export const RENAMES: Rename[] = [];

/** Finds a rename by the old id or by its last component. */
export function renamed(name: string): Rename | undefined {
  return RENAMES.find((rename) => rename.old === name || lastComponent(rename.old) === name);
}

/** The public field that tells users about a rename. */
export function renameNotice(rename: Rename | undefined) {
  return rename ? { renamedFrom: rename.old } : {};
}
