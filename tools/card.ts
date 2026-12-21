import { createHash } from "node:crypto";

export interface Source {
  repo: string;
  commit: string;
  path: string;
  line: number;
  licence: string | null;
}

export interface Signature {
  statement: string | null;
  fingerprint: string;
  names: string[];
}

interface Card extends Signature {
  id: string;
  name: string;
  area: string;
  upstream: string;
  checked: Record<string, "accepted" | "refused">;
  sources: Source[];
  also_proved_by: number;
}

interface Located extends Card {
  statement: string;
  module: string;
  path: string;
  line: number;
}

export interface Route {
  module: string;
  name: string;
}

interface Importable {
  applications?: Application[];
  publicRoute: Route;
  import: string;
  mount: Record<string, string>;
}

interface Unavailable {
  publicRoute?: never;
  import?: never;
  mount?: never;
}

export type Upstream = Located & (
  | ({ home: "upstream" } & Importable)
  | ({ home: "upstream-hidden" } & Unavailable)
);

export type Family = Card & { witness: number | null; registry?: string } & (
  | ({ home: "link-only" } & Unavailable)
  | ({ home: "upstream"; match: string } & Importable)
  | ({ home: "upstream-hidden"; match: string } & Unavailable)
);
export interface Registry extends Card, Importable {
  home: "registry";
  statement: string;
  module: string;
  line: number;
  family: string;
  copiedFrom?: string;
}

export interface Recipe {
  name: string;
  imports: string[];
  parameters: string[];
  unfold?: string;
  proof: string;
  target?: string;
}

interface CheckedGoal extends Card, Recipe {
  statement: string;
  mount: Record<string, string>;
}

export interface Tactic extends CheckedGoal {
  home: "tactic";
  target?: never;
  import?: never;
  publicRoute?: never;
}

export interface Application extends CheckedGoal {
  home: "upstream" | "registry";
  target: string;
  import: string;
  publicRoute: Route;
}

export type Answer = Tactic | Application;
export type Lemma = Upstream | Family | Registry | Tactic;

export const arrow = "\u2192";
const lambda = "\u03bb";
const open = "({[\u2983";
const close = ")}]\u2984";
const punctuation = open + close + ",:._=";

// Preserve operators in definition fingerprints. Search filters them from name overlap.
export function tokens(text: string): string[] {
  return text.match(/[(){}\u2983\u2984,\[\]:]|[^\s(){}\u2983\u2984,\[\]:]+/gu) ?? [];
}

export function depthChange(word: string): number {
  return open.includes(word) ? 1 : close.includes(word) ? -1 : 0;
}

function binderEnd(words: string[], start: number, implicit: boolean): number {
  const bracket = words[start];
  let i = start + 1;
  while (i < words.length && !depthChange(words[i]) && words[i] !== ":") i++;
  if (words[i] === ":") return i;
  // Untyped universe parameters and implicit lambda parameters.
  if (bracket === "{" && words[i] === "}" && implicit) return i;
  return start;
}

// Search accepts additional binder spellings without changing the stored
// fingerprint format used by the index, snapshots and reviewed answers.
export function normalize(statement: string, mode: "fingerprint" | "search" = "fingerprint"): string[] {
  const words = tokens(statement);
  const scopes = [new Map<string, string>()];
  const search = mode === "search";
  const implicitBinders = new Set<number>();
  const pendingLets: [string, string][] = [];
  let next = 0;
  function bind(names: string[]) {
    for (const name of names) {
      if (name !== "_") scopes.at(-1)!.set(name, "$" + ++next);
    }
  }

  return words.map((word, i) => {
    if (depthChange(word) === 1) {
      const end = binderEnd(words, i, i === 0 || words[i - 1] === arrow || implicitBinders.has(i));
      if (search && end > i && words[end] === "}") implicitBinders.add(end + 1);
      bind(words.slice(i + 1, end));
      scopes.push(new Map(scopes.at(-1)));
    } else if (depthChange(word) === -1 && scopes.length > 1) {
      scopes.pop();
    } else if (search && words[i - 1] === "let") {
      // A nonrecursive let only shadows the outer name after its initializer.
      const variable = "$" + ++next;
      pendingLets.push([word, variable]);
      return variable;
    } else if (search && word === "in" && pendingLets.length) {
      scopes.at(-1)!.set(...pendingLets.pop()!);
    } else if (word === lambda || (search && word === "∀")) {
      const params = [];
      let depth = 0;
      for (let j = i + 1; j < words.length; j++) {
        const param = words[j];
        // Grouped parameters are handled by binderEnd when we reach them.
        // Keep scanning for bare parameters on either side of a group.
        if (search && (depth > 0 || depthChange(param) === 1)) {
          if (!depth && param === "{") implicitBinders.add(j);
          depth += depthChange(param);
          continue;
        }
        if (depthChange(param) || param === lambda) break;
        if (search && (param === "." || param === arrow || param === ":" || (word === "∀" && param === ","))) {
          bind(params);
          break;
        }
        if (param.endsWith(".")) {
          bind([...params, param.slice(0, -1)]);
          break;
        }
        params.push(param);
      }
    }
    const [base, ...suffix] = word.split(".");
    const variable = scopes.at(-1)!.get(base);
    return variable ? [variable, ...suffix].join(".") : word;
  });
}

export function mentioned(words: string[]): string[] {
  return [...new Set(words.filter(w => !punctuation.includes(w) && w !== arrow &&
    w !== lambda && w !== "Type" && !/^(?:\$\d+|\d+$)/.test(w)))].sort();
}

export function fingerprint(statement: string, names = mentioned(normalize(statement))): string {
  const identity = [normalize(statement), [...new Set(names)].sort()];
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

export function signature(statement: string, definitions?: ReadonlyMap<string, string>): Signature & { statement: string } {
  const names = mentioned(normalize(statement)).map(name => definitions?.get(name) ?? name);
  return { statement, names, fingerprint: fingerprint(statement, names) };
}

export function ownerCount(sources: Source[]): number {
  return new Set(sources.map(s => s.repo.split("/")[0])).size;
}

// Keep the natural module.name when it is unique. Private helpers can
// repeat even the same type, so break remaining ties in source order.
export function disambiguate(cards: { id: string; fingerprint: string }[]) {
  const counts = new Map<string, number>();
  for (const { id } of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  const used = new Set(counts.keys());
  for (const card of cards) {
    if (counts.get(card.id) === 1) continue;
    const base = card.id + "~" + card.fingerprint.slice(0, 10);
    let id = base;
    for (let i = 2; used.has(id); i++) id = base + "-" + i;
    card.id = id;
    used.add(id);
  }
}
