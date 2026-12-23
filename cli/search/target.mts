/**
 * What a query looks for, translated into the spelling and vocabulary of the index.
 * @module
 */

import { fingerprintInput } from '../catalog/syntax.mts';
import type { Query } from '../query/query.mts';
import { normalizeQuery, spelling } from '../query/spelling.mts';
import { type Entry, isDefinitionName } from './entries.mts';
import type { SearchIndex } from './rank.mts';
import { describe, type Shape, shortName } from './shape.mts';

export interface SearchTarget {
  /** A lemma name, or a part of one when `named` is missing. */
  readonly name: string | undefined;

  /** The entries that answer to exactly this name. */
  readonly named: readonly Entry[] | undefined;

  /** The shape of a pasted goal. */
  readonly shape: Shape | undefined;

  readonly fingerprint: string | undefined;

  /** The caller listed definitions, in place of those that the goal mentions. */
  readonly hasNames: boolean;

  /** Short names of the definitions. */
  readonly names: ReadonlySet<string>;

  /** The definitions given with their module, under their original names. */
  readonly definitions: ReadonlySet<string>;

  /** Short names of the definitions given without a module. */
  readonly unqualified: ReadonlySet<string>;
}

export function createTarget(index: SearchIndex, query: Query): SearchTarget {
  const name = query.name?.trim() ?? '';
  const named = index.byName.get(name) ?? index.byName.get(index.origin(name));

  const statement = normalizeQuery(query.statement ?? '');
  const shape = statement
    ? describe(statement, index.vocabulary, { freeProjections: true })
    : undefined;
  const statementHash =
    statement && index.sha256(fingerprintInput(statement, query.names?.map(spelling)));

  const words = query.names ?? shape?.references ?? [];
  const qualified = words.filter((word) => word.includes('.') && isDefinitionName(word));
  const unqualified = words.filter((word) => !word.includes('.'));
  const names = query.names?.map(spelling).filter(isDefinitionName).map(shortName);

  return {
    name: named || isDefinitionName(name) ? name : undefined,
    named,
    shape,
    fingerprint: query.fingerprint ?? (statementHash || undefined),
    hasNames: query.names !== undefined,
    names: new Set(names ?? shape?.names),
    definitions: new Set(qualified.map(index.origin)),
    unqualified: new Set(unqualified.map(spelling).map(shortName)),
  };
}
