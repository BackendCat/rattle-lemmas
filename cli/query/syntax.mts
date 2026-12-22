export const ARROW = '\u2192';
const LAMBDA = '\u03bb';
const OPENING = '({[\u2983';
const CLOSING = ')}]\u2984';
const PUNCTUATION = `${OPENING + CLOSING},:._=`;

// Preserve operators in definition fingerprints. Search filters them from name overlap.
export function tokens(text: string): string[] {
  return text.match(/[(){}\u2983\u2984,[\]:]|[^\s(){}\u2983\u2984,[\]:]+/gu) ?? [];
}

export function depthChange(word: string): number {
  if (OPENING.includes(word)) return 1;
  return CLOSING.includes(word) ? -1 : 0;
}

export const NormalForm = { FINGERPRINT: 'fingerprint', SEARCH: 'search' } as const;
export type NormalForm = (typeof NormalForm)[keyof typeof NormalForm];

// Search accepts additional binder spellings without changing the stored
// fingerprint format used by the index, snapshots and reviewed answers.
export function normalize(statement: string, form: NormalForm = NormalForm.FINGERPRINT): string[] {
  const words = tokens(statement);
  const scopes = [new Map<string, string>()];
  const search = form === NormalForm.SEARCH;
  const implicitBinders = new Set<number>();
  const pendingLets: [string, string][] = [];
  let next = 0;

  function bind(names: string[]) {
    for (const name of names) {
      if (name !== '_') scopes.at(-1)!.set(name, `$${++next}`);
    }
  }

  // Bind the bare parameters after a lambda or quantifier, up to its body.
  // Grouped ones are handled by binderEnd when the main loop reaches them.
  function bindParameters(start: number) {
    const parameters = [];
    let depth = 0;
    for (let i = start + 1; i < words.length; i++) {
      const word = words[i];
      if (search && (depth > 0 || depthChange(word) === 1)) {
        if (!depth && word === '{') implicitBinders.add(i);
        depth += depthChange(word);
        continue;
      }
      if (depthChange(word) || word === LAMBDA) return;

      const endsQuantifier = words[start] === '∀' && word === ',';
      if (search && (['.', ':', ARROW].includes(word) || endsQuantifier)) return bind(parameters);
      if (word.endsWith('.')) return bind([...parameters, word.slice(0, -1)]);
      parameters.push(word);
    }
  }

  return words.map((word, i) => {
    if (depthChange(word) === 1) {
      const end = binderEnd(words, i, i === 0 || words[i - 1] === ARROW || implicitBinders.has(i));
      if (search && end > i && words[end] === '}') implicitBinders.add(end + 1);
      bind(words.slice(i + 1, end));
      scopes.push(new Map(scopes.at(-1)));
    } else if (depthChange(word) === -1 && scopes.length > 1) {
      scopes.pop();
    } else if (search && words[i - 1] === 'let') {
      // A nonrecursive let only shadows the outer name after its initializer.
      const variable = `$${++next}`;
      pendingLets.push([word, variable]);
      return variable;
    } else if (search && word === 'in' && pendingLets.length > 0) {
      scopes.at(-1)!.set(...pendingLets.pop()!);
    } else if (word === LAMBDA || (search && word === '∀')) {
      bindParameters(i);
    }

    const [base, ...suffix] = word.split('.');
    const variable = scopes.at(-1)!.get(base);
    return variable ? [variable, ...suffix].join('.') : word;
  });
}

// The index of the colon or brace that ends the names of a binder group,
// or the start when the group does not bind anything.
function binderEnd(words: string[], start: number, implicit: boolean): number {
  const bracket = words[start];
  let i = start + 1;
  while (i < words.length && !depthChange(words[i]) && words[i] !== ':') i++;
  if (words[i] === ':') return i;
  // Untyped universe parameters and implicit lambda parameters.
  if (bracket === '{' && words[i] === '}' && implicit) return i;
  return start;
}

// The names a normalized statement mentions, without its variables.
export function mentioned(words: string[]): string[] {
  const isName = (word: string) =>
    !PUNCTUATION.includes(word) &&
    ![ARROW, LAMBDA, 'Type'].includes(word) &&
    !/^(?:\$\d+|\d+$)/.test(word);
  return [...new Set(words.filter(isName))].sort();
}

export function fingerprintInput(
  statement: string,
  names = mentioned(normalize(statement)),
): string {
  const identity = [normalize(statement), [...new Set(names)].sort()];
  return JSON.stringify(identity);
}
