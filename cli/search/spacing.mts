/**
 * Spaces around the operators of a goal that was typed without them, as in `n+0=n`. The
 * statements of the index say which operators and names exist.
 * @module
 */

import { lastComponent, tokens } from '../catalog/syntax.mts';
import { normalizeQuery, transliterate } from '../query/spelling.mts';
import type { Entry } from './entries.mts';

/** Signs with an optional suffix, such as `+`, `*ℤ` or `≤ᶠ`. A hyphen can belong to a name. */
const OPERATOR = /^[^\p{L}\p{N}\s_.'"◌-]+[\p{Lm}\p{No}ℕℤℚℝ]*$/u;

const WORD = /[^\s(){}⦃⦄,:[\]]+/gu;

/** Returns the goal with spaces added, or `undefined` when there is nothing to separate. */
export type Spacing = (goal: string) => string | undefined;

export function createSpacing(entries: readonly Entry[], vocabulary: ReadonlySet<string>): Spacing {
  const written = new Set(entries.flatMap(({ card }) => tokens(card.statement ?? '')));
  const used = entries.flatMap(({ definitions }) => [...definitions]);
  const words = new Set([...written, ...used].map(withoutModule));
  const operators = [...words].filter((word) => OPERATOR.test(word));

  const longest = separator(operators);
  const unsuffixed = separator(operators.filter((operator) => !/[\p{L}\p{N}]/u.test(operator)));

  function isKnown(word: string): boolean {
    return /^(?:\p{L}|\p{N}+)$/u.test(word) || written.has(word) || vocabulary.has(word);
  }

  /** In `p≤ℚq` the type can end the operator or begin a name, so the known words decide. */
  function separate(word: string): string {
    // A definition can look like a term, as `π/2` does.
    if (vocabulary.has(word)) return word;

    const [first, second] = [longest, unsuffixed].map((operator) =>
      word.replace(operator, ' $& ').trim(),
    );
    const unknownIn = (text: string) => text.split(/\s+/).filter((part) => !isKnown(part)).length;
    return unknownIn(second) < unknownIn(first) ? second : first;
  }

  return (goal) => {
    const statement = normalizeQuery(goal);
    const spaced = normalizeQuery(statement.replace(WORD, separate));
    if (spaced === statement) return;

    const isAscii = goal === transliterate(goal);
    return isAscii ? transliterate(spaced) : spaced;
  };
}

/** The name of an operator as goals write it: `*` for `std.Rat.◌*◌`. */
function withoutModule(name: string): string {
  return lastComponent(name).replaceAll('◌', '');
}

/** Finds the operators in a word, except next to a character that continues a name. */
function separator(operators: readonly string[]): RegExp {
  const longestFirst = operators.toSorted((left, right) => right.length - left.length);
  const alternatives = longestFirst.map((operator) =>
    operator.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&'),
  );
  return new RegExp(`(?<![-_.◌])(?:${alternatives.join('|')})(?![-_.'◌])`, 'gu');
}
