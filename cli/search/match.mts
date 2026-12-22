import { depthChange } from '../query/syntax.mts';

// How a lemma matched the query, from the strongest evidence to the weakest.
export const Match = { EXACT: 'exact', SHAPE: 'shape', NAMES: 'names' } as const;
export type Match = (typeof Match)[keyof typeof Match];

const hole = /^(?:_|\?\d*)$/;
const variable = /^(?:\$\d+|[\p{L}_][\p{L}\p{N}_'?-]*)$/u;

// A hole can stand for a grouped term or several tokens up to the next
// delimiter. Keep the scan linear even for a long string of metas.
function skipTerm(words: string[], start: number, delimiter?: string) {
  let depth = 0;
  for (let i = start; i < words.length; i++) {
    if (i > start && !depth && (!delimiter || words[i] === delimiter)) return i;
    depth += depthChange(words[i]);
    if (depth < 0) break;
  }
  return words.length;
}

// The candidate determines which occurrences are parameters. A free f can
// match a literal f in one statement and a bound function in another.
export function matcher(words: string[]) {
  const holes = words.some((word) => hole.test(word));
  const flexible = words.map((word) => variable.test(word) && word !== 'Type');
  const repeated = new Set(words).size < words.length;
  return (candidate: string[], partial: boolean) => {
    if (!holes && words.length !== candidate.length) return false;
    const bindings = new Map<string, string>();
    const used = new Set<string>();
    let j = 0;
    let specific = holes || repeated;
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const target = candidate[j];
      if (!target) return false;
      if (holes && hole.test(word)) {
        const next = words[i + 1];
        if (!next) return true;
        const delimiter = flexible[i + 1] || hole.test(next) ? undefined : next;
        j = skipTerm(candidate, j, delimiter);
        continue;
      }
      if (target.startsWith('$')) {
        if (!flexible[i] && !word.startsWith('$')) return false;
        if (target.includes('.') || word.includes('.')) {
          if (word.slice(word.indexOf('.')) !== target.slice(target.indexOf('.'))) return false;
          specific = true;
        }
        if (!bindings.has(word)) {
          if (used.has(target)) return false;
          bindings.set(word, target);
          used.add(target);
        }
        if (bindings.get(word) !== target) return false;
      } else {
        if (word !== target || bindings.has(word)) return false;
        if (word !== '\u2261') specific = true;
      }
      j++;
    }
    // A string of distinct variables separated only by equality gives
    // no evidence for adding extra hypotheses.
    return j === candidate.length && (!partial || specific);
  };
}
