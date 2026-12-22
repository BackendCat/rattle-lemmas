import { readIndex } from '../../cli/catalog/read-index.mts';
import { createPlanner, searchError } from '../../cli/query/plan.mts';
import { transliterate } from '../../cli/query/spelling.mts';
import { arrow, depthChange, NormalForm, normalize, tokens } from '../../cli/query/syntax.mts';
import { createSearch } from '../../cli/search/search.mts';

// Split only top-level arrows. Preserve each goal's original notation.
function parts(statement: string) {
  let depth = 0;
  let start = 0;
  const parts: string[] = [];
  for (let i = 0; i < statement.length; i++) {
    depth += depthChange(statement[i]);
    if (!depth && statement[i] === arrow) {
      parts.push(statement.slice(start, i).trim());
      start = i + 1;
    }
  }
  return [...parts, statement.slice(start).trim()];
}

function hypotheses(part: string, index: number) {
  const groups = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < part.length; i++) {
    if (!depth && part[i] === ' ') continue;
    if (!depth && depthChange(part[i]) !== 1) break;
    if (!depth) start = i + 1;
    depth += depthChange(part[i]);
    if (depth) continue;
    const group = part.slice(start, i);
    if (/^[^(){}:]+ : /.test(group)) {
      groups.push(group);
    } else if (part[i] === '}') {
      groups.push(`${group} : Level`);
    } else {
      break;
    }
    if (i === part.length - 1) return groups;
  }
  return [`hyp${index} : ${part}`];
}

function variants(statement: string) {
  const context = parts(statement);
  const goal = context.pop()!;
  const normalized = normalize(statement, NormalForm.SEARCH).slice(-tokens(goal).length);
  let i = 0;
  const fresh = goal.replace(/[^\s(){}\u2983\u2984,[\]:]+|[^\s]/gu, (word) => {
    const value = normalized[i++];
    return value.startsWith('$') ? `fresh${value.slice(1)}` : word;
  });
  const display = [...context.flatMap(hypotheses), '\u2500'.repeat(12), `\u22a2 ${goal}`].join(
    '\n',
  );
  return [goal, fresh, transliterate(goal), display, `probe : ${statement}\nprobe = ?`];
}

export function pastedGoals() {
  const cards = readIndex();
  const plan = createPlanner(cards);
  const search = createSearch(cards);
  const targets = cards.filter((card) => card.imports);
  const labels = [
    'Conclusion',
    'Fresh variables',
    'ASCII conclusion',
    'Goal display',
    'Declaration',
  ];
  const queries = targets.map((card) => variants(card.statement!));
  // Count only the pasted conclusion, even for a contradiction whose
  // last premise and bottom are represented as a disequality in search.
  const conclusions = queries.map(([, fresh]) => {
    const ids = new Map<string, number>();
    return fresh.replace(/fresh\d+/g, (name) => {
      if (!ids.has(name)) ids.set(name, ids.size);
      return `$${ids.get(name)}`;
    });
  });
  const counts = new Map<string, number>();
  for (const key of conclusions) counts.set(key, (counts.get(key) ?? 0) + 1);
  return labels.map((label, i) => {
    const misses = new Map<string, number>();
    const ranks = queries.map((forms, j) => {
      const text = forms[i];
      const { id } = targets[j];
      const input = plan(text);
      const hits = searchError(text) ? [] : search(input).results;
      const rank = hits.findIndex((hit) => hit.id === id) + 1;
      if (!rank) {
        const key = conclusions[j];
        const cause = searchError(text)
          ? 'input limit'
          : !input.statement
            ? 'interpretation'
            : /^\$\d+( \u2261 \$\d+)?$/.test(key)
              ? 'variable or variable equality'
              : counts.get(key)! > 5
                ? 'shared conclusion'
                : hits.length > 0
                  ? 'other ranking'
                  : 'no match';
        misses.set(cause, (misses.get(cause) ?? 0) + 1);
      }
      return rank;
    });
    console.log(
      label,
      ranks.filter(Boolean).length,
      'of',
      targets.length,
      'Misses',
      Object.fromEntries(misses),
    );
    return { label, ranks };
  });
}
