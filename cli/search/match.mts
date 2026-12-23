/**
 * Word by word matching of a pasted goal against a lemma. Holes and free variables of the goal
 * can stand for the parameters of the lemma, which an exact comparison of shapes would miss.
 * @module
 */

import { depthChange, EQUALS, isVariable } from '../catalog/syntax.mts';

const HOLE = /^(?:_|\?\d*)$/;
const NAME = /^(?:\$\d+|[\p{L}_][\p{L}\p{N}_'?-]*)$/u;

/** How a lemma matched the query, from the strongest evidence to the weakest. */
export const Match = { EXACT: 'exact', SHAPE: 'shape', NAMES: 'names' } as const;
export type Match = (typeof Match)[keyof typeof Match];

/**
 * Whether the words of a goal fit those of a lemma, whose parameters are written `$1`.
 *
 * @param isPartial - The lemma has premises that the goal does not mention, so a goal that
 *   would fit almost anything, such as `a = b`, is not enough.
 */
export function fits(goal: readonly string[], lemma: readonly string[], isPartial: boolean) {
  const hasHoles = goal.some(isHole);
  if (!hasHoles && goal.length !== lemma.length) return false;

  const parameters = new Map<string, string>();
  let isSpecific = hasHoles || new Set(goal).size < goal.length;
  let position = 0;

  for (const [i, word] of goal.entries()) {
    const target = lemma[position];
    if (!target) return false;

    if (isHole(word)) {
      const next = goal[i + 1];
      if (!next) return true;
      position = skipTerm(lemma, position, isFlexible(next) ? undefined : next);
      continue;
    }

    if (isVariable(target)) {
      if (!isFlexible(word) && !isVariable(word)) return false;
      if (projection(word) !== projection(target)) return false;
      if (!bind(parameters, word, target)) return false;
      if (projection(word)) {
        isSpecific = true;
      }
    } else {
      if (word !== target || parameters.has(word)) return false;
      if (word !== EQUALS) {
        isSpecific = true;
      }
    }
    position++;
  }

  return position === lemma.length && (isSpecific || !isPartial);
}

export function isHole(word: string): boolean {
  return HOLE.test(word);
}

/** Only the lemma tells which names are parameters. A free `f` can also be a literal `f`. */
function isFlexible(word: string): boolean {
  return isHole(word) || (NAME.test(word) && word !== 'Type');
}

/** The fields read from a variable, as `.length` in `$1.length`. */
function projection(word: string): string {
  const dot = word.indexOf('.');
  return dot < 0 ? '' : word.slice(dot);
}

/** Each variable stands for one parameter, and no two variables share a parameter. */
function bind(parameters: Map<string, string>, variable: string, parameter: string): boolean {
  const bound = parameters.get(variable);
  if (bound) return bound === parameter;
  if ([...parameters.values()].includes(parameter)) return false;

  parameters.set(variable, parameter);
  return true;
}

/**
 * The position after the term that a hole stands for: one word or group, or everything
 * up to the delimiter. The scan stays linear even for a long string of holes.
 */
function skipTerm(words: readonly string[], start: number, delimiter?: string): number {
  let depth = 0;
  for (let i = start; i < words.length; i++) {
    const isBoundary = i > start && depth === 0;
    if (isBoundary && (!delimiter || words[i] === delimiter)) return i;

    depth += depthChange(words[i]);
    if (depth < 0) break;
  }

  return words.length;
}
