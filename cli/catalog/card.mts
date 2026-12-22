import { createHash } from 'node:crypto';
import { fingerprintInput, mentioned, normalize } from '../query/syntax.mts';

export * from '../query/syntax.mts';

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
  // Keep the historical vocabulary and fingerprint for reviewed identity.
  // Search and show can additionally use the compiler's resolved names.
  uses?: string[];
}

interface Card extends Signature {
  id: string;
  name: string;
  area: string;
  rattle: string;
  checked: boolean;
  sources: Source[];
  also_proved_by: number;
}

interface Located extends Card {
  statement: string;
  module: string;
  path: string;
  sourcePath?: string;
  licence?: string | null;
  line: number;
}

export interface Route {
  module: string;
  name: string;
}

interface Importable {
  applications?: Application[];
  publicRoute: Route;
  imports: string[];
  mount: Record<string, string>;
}

interface Unavailable {
  publicRoute?: never;
  imports?: never;
  mount?: never;
}

export type Upstream = Located &
  (({ kind: 'rattle' } & Importable) | ({ kind: 'rattle-private' } & Unavailable));

export type Family = Card & { witness: number | null; library?: string; demonstration?: string } & (
    | ({ kind: 'link-only' } & Unavailable)
    | ({ kind: 'rattle'; declaration: string } & Unavailable)
    | ({ kind: 'rattle-private'; declaration: string } & Unavailable)
  );
export interface Registry extends Card, Importable {
  kind: 'rattle-lemmas';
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
  copiedFrom?: string;
  statement: string;
  mount: Record<string, string>;
}

export interface Tactic extends CheckedGoal {
  kind: 'tactic';
  target?: never;
  publicRoute?: never;
}

export interface Application extends CheckedGoal {
  kind: 'rattle' | 'rattle-lemmas';
  target: string;
  publicRoute: Route;
}

export type Answer = Tactic | Application;
export type Lemma = Upstream | Family | Registry | Tactic;

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function fingerprint(statement: string, names?: string[]): string {
  return sha256(fingerprintInput(statement, names));
}

export function signature(
  statement: string,
  definitions?: ReadonlyMap<string, string>,
): Signature & { statement: string } {
  const names = mentioned(normalize(statement)).map((name) => definitions?.get(name) ?? name);
  return { statement, names, fingerprint: fingerprint(statement, names) };
}

export function ownerCount(sources: Source[]): number {
  return new Set(sources.map((s) => s.repo.split('/')[0])).size;
}

// Keep the natural module.name when it is unique. Private helpers can
// repeat even the same type, so break remaining ties in source order.
export function disambiguate(cards: { id: string; fingerprint: string }[]) {
  const counts = new Map<string, number>();
  for (const { id } of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  const used = new Set(counts.keys());
  for (const card of cards) {
    if (counts.get(card.id) === 1) continue;
    const base = `${card.id}~${card.fingerprint.slice(0, 10)}`;
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
    card.id = id;
    used.add(id);
  }
}
