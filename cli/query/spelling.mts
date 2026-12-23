/**
 * ASCII spellings for AnTT symbols. Only queries are translated. Stored statements keep the
 * spelling of AnTT, because their fingerprints depend on it, down to named arguments such as
 * `{A = ℕ}`.
 * @module
 */

/** The symbol for each spelling. The first spelling of a symbol is the one that is printed. */
const SYMBOLS: Readonly<Record<string, string>> = {
  '->': '→', // U+2192
  '=': '≡', // U+2261
  '/=': '≢', // U+2262
  '<=': '≤', // U+2264
  '>=': '≥', // U+2265
  '::': '∷', // U+2237
  '<->': '↔', // U+2194
  Nat: 'ℕ', // U+2115
  forall: '∀', // U+2200
  '\\': 'λ', // U+03BB
  '\\/': '∨', // U+2228
  '/\\': '∧', // U+2227
  '!=': '≢', // U+2262
  '==': '≡', // U+2261
  '=>': '→', // U+2192
  iff: '↔', // U+2194
  bot: '⊥', // U+22A5
  '~': '¬', // U+00AC
  times: '×', // U+00D7
  uplus: '⊎', // U+228E
  ell: 'ℓ', // U+2113
};

const ASCII = new Map<string, string>();
for (const [ascii, symbol] of Object.entries(SYMBOLS)) {
  if (!ASCII.has(symbol)) {
    ASCII.set(symbol, ascii);
  }
}

/**
 * An operator with a suffix, such as `<=ᵇ`, `++ₗ`, `<=±` or `<=ℚ`. It stays one word. Only a
 * comparison can have a number type as its suffix, because `T=ℕ` is an equation. In
 * `a<=ℚ_set` the type begins a name, and `½` is a number.
 */
const SUFFIXED_OPERATOR =
  /(?:<=|>=|::|\+\+|\\\/|\/\\|=)(?=(?!½)[\p{Lm}\p{No}±])|(?:<=|>=)(?=[ℕℤℚℝ](?![\p{L}_.'≃-]))/gu;

/**
 * `Nat` at the end of an operator or a name, as in `*Nat`, `to_Nat` and `to_Natᵇ`. Anywhere else
 * it is the start of a name, such as `Nat.suc` or `Nat-x`. A word ends where `WORD` ends it.
 */
const NAT_SUFFIX = /(?<=[_*+^/<=])Nat(?=\p{Lm}*(?:[\s(){}⦃⦄,:[\]]|$))/gu;

/**
 * Operators that separate words even without spaces. Hyphenated names, qualified names and
 * other AnTT operators stay intact.
 */
const OPERATOR =
  /<->|->|=>|==|!=|\/=|<=|>=|::|&&|\|\||\+\+(?!(?!½)[\p{Lm}\p{No}±])|\\\/|\/\\|\\|λ|∀|=/gu;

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
    .replace(SUFFIXED_OPERATOR, (operator, position, text) => {
      const followsOperand = /[\p{L}\p{N})}'\]]$/u.test(text.slice(0, position));
      return followsOperand ? ` ${spelling(operator)}` : spelling(operator);
    })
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
