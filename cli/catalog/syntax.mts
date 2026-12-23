/**
 * The syntax of AnTT statements as far as search needs it: words, brackets, and which names
 * are only variables. Fingerprints and shapes are built on the normalized words.
 * @module
 */

export const ARROW = '\u2192';
export const EQUIVALENT = '\u2194';
export const EQUALS = '\u2261';
export const DIFFERS = '\u2262';
export const NOT = '\u00ac';
export const EMPTY_TYPE = '\u22a5';
const LAMBDA = '\u03bb';
const FORALL = '\u2200';

const OPENING = '({[\u2983';
const CLOSING = ')}]\u2984';
const PUNCTUATION = `${OPENING}${CLOSING},:._=`;

/** Splits a statement at spaces and brackets. Operators are words too. */
export function tokens(text: string): string[] {
  return text.match(/[(){}\u2983\u2984,[\]:]|[^\s(){}\u2983\u2984,[\]:]+/gu) ?? [];
}

export function opens(word: string): boolean {
  return OPENING.includes(word);
}

export function closes(word: string): boolean {
  return CLOSING.includes(word);
}

/** What a word adds to the bracket depth. */
export function depthChange(word: string): number {
  if (opens(word)) return 1;
  return closes(word) ? -1 : 0;
}

/** A name without its module. */
export function lastComponent(name: string): string {
  return name.split('.').at(-1) ?? name;
}

export const NormalForm = {
  /** Stored in the index, the snapshots and the reviewed answers, so it can never change. */
  FINGERPRINT: 'fingerprint',

  /** Understands more ways to bind a name: quantifiers, `let` and lambdas with groups. */
  SEARCH: 'search',
} as const;
export type NormalForm = (typeof NormalForm)[keyof typeof NormalForm];

type Scope = ReadonlyMap<string, string>;

/** A pass over the words of a statement that numbers its variables. */
interface Numbering {
  readonly words: readonly string[];
  readonly isSearch: boolean;

  lastVariableNumber: number;

  /** The variable for each name that is bound here. */
  scope: Scope;

  /** The scopes to return to at the next closing brackets. */
  readonly outerScopes: Scope[];

  /** Positions of braces that bind bare names, as in `λ {x} y → ...`. */
  readonly bindingBraces: Set<number>;

  /** Names bound by `let` whose `in` is still to come. */
  readonly pendingLets: PendingLet[];
}

interface PendingLet {
  readonly name: string;
  readonly variable: string;
}

/** Replaces bound names with `$1`, `$2` and so on, in the order in which they are bound. */
export function normalize(statement: string, form: NormalForm = NormalForm.FINGERPRINT): string[] {
  const words = tokens(statement);
  const numbering: Numbering = {
    words,
    isSearch: form === NormalForm.SEARCH,
    lastVariableNumber: 0,
    scope: new Map(),
    outerScopes: [],
    bindingBraces: new Set(),
    pendingLets: [],
  };
  return words.map((_, position) => normalizeWord(numbering, position));
}

function normalizeWord(numbering: Numbering, position: number): string {
  const { words, isSearch, outerScopes } = numbering;
  const word = words[position];

  if (opens(word)) {
    enterGroup(numbering, position);
  } else if (closes(word) && outerScopes.length > 0) {
    numbering.scope = outerScopes.pop() ?? numbering.scope;
  } else if (isSearch && words[position - 1] === 'let') {
    return declareLet(numbering, word);
  } else if (isSearch && word === 'in') {
    finishLet(numbering);
  } else if (word === LAMBDA || (isSearch && word === FORALL)) {
    bind(numbering, bareParameters(numbering, position));
  }

  return withVariable(word, numbering.scope);
}

/** Replaces a bound name and keeps what is projected from it, as in `$1.length`. */
function withVariable(word: string, scope: Scope): string {
  const [name, ...projections] = word.split('.');
  const variable = scope.get(name);
  return variable ? [variable, ...projections].join('.') : word;
}

