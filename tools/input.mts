import type { Application, Lemma } from "./card.ts";
import { depthChange } from "./syntax.mts";
import type { Query } from "./rank.mts";

export const maxIdentifier = 256;

export function searchError({ name, names, statement }: Query) {
  if (statement !== undefined) {
    if (statement.length > 4096) return "Statement limit is 4096 characters.";
    if (!statement.trim()) return "Supply a nonempty statement.";
    let depth = 0;
    for (const char of statement) {
      depth = Math.max(0, depth + depthChange(char));
      if (depth > 64) return "Statement nesting limit is 64.";
    }
  }
  if (names && (names.length === 0 || names.length > 128)) return "Supply 1 to 128 names.";
  const invalid = (term: string) => term.length > maxIdentifier || !term.trim();
  if ((name !== undefined && invalid(name)) || names?.some(invalid)) {
    return "Names must contain 1 to " + maxIdentifier + " characters.";
  }
  if (!name && !names && !statement) return "Supply statement, names or name.";
}

// A comparison can be part of a declaration (e.g. a<b). Test exact
// names before syntax, and require spaces around ambiguous operators.
function looksLikeGoal(text: string) {
  return /[\u2192\u2194\u2261\u2243:=]|->/.test(text) ||
    /(?:^|\s)(?:[\p{Sm}&|!*+-]+|\u2237|\u00ac|\/\\|\\\/)(?:\s|$)/u.test(text);
}

// A checked application names its example, not the declaration it uses.
export function lookupKeys(card: Lemma | Application) {
  const keys = [card.name];
  if ("module" in card) keys.push(card.module + "." + card.name);
  if (!("proof" in card) && card.publicRoute) {
    const { module, name } = card.publicRoute;
    keys.push(name, module + "." + name);
  }
  return new Set(keys);
}

export function createPlanner(cards: Lemma[]) {
  const exact = new Set<string>();
  for (const card of cards) {
    exact.add(card.id);
    for (const key of lookupKeys(card)) exact.add(key);
    if ("applications" in card) for (const goal of card.applications ?? []) exact.add(goal.name);
  }

  // The CLI supplies positionals separately from explicit --names.
  // MCP's names array doubles as positional input when given on its own.
  return function plan(input: Query, positionals?: string[]): Query {
    const { name, statement, names } = input;
    const explicit = name !== undefined || statement !== undefined;
    if (positionals === undefined) {
      if (!names?.length || names.length > 128 || names.some(n => !n.trim())) return input;
      if (explicit) return { ...input, names: names.map(n => n.trim()) };
    }
    const terms = positionals ?? names ?? [];
    const groups = positionals ? names ?? [] : [];
    const text = terms.join(" ").trim();
    if (!explicit && !groups.length && exact.has(text)) return { name: text };
    if (!explicit && looksLikeGoal(text)) {
      return { statement: text, ...(groups.length && { names: groups.flatMap(splitNames) }) };
    }
    const words = [...groups, ...terms].flatMap(splitNames);
    return {
      ...(name !== undefined && { name }),
      ...(statement !== undefined && { statement }),
      ...(words.length && { names: words }),
    };
  };
}

function splitNames(group: string) {
  return group.split(",").flatMap(part => part.trim().split(/\s+/));
}
