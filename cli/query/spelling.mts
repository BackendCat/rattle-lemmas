/**
 * ASCII spellings for AnTT symbols. Only queries are translated. Stored statements keep the
 * spelling of AnTT, because their fingerprints depend on it, down to named arguments such as
 * `{A = ℕ}`.
 * @module
 */

/** The symbol for each spelling. The first spelling of a symbol is the one that is printed. */
const SYMBOLS: Readonly<Record<string, string>> = {
  '->': '→',
  '=': '≡',
  '/=': '≢',
  '<=': '≤',
  '>=': '≥',
  '::': '∷',
  '<->': '↔',
  Nat: 'ℕ',
  forall: '∀',
  '\\': 'λ',
  '\\/': '∨',
  '/\\': '∧',
  '!=': '≢',
  '==': '≡',
  '=>': '→',
  iff: '↔',
  bot: '⊥',
  '~': '¬',
  times: '×',
  uplus: '⊎',
  ell: 'ℓ',
};

const ASCII = new Map<string, string>();
for (const [ascii, symbol] of Object.entries(SYMBOLS)) {
  if (!ASCII.has(symbol)) {
    ASCII.set(symbol, ascii);
  }
}

/** An operator with a letter attached, such as `<=ᵇ` or `++ₗ`. It stays one word. */
const LETTERED_OPERATOR = /(<=|>=|::|\+\+)([\u2090-\u209c\u1d2c-\u1d6a])/g;

/**
 * Operators that separate words even without spaces. Hyphenated names, qualified names and
 * other AnTT operators stay intact.
 */
const OPERATOR =
  /<->|->|=>|==|!=|\/=|<=|>=|::|&&|\|\||\+\+(?![\u1d2c-\u1d6a])|\\\/|\/\\|\\|\u03bb|\u2200|=/g;

/** The parameters of a lambda with the body right after the dot. Module paths do not match. */
const COMPACT_BINDER = /([λ∀][^.(){}⦃⦄,:→λ∀]*\.)(?=\S)/gu;

const WORD = /[^\s(){}⦃⦄,:[\]]+|::/gu;

/** The text before the `=` of a named argument, as in `{A = ℕ}`. */
const NAMED_ARGUMENT = /[{⦃]\s*[^\s{}⦃⦄]+\s*$/u;

/** Translates one word. Anything that is not an ASCII spelling is returned as it is. */
export function spelling(word: string): string {
  if (/^ell'+$/.test(word)) return word.replace('ell', 'ℓ');
  return Object.hasOwn(SYMBOLS, word) ? SYMBOLS[word] : word;
}

/** Translates a goal or a definition typed by a user into AnTT spelling. */
export function normalizeQuery(input: string): string {
  const spaced = input
    .replace(/_Nat\b/g, '_ℕ')
    .replace(LETTERED_OPERATOR, (_, operator, letter) => spelling(operator) + letter)
    .replace(OPERATOR, ' $& ')
    .replace(COMPACT_BINDER, '$1 ');

  return spaced
    .replace(WORD, (word, position) => {
      const namesArgument = word === '=' && NAMED_ARGUMENT.test(spaced.slice(0, position));
      return namesArgument ? word : spelling(word);
    })
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(');
}

/** Writes a statement the way people type it. The evaluations search with such goals. */
export function transliterate(input: string): string {
  return Array.from(input, (symbol) => ASCII.get(symbol) ?? symbol).join('');
}