function bind(numbering: Numbering, names: readonly string[]) {
  const scope = new Map(numbering.scope);
  for (const name of names) {
    if (name !== '_') {
      scope.set(name, nextVariable(numbering));
    }
  }
  numbering.scope = scope;
}

function nextVariable(numbering: Numbering): string {
  numbering.lastVariableNumber++;
  return `$${numbering.lastVariableNumber}`;
}

/** Whether a normalized word is a variable or a projection from one. */
export function isVariable(word: string): boolean {
  return word.startsWith('$');
}

/** The names of a binder group stay bound after its closing bracket. */
function enterGroup(numbering: Numbering, start: number) {
  const { words, isSearch, bindingBraces, outerScopes } = numbering;

  const startsPremise = start === 0 || words[start - 1] === ARROW;
  const bindsBareNames = startsPremise || bindingBraces.has(start);
  const end = binderEnd(words, start, bindsBareNames);

  // In `{x} {y}` the second brace binds like the first.
  if (isSearch && end > start && words[end] === '}') {
    bindingBraces.add(end + 1);
  }

  bind(numbering, words.slice(start + 1, end));
  outerScopes.push(numbering.scope);
}

/**
 * Returns the index of the colon or brace that ends the names of a binder group, or the
 * start when the group binds nothing. Only some braces bind names without a type: universe
 * parameters and implicit parameters of a lambda.
 */
function binderEnd(words: readonly string[], start: number, bindsBareNames: boolean): number {
  let end = start + 1;
  while (end < words.length && depthChange(words[end]) === 0 && words[end] !== ':') {
    end++;
  }
  if (words[end] === ':') return end;

  const isBareGroup = words[start] === '{' && words[end] === '}';
  return isBareGroup && bindsBareNames ? end : start;
}

/**
 * The parameters without brackets between a lambda or quantifier and its body. Groups among
 * them are bound when the pass reaches them.
 */
function bareParameters(numbering: Numbering, start: number): string[] {
  const { words, isSearch, bindingBraces } = numbering;

  const bodyMarks = words[start] === FORALL ? ['.', ':', ARROW, ','] : ['.', ':', ARROW];
  const parameters: string[] = [];

  let depth = 0;
  for (let position = start + 1; position < words.length; position++) {
    const word = words[position];

    if (isSearch && (depth > 0 || opens(word))) {
      if (depth === 0 && word === '{') {
        bindingBraces.add(position);
      }
      depth += depthChange(word);
      continue;
    }

    if (opens(word) || closes(word) || word === LAMBDA) return [];
    if (isSearch && bodyMarks.includes(word)) return parameters;
    if (word.endsWith('.')) return [...parameters, word.slice(0, -1)];

    parameters.push(word);
  }
  return [];
}

/** A `let` is not recursive, so its initializer still sees the outer name. */
function declareLet(numbering: Numbering, name: string): string {
  const variable = nextVariable(numbering);
  numbering.pendingLets.push({ name, variable });
  return variable;
}

function finishLet(numbering: Numbering) {
  const pending = numbering.pendingLets.pop();
  if (pending) {
    numbering.scope = new Map(numbering.scope).set(pending.name, pending.variable);
  }
}

/** The names a normalized statement mentions, without its variables. */
export function mentioned(words: readonly string[]): string[] {
  return [...new Set(words.filter(isName))].sort();
}

function isName(word: string): boolean {
  if (PUNCTUATION.includes(word) || [ARROW, LAMBDA, 'Type'].includes(word)) return false;
  return !/^(?:\$\d+|\d+$)/.test(word);
}

/** The text that a fingerprint is the hash of. */
export function fingerprintInput(statement: string, names?: readonly string[]): string {
  const words = normalize(statement);
  const definitions = new Set(names ?? mentioned(words));
  return JSON.stringify([words, [...definitions].sort()]);
}
