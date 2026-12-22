import { createHash } from 'node:crypto';
import { fingerprintInput, mentioned, normalize } from '../query/syntax.mts';

// Where a proof comes from and how to use it. The spellings in this file
// are public or stored, so a change breaks readers.
export const Kind = {
  // Exported by Rattle, ready to import.
  RATTLE: 'rattle',
  // Declared in Rattle without a public import.
  RATTLE_PRIVATE: 'rattle-private',
  // Part of this library.
  RATTLE_LEMMAS: 'rattle-lemmas',
  // A checked example proof to paste.
  TACTIC: 'tactic',
  // Seen elsewhere under terms that do not permit copying.
  LINK_ONLY: 'link-only',
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export const Licence = { MIT: 'MIT', APACHE: 'Apache-2.0', CUSTOM: 'custom' } as const;
export type Licence = (typeof Licence)[keyof typeof Licence];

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
  (
    | ({ kind: typeof Kind.RATTLE } & Importable)
    | ({ kind: typeof Kind.RATTLE_PRIVATE } & Unavailable)
  );

export type Family = Card & { witness: number | null; library?: string; demonstration?: string } & (
    | ({ kind: typeof Kind.LINK_ONLY } & Unavailable)
    | ({ kind: typeof Kind.RATTLE; declaration: string } & Unavailable)
    | ({ kind: typeof Kind.RATTLE_PRIVATE; declaration: string } & Unavailable)
  );
export interface Registry extends Card, Importable {
  kind: typeof Kind.RATTLE_LEMMAS;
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
  kind: typeof Kind.TACTIC;
  target?: never;
  publicRoute?: never;
}

export interface Application extends CheckedGoal {
  kind: typeof Kind.RATTLE | typeof Kind.RATTLE_LEMMAS;
  target: string;
  publicRoute: Route;
}

export type Answer = Tactic | Application;
export type Lemma = Upstream | Family | Registry | Tactic;

// A declaration in a Rattle source file.
export function isUpstream(card: Lemma | Application): card is Upstream {
  return 'path' in card;
}

// Evidence that several people proved the same statement.
export function isFamily(card: Lemma | Application): card is Family {
  return 'witness' in card;
}

export function applicationsOf(card: Lemma): Application[] {
  return 'applications' in card ? (card.applications ?? []) : [];
}

// The compiler's names when they are recorded, else the names as written.
export function usesOf(card: Signature): string[] {
  return card.uses ?? card.names;
}

// The declaration that a reviewed family is evidence for, if there is one.
export function declarationOf(family: Family): string | undefined {
  return family.library ?? ('declaration' in family ? family.declaration : undefined);
}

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
