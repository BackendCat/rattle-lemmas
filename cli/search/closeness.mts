/**
 * How close a pasted goal is to a statement of the index, judged by their shapes.
 * @module
 */

import type { Entry } from './entries.mts';
import { fits } from './match.mts';
import type { Shape } from './shape.mts';

/** A larger number wins the ranking. The values matter only in relation to each other. */
export const Closeness = {
  SAME_TEXT: 6,
  SAME_PATTERN: 5,
  SAME_PATTERN_IN_EXAMPLE: 4.5,
  MIRRORED_EQUATIONS: 4,
  REORDERED_PREMISES: 3,
  ONE_DIRECTION: 2,
  REGROUPED: 1,
  CONCLUSION_ONLY: 0.5,
  NONE: 0,
} as const;
export type Closeness = (typeof Closeness)[keyof typeof Closeness];

export function closenessTo(goal: Shape, { shape, application }: Entry): Closeness {
  if (!shape) return Closeness.NONE;
  const closeness = compareShapes(goal, shape);
  if (closeness !== Closeness.NONE) return closeness;

  // Lemmas often have premises that a bare goal does not mention.
  const isPartial = shape.hasPremises && !goal.hasPremises;
  if (!fits(goal.words, isPartial ? shape.conclusionWords : shape.words, isPartial)) {
    return Closeness.NONE;
  }
  if (isPartial) {
    return Closeness.CONCLUSION_ONLY;
  }
  return application ? Closeness.SAME_PATTERN_IN_EXAMPLE : Closeness.SAME_PATTERN;
}

/** The strongest likeness comes first, and a pair can have several. */
export function compareShapes(goal: Shape, candidate: Shape): Closeness {
  if (goal.text === candidate.text) return Closeness.SAME_TEXT;
  if (goal.pattern === candidate.pattern) return Closeness.SAME_PATTERN;
  if (goal.mirrored === candidate.mirrored) return Closeness.MIRRORED_EQUATIONS;
  if (goal.reordered === candidate.reordered) return Closeness.REORDERED_PREMISES;
  if (candidate.directions.includes(goal.mirrored)) return Closeness.ONE_DIRECTION;
  if (goal.flat === candidate.flat) return Closeness.REGROUPED;
  return Closeness.NONE;
}
