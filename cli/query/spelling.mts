// Translate the query only. Stored statements and definition-sensitive
// fingerprints keep AnTT spelling, including named arguments such as {A = ℕ}.
const aliases: Record<string, string> = {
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
  '&&': '&&',
  '||': '||',
  '++': '++',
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

export function spelling(name: string) {
  if (/^ell'+$/.test(name)) return `ℓ${name.slice(3)}`;
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}

export function normalizeQuery(input: string) {
  // Leave hyphenated names, qualified names and other AnTT operators intact.
  const split = input
    .replace(/_Nat\b/g, '_\u2115')
    .replace(
      /(<=|>=|::|\+\+)([\u2090-\u209c\u1d2c-\u1d6a])/g,
      (_, op, suffix) => spelling(op) + suffix,
    )
    .replace(
      /<->|->|=>|==|!=|\/=|<=|>=|::|&&|\|\||\+\+(?![\u1d2c-\u1d6a])|\\\/|\/\\|\\|\u03bb|\u2200|=/g,
      (operator) => ` ${operator} `,
    )
    // Separate a compact lambda body without splitting module paths.
    .replace(/([λ∀][^.(){}⦃⦄,:→λ∀]*\.)(?=\S)/gu, '$1 ');
  return split
    .replace(/[^\s(){}⦃⦄,:[\]]+|::/gu, (word, offset) => {
      if (word === '=' && /[{⦃]\s*[^\s{}⦃⦄]+\s*$/u.test(split.slice(0, offset))) return word;
      return spelling(word);
    })
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(');
}

// The first spelling for a symbol is the canonical ASCII transliteration.
const ascii = new Map<string, string>();
for (const [key, value] of Object.entries(aliases)) {
  if (!ascii.has(value)) ascii.set(value, key);
}

export function transliterate(input: string) {
  return Array.from(input, (symbol) => ascii.get(symbol) ?? symbol).join('');
}
