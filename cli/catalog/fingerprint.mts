/**
 * The hash that identifies a statement, and the names that go into it. It stands apart from
 * `card.mts`, because the search also runs in a browser, which has no `node:crypto`.
 * @module
 */

import { createHash } from 'node:crypto';
import type { Signature } from './card.mts';
import { fingerprintInput, mentioned, normalize } from './syntax.mts';

/**
 * Describes a statement for the index.
 *
 * @param definitions - The qualified name of each definition that the file imports.
 */
export function signature(
  statement: string,
  definitions?: ReadonlyMap<string, string>,
): Signature & { statement: string } {
  const names = mentioned(normalize(statement)).map((name) => definitions?.get(name) ?? name);
  return { statement, names, fingerprint: fingerprint(statement, names) };
}

export function fingerprint(statement: string, names?: string[]): string {
  return sha256(fingerprintInput(statement, names));
}

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}
