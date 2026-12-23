/**
 * The shape of a statement: what is left when variable names, binder grouping and notation
 * no longer matter. Two statements are compared by their shapes in `closeness.mts`.
 * @module
 */

import {
  ARROW,
  DIFFERS,
  depthChange,
  EMPTY_TYPE,
  EQUALS,
  EQUIVALENT,
  isVariable,
  lastComponent,
  mentioned,
  NOT,
  NormalForm,
  normalize,
  opens,
} from '../catalog/syntax.mts';

/** Reorienting equations doubles the variants of a statement, so long chains stop here. */
const MAX_ORIENTATIONS = 16;

/** Constructors that people write in two ways, by the spelling used for comparison. */
const CONSTRUCTOR_NAMES: ReadonlyMap<string, string> = new Map([
  ['Some', 'some'],
  ['None', 'none'],
  ['zero', '0'],
]);

/** A proposition as words. Variables are written `$1`, `$2` and so on. */
type Words = readonly string[];

/** A statement in several readings, each more tolerant than the one before. */
export interface Shape {
  /** The whole statement with numbered variables, binders included. */
  readonly text: string;

  /** Premises and conclusion, however their binders are grouped. */
  readonly pattern: string;

  /** The same for either orientation of every equation. */
  readonly mirrored: string;

  /** The same for any order of the premises. */
  readonly reordered: string;

  /** The same without parentheses. */
  readonly flat: string;

  /** For an equivalence, `mirrored` of each implication it proves. */
  readonly directions: readonly string[];

  /** The conclusion alone, for lemmas that prove the same fact from other premises. */
  readonly conclusionPattern: string;

  /** Short names of the definitions in premises and conclusion. */
  readonly names: ReadonlySet<string>;

  /** Short names of all definitions, including those in the types of binders. */
  readonly allNames: ReadonlySet<string>;

  /** The names as written, where the module can still tell two definitions apart. */
  readonly references: readonly string[];

  /** Premises and conclusion word by word, for matching holes and free variables. */
  readonly words: Words;

  /** The conclusion word by word. */
  readonly conclusionWords: Words;

  readonly hasPremises: boolean;
}

interface ShapeOptions {
  /** A pasted goal can project a field from a free variable, as in `item.length`. */
  readonly freeProjections?: boolean;
}

/**
 * Reads the shape of a statement in AnTT spelling.
 *
 * @param vocabulary - Definitions of the index. Other names never count as shared vocabulary.
 */
export function describe(
  statement: string,
  vocabulary?: ReadonlySet<string>,
  { freeProjections = false }: ShapeOptions = {},
): Shape {
  const words = normalize(statement, NormalForm.SEARCH);
  const parts = propositions(words);
  const premises = parts.slice(0, -1);
  const conclusion = parts.at(-1) ?? [];

  const references = mentioned(words).filter((name) => isKnown(name, vocabulary));
  const allNames = new Set(references.map(shortName));
  const names = new Set(mentioned(parts.flat()).filter((name) => allNames.has(name)));
  const terms = freeProjections ? withFreeProjections(words, vocabulary) : parts;

  return {
    text: words.join(' '),
    pattern: pattern(parts),
    mirrored: mirrored(parts),
    reordered: pattern([conclusion, ...inFixedOrder(premises)]),
    flat: pattern(parts.map(withoutParentheses)),
    directions: directions(premises, conclusion),
    conclusionPattern: pattern([conclusion]),
    names,
    allNames,
    references: references.filter((name) => names.has(shortName(name))),
    words: terms.flatMap((part, i) => (i === 0 ? part : [ARROW, ...part])),
    conclusionWords: conclusion,
    hasPremises: premises.length > 0,
  };
}

/** The last component of a name, with one spelling for each constructor. */
export function shortName(name: string): string {
  if (isVariable(name)) return name;

  const last = lastComponent(name) || name;
  return CONSTRUCTOR_NAMES.get(last) ?? last;
}

/**
 * Checks qualification before shortening. A projection or an unknown module can have
 * the same last component as an indexed definition.
 */
function isKnown(name: string, vocabulary?: ReadonlySet<string>): boolean {
  if (!vocabulary) return true;
  return vocabulary.has(name.includes('.') ? name : shortName(name));
}

/** Splits a statement into premises and a conclusion, leaving out what only binds names. */
function propositions(words: Words): Words[] {
  const parts = splitAt(words, ARROW)
    .filter((part) => !isBinder(part))
    .map(canonical);
  const premise = parts.at(-2);
  const conclusion = parts.at(-1);
  if (!premise || conclusion?.join(' ') !== EMPTY_TYPE || !isEquation(premise)) return parts;

  // An equation that implies the empty type is an inequality.
  const inequality = premise.map((word) => (word === EQUALS ? DIFFERS : word));
  return [...parts.slice(0, -2), inequality];
}

/** Splits at a word outside all brackets. */
function splitAt(words: Words, separator: string): Words[] {
  const parts: Words[] = [];
  let depth = 0;
  let start = 0;

  for (const [i, word] of words.entries()) {
    depth += depthChange(word);
    if (depth === 0 && word === separator) {
      parts.push(words.slice(start, i));
      start = i + 1;
    }
  }

  parts.push(words.slice(start));
  return parts;
}

