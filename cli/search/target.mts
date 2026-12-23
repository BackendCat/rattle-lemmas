/**
 * What a query looks for, translated into the spelling and vocabulary of the index.
 * @module
 */

import { fingerprintInput } from '../catalog/syntax.mts';
import { type GoalQuery, type Query, QueryMode } from '../query/query.mts';
import { normalizeQuery, spelling } from '../query/spelling.mts';
import { isDefinitionName } from './entries.mts';
import type { SearchIndex } from './rank.mts';
import { describe, type Shape, shortName } from './shape.mts';

export interface SearchTarget {
  /** A lemma name or a part of one. */
  readonly name?: string;

  /** The shape of a pasted goal. */
  readonly shape?: Shape;

  readonly fingerprint?: string;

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
  switch (query.mode) {
    case QueryMode.NAME:
      return { name: query.name.trim(), hasNames: false, ...definitionsIn(index, []) };
    case QueryMode.USES:
      return { hasNames: true, ...definitionsIn(index, query.names) };
    case QueryMode.GOAL:
      return goalTarget(index, query);
  }
}

function goalTarget(index: SearchIndex, query: GoalQuery): SearchTarget {
  const { names, fingerprint } = query;
  const statement = normalizeQuery(query.statement ?? '');
  if (!statement) {
    return { fingerprint, hasNames: names !== undefined, ...definitionsIn(index, names ?? []) };
  }

  const shape = describe(statement, index.vocabulary, { freeProjections: true });
  const hash = index.sha256(fingerprintInput(statement, names?.map(spelling)));
  return {
    shape,
    fingerprint: fingerprint ?? hash,
    hasNames: names !== undefined,
    ...definitionsIn(index, names ?? shape.references),
    ...(!names && { names: shape.names }),
  };
}

/** Sorts definitions by whether the query gives their module. */
function definitionsIn(index: SearchIndex, words: readonly string[]) {
  const qualified = words.filter((word) => word.includes('.') && isDefinitionName(word));
  const unqualified = words.filter((word) => !word.includes('.'));
  return {
    names: new Set(words.map(spelling).filter(isDefinitionName).map(shortName)),
    definitions: new Set(qualified.map(index.origin)),
    unqualified: new Set(unqualified.map(spelling).map(shortName)),
  };
}
