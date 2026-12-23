/**
 * Pastes the statement of every importable lemma into the search, in the forms in which users
 * copy a goal, and counts how often the lemma itself comes back.
 * @module
 */

import { readIndex } from '../../cli/catalog/read-index.mts';
import { ARROW, depthChange, NormalForm, normalize, tokens } from '../../cli/catalog/syntax.mts';
import { searchError } from '../../cli/query/plan.mts';
import { transliterate } from '../../cli/query/spelling.mts';
import { createSearch, installedPlanner } from '../../cli/search/search.mts';
import { type Measurement, measure, rankOf } from './ranks.mts';

/** One statement in each form, by the keys of `FORMS`. */
interface PastedForms {
  goal: string;
  fresh: string;
  ascii: string;
  display: string;
  declaration: string;
}

const FORMS = [
  ['goal', 'Conclusion'],
  ['fresh', 'Fresh variables'],
  ['ascii', 'ASCII conclusion'],
  ['display', 'Goal display'],
  ['declaration', 'Declaration'],
] as const;

/** Why a lemma did not come back. */
const Cause = {
  INPUT_LIMIT: 'input limit',
  INTERPRETATION: 'interpretation',
  VARIABLE: 'variable or variable equality',
  SHARED: 'shared conclusion',
  RANKING: 'other ranking',
  NO_MATCH: 'no match',
} as const;
type Cause = (typeof Cause)[keyof typeof Cause];

/** With more owners than this, a conclusion cannot bring all of them into the top five. */
const MAX_SHARED = 5;

export function pastedGoals(): Measurement[] {
  const cards = readIndex();
  const plan = installedPlanner(cards);
  const search = createSearch(cards);

  const goals = cards
    .filter((card) => card.imports)
    .map(({ id, statement }) => {
      if (!statement) throw new Error(`Missing statement for ${id}`);
      const forms = pastedForms(statement);
      return { id, forms, conclusion: numberVariables(forms.fresh) };
    });
  const owners = new Map<string, number>();
  for (const { conclusion } of goals) {
    owners.set(conclusion, (owners.get(conclusion) ?? 0) + 1);
  }

  return FORMS.map(([form, label]) => {
    const misses = new Map<Cause, number>();
    const ranks = goals.map(({ id, forms, conclusion }) => {
      const text = forms[form];
      const query = plan(text);
      const isTooLong = Boolean(searchError(text));
      const hits = isTooLong ? [] : search(query).results;
      const rank = rankOf(hits, (hit) => hit.id === id);
      if (rank > 0) return rank;

      const isVariable = /^\$\d+( \u2261 \$\d+)?$/.test(conclusion);
      const isShared = (owners.get(conclusion) ?? 0) > MAX_SHARED;
      const cause =
        [
          isTooLong && Cause.INPUT_LIMIT,
          !query.statement && Cause.INTERPRETATION,
          isVariable && Cause.VARIABLE,
          isShared && Cause.SHARED,
          hits.length > 0 && Cause.RANKING,
        ].find((reached) => reached !== false) ?? Cause.NO_MATCH;
      misses.set(cause, (misses.get(cause) ?? 0) + 1);
      return rank;
    });

    const found = ranks.filter((rank) => rank > 0).length;
    console.log(`${label} ${found} of ${goals.length} Misses`, Object.fromEntries(misses));
    return measure(label, ranks);
  });
}

function pastedForms(statement: string): PastedForms {
  const parts = splitArrows(statement);
  const goal = parts.at(-1) ?? statement;
  const context = parts.slice(0, -1).flatMap(hypotheses);

  const normalized = normalize(statement, NormalForm.SEARCH).slice(-tokens(goal).length);
  let position = 0;
  const fresh = goal.replace(/[^\s(){}\u2983\u2984,[\]:]+|[^\s]/gu, (word) => {
    const value = normalized[position++];
    return value.startsWith('$') ? `fresh${value.slice(1)}` : word;
  });

  return {
    goal,
    fresh,
    ascii: transliterate(goal),
    display: [...context, '\u2500'.repeat(12), `\u22a2 ${goal}`].join('\n'),
    declaration: `probe : ${statement}\nprobe = ?`,
  };
}

/** Splits only at top-level arrows and preserves the original notation of each part. */
function splitArrows(statement: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < statement.length; i++) {
    depth += depthChange(statement[i]);
    if (depth === 0 && statement[i] === ARROW) {
      parts.push(statement.slice(start, i).trim());
      start = i + 1;
    }
  }
  return [...parts, statement.slice(start).trim()];
}

/**
 * The lines of a goal display for one premise. Binder groups such as `(x : T)` and `{l}` keep
 * their names. A part with anything else is one hypothesis, which gets a name.
 */
function hypotheses(part: string, index: number): string[] {
  const groups: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < part.length; i++) {
    if (depth === 0) {
      if (part[i] === ' ') continue;
      if (depthChange(part[i]) !== 1) break;
      start = i + 1;
    }
    depth += depthChange(part[i]);
    if (depth > 0) continue;

    const group = part.slice(start, i);
    const isTyped = /^[^(){}:]+ : /.test(group);
    if (!isTyped && part[i] !== '}') break;
    groups.push(isTyped ? group : `${group} : Level`);
    if (i === part.length - 1) return groups;
  }
  return [`hyp${index} : ${part}`];
}

// Count only the pasted conclusion, even for a contradiction whose
// last premise and bottom are represented as a disequality in search.
function numberVariables(fresh: string): string {
  const numbers = new Map<string, number>();
  return fresh.replace(/fresh\d+/g, (name) => {
    if (!numbers.has(name)) numbers.set(name, numbers.size);
    return `$${numbers.get(name)}`;
  });
}