/** Whether a part consists of binder groups such as `(x y : A)` or `{l}`. */
function isBinder(words: Words): boolean {
  let depth = 0;
  let start = 0;

  for (const [i, word] of words.entries()) {
    if (depth === 0 && !opens(word)) return false;
    depth += depthChange(word);
    if (depth > 0) continue;

    if (!bindsNames(words.slice(start, i))) return false;
    start = i + 1;
  }

  return depth === 0;
}

/** A group binds variables, and only braces may leave out their type. */
function bindsNames([bracket, first = '', ...rest]: Words): boolean {
  return isVariable(first) && (rest.includes(':') || bracket === '{');
}

/** Rewrites notation that has a longer or shorter form with the same meaning. */
function canonical(words: Words): Words {
  const text = withoutOuterParentheses(words)
    .map(shortName)
    .join(' ')
    .replace(/\( suc (\S+) \)/g, '( $1 + 1 )')
    .replace(/\( (\S+) \u2237 \[ \] \)/g, '[ $1 ]')
    .replace(/(\S+) \u2261 (\S+) \u2192 \u22a5/g, '$1 \u2262 $2')
    .replace(/\u00ac \( (\S+) \u2261 (\S+) \)/g, '$1 \u2262 $2');
  return expandPath(text.split(' '));
}

/** Writes `Path T a b` as the infix equation, which leaves the type implicit. */
function expandPath(words: Words): Words {
  const isNegated = words[0] === NOT;
  const [head, ...rest] = isNegated ? words.slice(1) : words;
  const operands = head === 'Path' ? splitOperands(rest) : [];
  if (operands.length !== 3) return words;

  const [, left, right] = operands.map(withoutOuterParentheses);
  return [...left, isNegated ? DIFFERS : EQUALS, ...right];
}

/** Splits an application into operands, each a word or a bracketed group. */
function splitOperands(words: Words): Words[] {
  const operands: string[][] = [];
  let depth = 0;

  for (const word of words) {
    if (depth === 0) {
      operands.push([]);
    }
    operands.at(-1)?.push(word);
    depth += depthChange(word);
  }

  return operands;
}

function withoutOuterParentheses(words: Words): Words {
  let term = words;
  while (isParenthesized(term)) {
    term = term.slice(1, -1);
  }
  return term;
}

/** Whether the first parenthesis closes at the very end, unlike in `(a) + (b)`. */
function isParenthesized(words: Words): boolean {
  if (words[0] !== '(' || words.at(-1) !== ')') return false;

  let depth = 0;
  return words.slice(0, -1).every((word) => {
    depth += depthChange(word);
    return depth > 0;
  });
}

function withoutParentheses(words: Words): Words {
  return words.filter((word) => word !== '(' && word !== ')');
}

/** Numbers variables by first use, independently of how the statement binds them. */
function pattern(parts: readonly Words[]): string {
  const numbers = new Map<string, number>();

  function numbered(word: string): string {
    if (!isVariable(word)) return word;
    if (!numbers.has(word)) {
      numbers.set(word, numbers.size);
    }
    return `$${numbers.get(word)}`;
  }

  return parts.map((part) => part.map(numbered).join(' ')).join(` ${ARROW} `);
}

/** One representative for all orientations of the equations. */
function mirrored(parts: readonly Words[]): string {
  let variants: Words[][] = [[]];
  for (const part of parts) {
    const options = variants.length < MAX_ORIENTATIONS ? orientations(part) : [part];
    variants = variants.flatMap((variant) => options.map((option) => [...variant, option]));
  }

  return variants.map(pattern).sort()[0];
}

function orientations(part: Words): Words[] {
  if (!isEquation(part)) return [part];

  const [left, right] = splitAt(part, EQUALS).map(withoutOuterParentheses);
  return [
    [...left, EQUALS, ...right],
    [...right, EQUALS, ...left],
  ];
}

function isEquation(part: Words): boolean {
  return splitAt(part, EQUALS).length === 2;
}

/** An equivalence proves both directions, with any premises it already has. */
function directions(premises: readonly Words[], conclusion: Words): string[] {
  const sides = splitAt(conclusion, EQUIVALENT).map(canonical);
  if (sides.length !== 2) return [];
  return [sides, sides.toReversed()].map((pair) => mirrored([...premises, ...pair]));
}

/** Any fixed order will do, as long as it does not depend on how the premises were written. */
function inFixedOrder(premises: readonly Words[]): Words[] {
  return premises.toSorted((left, right) => pattern([left]).localeCompare(pattern([right])));
}

/**
 * Marks the base of a free projection as a variable. A known definition and a module alias
 * such as `List` or `N` keep the ordinary comparison by short name.
 */
function withFreeProjections(words: Words, vocabulary?: ReadonlySet<string>): Words[] {
  const isFreeProjection = (word: string) =>
    word.includes('.') && !/^[$\p{Lu}]/u.test(word) && !vocabulary?.has(word);
  return propositions(words.map((word) => (isFreeProjection(word) ? `$${word}` : word)));
}
