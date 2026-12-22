export const arrow = '\u2192';
const lambda = '\u03bb';
const open = '({[\u2983';
const close = ')}]\u2984';
const punctuation = `${open + close},:._=`;

// Preserve operators in definition fingerprints. Search filters them from name overlap.
export function tokens(text: string): string[] {
  return text.match(/[(){}\u2983\u2984,[\]:]|[^\s(){}\u2983\u2984,[\]:]+/gu) ?? [];
}

export function depthChange(word: string): number {
  return open.includes(word) ? 1 : close.includes(word) ? -1 : 0;
}

function binderEnd(words: string[], start: number, implicit: boolean): number {
  const bracket = words[start];
  let i = start + 1;
  while (i < words.length && !depthChange(words[i]) && words[i] !== ':') i++;
  if (words[i] === ':') return i;
  // Untyped universe parameters and implicit lambda parameters.
  if (bracket === '{' && words[i] === '}' && implicit) return i;
  return start;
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

  return words.map((word, i) => {
    if (depthChange(word) === 1) {
      const end = binderEnd(words, i, i === 0 || words[i - 1] === arrow || implicitBinders.has(i));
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
    } else if (word === lambda || (search && word === '∀')) {
      const params = [];
      let depth = 0;
      for (let j = i + 1; j < words.length; j++) {
        const param = words[j];
        // Grouped parameters are handled by binderEnd when we reach them.
        // Keep scanning for bare parameters on either side of a group.
        if (search && (depth > 0 || depthChange(param) === 1)) {
          if (!depth && param === '{') implicitBinders.add(j);
          depth += depthChange(param);
          continue;
        }
        if (depthChange(param) || param === lambda) break;
        if (
          search &&
          (param === '.' || param === arrow || param === ':' || (word === '∀' && param === ','))
        ) {
          bind(params);
          break;
        }
        if (param.endsWith('.')) {
          bind([...params, param.slice(0, -1)]);
          break;
        }
        params.push(param);
      }
    }
    const [base, ...suffix] = word.split('.');
    const variable = scopes.at(-1)!.get(base);
    return variable ? [variable, ...suffix].join('.') : word;
  });
}

export function mentioned(words: string[]): string[] {
  return [
    ...new Set(
      words.filter(
        (w) =>
          !punctuation.includes(w) &&
          w !== arrow &&
          w !== lambda &&
          w !== 'Type' &&
          !/^(?:\$\d+|\d+$)/.test(w),
      ),
    ),
  ].sort();
}

export function fingerprintInput(
  statement: string,
  names = mentioned(normalize(statement)),
): string {
  const identity = [normalize(statement), [...new Set(names)].sort()];
  return JSON.stringify(identity);
}
