/**
 * The syntax of AnTT statements as far as search needs it: words, brackets, and which names
 * are only variables. Fingerprints and shapes are built on the normalized words.
 * @module
 */

export const ARROW = '→'; // U+2192
export const EQUIVALENT = '↔'; // U+2194
export const EQUALS = '≡'; // U+2261
export const DIFFERS = '≢'; // U+2262
export const NOT = '¬'; // U+00AC
export const EMPTY_TYPE = '⊥'; // U+22A5
const LAMBDA = 'λ'; // U+03BB
const FORALL = '∀'; // U+2200

const OPENING = '({[⦃'; // The last one is U+2983
const CLOSING = ')}]⦄'; // The last one is U+2984
const PUNCTUATION = `${OPENING}${CLOSING},:._=`;

/** Splits a statement at spaces and brackets. Operators are words too. */
export function tokens(text: string): string[] {
  return text.match(/[(){}⦃⦄,[\]:]|[^\s(){}⦃⦄,[\]:]+/gu) ?? [];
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

/** Replaces bound names with `$1`, `$2` and so on, in the order in which they are bound. */
export function normalize(statement: string, form: NormalForm = NormalForm.FINGERPRINT): string[] {
  const words = tokens(statement);
  return form === NormalForm.SEARCH ? numberForSearch(words) : numberForFingerprint(words);
}

/** The variable for each name that is bound at some place of a statement. */
type Scope = ReadonlyMap<string, string>;

/** Shares no loop with the search form, so that an improvement there cannot change a hash. */
function numberForFingerprint(words: readonly string[]): string[] {
  let scope: Scope = new Map();
  let lastNumber = 0;

  // The scopes to return to at the next closing brackets.
  const outerScopes: Scope[] = [];

  function bind(names: readonly string[]) {
    const inner = new Map(scope);
    for (const name of names) {
      if (name === '_') continue;
      lastNumber++;
      inner.set(name, `$${lastNumber}`);
    }
    scope = inner;
  }

  return words.map((word, position) => {
    if (opens(word)) {
      const startsPremise = position === 0 || words[position - 1] === ARROW;
      bind(words.slice(position + 1, binderEnd(words, position, startsPremise)));
      // The names of a binder group stay bound after its closing bracket.
      outerScopes.push(scope);
    } else if (closes(word)) {
      scope = outerScopes.pop() ?? scope;
    } else if (word === LAMBDA) {
      bind(lambdaNames(words, position));
    }
    return withVariable(word, scope);
  });
}

/** The names between a lambda and its dot, or none when there is a bracket among them. */
function lambdaNames(words: readonly string[], lambda: number): string[] {
  const names: string[] = [];
  for (const word of words.slice(lambda + 1)) {
    if (opens(word) || closes(word) || word === LAMBDA) return [];
    if (word.endsWith('.')) return [...names, word.slice(0, -1)];
    names.push(word);
  }
  return [];
}

interface PendingLet {
  readonly name: string;
  readonly variable: string;
}

function numberForSearch(words: readonly string[]): string[] {
  let scope: Scope = new Map();
  let lastNumber = 0;

  // The scopes to return to at the next closing brackets.
  const outerScopes: Scope[] = [];

  // Positions of braces that bind bare names, as in `λ {x} y → ...`.
  const bindingBraces = new Set<number>();

  // Names bound by `let` whose `in` is still to come.
  const pendingLets: PendingLet[] = [];

  function nextVariable(): string {
    lastNumber++;
    return `$${lastNumber}`;
  }

  function bind(names: readonly string[]) {
    const inner = new Map(scope);
    for (const name of names) {
      if (name !== '_') {
        inner.set(name, nextVariable());
      }
    }
    scope = inner;
  }

  return words.map((word, position) => {
    const previous = words[position - 1];

    if (opens(word)) {
      const startsPremise = position === 0 || previous === ARROW;
      const end = binderEnd(words, position, startsPremise || bindingBraces.has(position));
      // In `{x} {y}` the second brace binds like the first.
      if (end > position && words[end] === '}') {
        bindingBraces.add(end + 1);
      }
      bind(words.slice(position + 1, end));
      // The names of a binder group stay bound after its closing bracket.
      outerScopes.push(scope);
    } else if (closes(word)) {
      scope = outerScopes.pop() ?? scope;
    } else if (previous === 'let') {
      // A `let` is not recursive, so its initializer still sees the outer name.
      const variable = nextVariable();
      pendingLets.push({ name: word, variable });
      return variable;
    } else if (word === 'in') {
      const pending = pendingLets.pop();
      if (pending) {
        scope = new Map(scope).set(pending.name, pending.variable);
      }
    } else if (word === LAMBDA || word === FORALL) {
      const { names, braces } = readParameters(words, position);
      bind(names);
      for (const brace of braces) {
        bindingBraces.add(brace);
      }
    }

    return withVariable(word, scope);
  });
}

/** What stands between a lambda or quantifier and its body. */
interface Parameters {
  /** The parameters without brackets. */
  readonly names: readonly string[];

  /** Positions of the groups in braces, which are bound when the pass reaches them. */
  readonly braces: readonly number[];
}

function readParameters(words: readonly string[], start: number): Parameters {
  const bodyMarks = words[start] === FORALL ? ['.', ':', ARROW, ','] : ['.', ':', ARROW];
  const names: string[] = [];
  const braces: number[] = [];

  let depth = 0;
  for (let position = start + 1; position < words.length; position++) {
    const word = words[position];

    if (depth > 0 || opens(word)) {
      if (depth === 0 && word === '{') {
        braces.push(position);
      }
      depth += depthChange(word);
      continue;
    }

    if (closes(word) || word === LAMBDA) break;
    if (bodyMarks.includes(word)) return { names, braces };
    if (word.endsWith('.')) return { names: [...names, word.slice(0, -1)], braces };
    names.push(word);
  }

  // Without a body the words in between are not parameters.
  return { names: [], braces };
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

/** Replaces a bound name and keeps what is projected from it, as in `$1.length`. */
function withVariable(word: string, scope: Scope): string {
  const [name, ...projections] = word.split('.');
  const variable = scope.get(name);
  return variable ? [variable, ...projections].join('.') : word;
}

/** Whether a normalized word is a variable or a projection from one. */
export function isVariable(word: string): boolean {
  return word.startsWith('$');
}

/** The names a normalized statement mentions, without its variables. */
export function mentioned(words: readonly string[]): string[] {
  return [...new Set(words.filter(isName))].sort();
}

function isName(word: string): boolean {
  if (PUNCTUATION.includes(word) || [ARROW, LAMBDA, 'Type'].includes(word)) {
    return false;
  }
  return !/^(?:\$\d+|\d+$)/.test(word);
}

/** The text that a fingerprint is the hash of. */
export function fingerprintInput(statement: string, names?: readonly string[]): string {
  const words = normalize(statement);
  const definitions = new Set(names ?? mentioned(words));
  return JSON.stringify([words, [...definitions].sort()]);
}
