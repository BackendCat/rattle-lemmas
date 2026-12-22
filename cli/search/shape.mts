import { arrow, depthChange, mentioned, NormalForm, normalize } from '../query/syntax.mts';

const equality = '\u2261';
const iff = '\u2194';
const aliases = new Map([
  ['Some', 'some'],
  ['None', 'none'],
  ['zero', '0'],
]);

export type Shape = ReturnType<typeof describe>;

export function shortName(name: string): string {
  if (name.startsWith('$')) return name;
  const last = name.split('.').at(-1) || name;
  return aliases.get(last) ?? last;
}

function splitAt(words: string[], token: string): string[][] {
  let depth = 0;
  let start = 0;
  const parts: string[][] = [];
  for (const [i, word] of words.entries()) {
    depth += depthChange(word);
    if (depth === 0 && word === token) {
      parts.push(words.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(words.slice(start));
  return parts;
}

// Only strip parentheses enclosing the entire term.
function strip(words: string[]): string[] {
  let term = words;
  while (term[0] === '(' && term.at(-1) === ')' && closesLast(term)) term = term.slice(1, -1);
  return term;
}

function closesLast(words: string[]): boolean {
  let depth = 0;
  for (const word of words.slice(0, -1)) {
    depth += depthChange(word);
    if (depth === 0) return false;
  }
  return true;
}

// Parameter lists constrain the types but are not separate hypotheses.
function parameter(words: string[]): boolean {
  let start = 0;
  let depth = 0;
  for (const [i, word] of words.entries()) {
    if (depth === 0 && depthChange(word) !== 1) return false;
    depth += depthChange(word);
    if (depth === 0) {
      const group = words.slice(start + 1, i);
      if (!group[0]?.startsWith('$')) return false;
      if (!group.includes(':') && words[start] !== '{') return false;
      start = i + 1;
    }
  }
  return depth === 0;
}

// Path T a b spells out the type that infix equality leaves implicit.
function expandPath(words: string[]): string[] {
  const negated = words[0] === '\u00ac';
  const start = negated ? 1 : 0;
  if (words[start] !== 'Path') return words;
  const args: string[][] = [];
  let depth = 0;
  for (const word of words.slice(start + 1)) {
    if (!depth) args.push([]);
    args.at(-1)!.push(word);
    depth += depthChange(word);
  }
  if (args.length !== 3) return words;
  return [...strip(args[1]), negated ? '\u2262' : equality, ...strip(args[2])];
}

// The scan treats constructor notation and simple successor forms alike.
function canonical(words: string[]): string[] {
  // Negation can also be written as an implication to the empty type.
  const text = strip(words)
    .map(shortName)
    .join(' ')
    .replace(/\( suc (\S+) \)/g, '( $1 + 1 )')
    .replace(/\( (\S+) \u2237 \[ \] \)/g, '[ $1 ]')
    .replace(/(\S+) \u2261 (\S+) \u2192 \u22a5/g, '$1 \u2262 $2')
    .replace(/\u00ac \( (\S+) \u2261 (\S+) \)/g, '$1 \u2262 $2');
  return expandPath(text.split(' '));
}

function propositions(words: string[]): string[][] {
  const parts = splitAt(words, arrow)
    .filter((part) => !parameter(part))
    .map(canonical);
  const premise = parts.at(-2);
  if (premise && parts.at(-1)?.join(' ') === '\u22a5' && splitAt(premise, equality).length === 2) {
    parts.splice(
      -2,
      2,
      premise.map((w) => (w === equality ? '\u2262' : w)),
    );
  }
  return parts;
}

// Either orientation of an equality can be used with symmetry.
function orientations(part: string[]): string[][] {
  const sides = splitAt(part, equality);
  if (sides.length !== 2) return [part];
  const [a, b] = sides.map(strip);
  return [
    [...a, equality, ...b],
    [...b, equality, ...a],
  ];
}

// Number variables by first use, independently of binder grouping and order.
function pattern(parts: string[][]): string {
  const variables = new Map<string, number>();
  return parts
    .map((part) =>
      part
        .map((word) => {
          if (!word.startsWith('$')) return word;
          if (!variables.has(word)) variables.set(word, variables.size);
          return `$${variables.get(word)}`;
        })
        .join(' '),
    )
    .join(` ${arrow} `);
}

function symmetric(parts: string[][]): string {
  let choices: string[][][] = [[]];
  for (const part of parts) {
    // Bound the expansion for long chains of equality premises.
    const options = choices.length < 16 ? orientations(part) : [part];
    choices = choices.flatMap((prefix) => options.map((option) => [...prefix, option]));
  }
  return choices.map(pattern).sort()[0];
}

export function describe(statement: string, known?: ReadonlySet<string>, query = false) {
  const words = normalize(statement, NormalForm.SEARCH);
  // Check qualification before shortening. A projection or an unknown
  // module can have the same last component as an indexed definition.
  const references = mentioned(words).filter(
    (w) => !known || known.has(w.includes('.') ? w : shortName(w)),
  );
  const types = new Set(references.map(shortName));
  const parts = propositions(words);
  const names = new Set(mentioned(parts.flat()).filter((w) => types.has(w)));
  const conclusion = parts.at(-1) ?? [];
  // An equivalence proves both directions, with any existing premises.
  const directions = splitAt(conclusion, iff).map(canonical);
  const equivalent =
    directions.length === 2
      ? [directions, directions.toReversed()].map((pair) =>
          symmetric([...parts.slice(0, -1), ...pair]),
        )
      : [];
  // Preserve the conclusion when comparing differently ordered hypotheses.
  const ordered = parts.slice(0, -1).sort((a, b) => pattern([a]).localeCompare(pattern([b])));
  // Keep the base of a free projection for variable matching. A known
  // qualified definition or a local module alias (List, N, Q, etc.)
  // still uses the ordinary short-name comparison.
  const projection = (word: string) =>
    word.includes('.') && !/^[$\p{Lu}]/u.test(word) && !known?.has(word);
  const terms =
    query && words.some(projection)
      ? propositions(words.map((w) => (projection(w) ? `$${w}` : w)))
      : parts;
  const body =
    terms.length > 1 ? terms.flatMap((part, i) => (i ? [arrow, ...part] : part)) : (terms[0] ?? []);
  return {
    exact: words.join(' '),
    pattern: pattern(parts),
    reordered: pattern([conclusion, ...ordered]),
    // A weaker match tolerates extra grouping around infix expressions.
    flat: pattern(parts.map((part) => part.filter((w) => w !== '(' && w !== ')'))),
    types,
    symmetric: symmetric(parts),
    equivalent,
    names,
    references: references.filter((w) => names.has(shortName(w))),
    conclusion: pattern([conclusion]),
    terms: conclusion,
    body,
    premises: parts.length > 1,
  };
}
