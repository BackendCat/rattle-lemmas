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

/**
 * An operator with a suffix, such as `<=ᵇ`, `++ₗ`, `<=±` or `<=ℚ`. It stays one word. Only a
 * comparison can have a number type as its suffix, because `T=ℕ` is an equation.
 */
const SUFFIXED_OPERATOR = /(?:<=|>=|::|\+\+|\\\/|\/\\|=)(?=[\p{Lm}\p{No}±])|(?:<=|>=)(?=[ℕℤℚℝ])/gu;

/** `Nat` as the last part of an operator or a name, as in `*Nat` and `to_Nat`. */
const NAT_SUFFIX = /(?<=[_*+^/<=])Nat\b/g;

/**
 * Operators that separate words even without spaces. Hyphenated names, qualified names and
 * other AnTT operators stay intact.
 */
const OPERATOR =
  /<->|->|=>|==|!=|\/=|<=|>=|::|&&|\|\||\+\+(?![\p{Lm}\p{No}±])|\\\/|\/\\|\\|\u03bb|\u2200|=/gu;

/** The parameters of a lambda with the body right after the dot. Module paths do not match. */
const COMPACT_BINDER = /([λ∀][^.(){}⦃⦄,:→λ∀]*\.)(?=\S)/gu;

const WORD = /[^\s(){}⦃⦄,:[\]]+|::/gu;

/** The text before the `=` of a named argument, as in `{A = ℕ}`. */
const NAMED_ARGUMENT = /[{⦃]\s*[^\s{}⦃⦄]+\s*$/u;

/** Translates one word. Anything that is not an ASCII spelling is returned as it is. */
export function spelling(word: string): string {
  if (/^ell['\p{No}]+$/u.test(word)) return word.replace('ell', 'ℓ');
  return Object.hasOwn(SYMBOLS, word) ? SYMBOLS[word] : word;
}

/** Translates a goal or a definition typed by a user into AnTT spelling. */
export function normalizeQuery(input: string): string {
  const spaced = input
    .replace(NAT_SUFFIX, spelling)
    .replace(SUFFIXED_OPERATOR, spelling)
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
