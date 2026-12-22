import { createPlanner, searchError } from "./input.mts";
import { createSearch, readIndex } from "./query.mts";
import { arrow, depthChange, normalize, tokens } from "./syntax.mts";
import { transliterate } from "./spelling.mts";
import { describe } from "./shape.mts";

// Split only top-level arrows. Preserve each goal's original notation.
function parts(statement: string) {
  let depth = 0, start = 0;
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
  let depth = 0, start = 0;
  for (let i = 0; i < part.length; i++) {
    if (!depth && part[i] === " ") continue;
    if (!depth && depthChange(part[i]) !== 1) break;
    if (!depth) start = i + 1;
    depth += depthChange(part[i]);
    if (depth) continue;
    const group = part.slice(start, i);
    if (/^[^(){}:]+ : /.test(group)) groups.push(group);
    else if (part[i] === "}") groups.push(group + " : Level");
    else break;
    if (i === part.length - 1) return groups;
  }
  return ["hyp" + index + " : " + part];
}

function variants(statement: string) {
  const context = parts(statement);
  const goal = context.pop()!;
  const normalized = normalize(statement, "search").slice(-tokens(goal).length);
  let i = 0;
  const fresh = goal.replace(/[^\s(){}\u2983\u2984,\[\]:]+|[^\s]/gu, word => {
    const value = normalized[i++];
    return value.startsWith("$") ? "fresh" + value.slice(1) : word;
  });
  const display = [...context.flatMap(hypotheses), "\u2500".repeat(12), "\u22a2 " + goal].join("\n");
  return [goal, fresh, transliterate(goal), display, "probe : " + statement + "\nprobe = ?"];
}

export function pastedGoals() {
  const cards = readIndex();
  const plan = createPlanner(cards);
  const search = createSearch(cards);
  const targets = cards.filter(card => card.imports);
  const labels = ["Conclusion", "Fresh variables", "ASCII conclusion", "Goal display", "Declaration"];
  const queries = targets.map(card => variants(card.statement!));
  return labels.map((label, i) => {
    const misses = new Map<string, number>();
    const ranks = queries.map((forms, j) => {
      const text = forms[i];
      const { id, statement } = targets[j];
      const input = plan(text);
      const hits = searchError(text) ? [] : search(input).results;
      const rank = hits.findIndex(hit => hit.id === id) + 1;
      if (!rank) {
        const conclusion = describe(statement!).conclusion;
        const tied = hits.filter(hit => hit.statement && describe(hit.statement).conclusion === conclusion);
        const cause = searchError(text) ? "input limit" : !input.statement ? "interpretation" :
          tied.length === 5 ? "shared conclusion" : hits.length ? "other ranking" : "no match";
        misses.set(cause, (misses.get(cause) ?? 0) + 1);
      }
      return rank;
    });
    console.log(label, ranks.filter(Boolean).length, "of", targets.length, "Misses", Object.fromEntries(misses));
    return { label, ranks };
  });
}
