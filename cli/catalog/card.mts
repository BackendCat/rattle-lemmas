/**
 * The card of a lemma: one record of `data/index/`. It says what the lemma states, where the
 * proof comes from and how to use it. Field names and spellings are stored in the index and
 * printed by `--json`, so a change here breaks readers.
 * @module
 */

import { createHash } from 'node:crypto';
import { fingerprintInput, mentioned, normalize } from './syntax.mts';

export const Kind = {
  /** Exported by Rattle, ready to import. */
  RATTLE: 'rattle',

  /** Declared in Rattle without a public import. */
  RATTLE_PRIVATE: 'rattle-private',

  /** Part of this library. */
  RATTLE_LEMMAS: 'rattle-lemmas',

  /** A checked example proof to paste. */
  TACTIC: 'tactic',

  /** Seen elsewhere under terms that do not permit copying. */
  LINK_ONLY: 'link-only',
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export const Licence = { MIT: 'MIT', APACHE: 'Apache-2.0', CUSTOM: 'custom' } as const;
export type Licence = (typeof Licence)[keyof typeof Licence];

/** The GitHub repository of Rattle. */
export const RATTLE_REPOSITORY = 'anthropics/rattle';
export const RATTLE_URL = `https://github.com/${RATTLE_REPOSITORY}.git`;

/** Ids say where a proof comes from, also where only the id is known. */
export const IdPrefix = {
  /** A checked example proof. */
  TACTIC: 'tactic.',

  /** An example that applies a public lemma. */
  ANSWER: 'answer.',

  /** Evidence from the first reviews. */
  FAMILY: 'family.',

  /** Evidence for a proof that was copied into this library. */
  HARVEST: 'harvest.',
} as const;

/** A place on GitHub where the statement is proved. */
export interface Source {
  repo: string;
  commit: string;
  path: string;
  line: number;
  licence: string | null;
}

export interface Signature {
  /** Missing where the licence does not permit copying it. */
  statement: string | null;

  /** The hash that identifies a statement, whatever its variables are called. */
  fingerprint: string;

  /** The definitions as the author wrote them. Reviews refer to these. */
  names: string[];

  /** The same definitions as the compiler resolved them, when that differs. */
  uses?: string[];
}

interface Card extends Signature {
  id: string;
  name: string;
  area: string;

  /** The commit of Rattle that the card was made for. */
  rattle: string;

  /** Whether the proof was compiled here. */
  checked: boolean;

  sources: Source[];

  /** How many GitHub owners proved the same statement. */
  alsoProvedBy: number;

  /** Binders of the module, which an importing module has to repeat. */
  moduleParameters?: string;

  /** The start of a file that imports the lemma from such a module. */
  importFile?: string;

  /** What a reader has to know about the statement or the import. */
  notice?: string;
}

/** Where a public declaration can be imported from. */
export interface Route {
  module: string;
  name: string;
}

interface Importable {
  /** Goals that this lemma closes, each with a checked proof. */
  applications?: Application[];

  publicRoute: Route;
  imports: string[];

  /** The entries of `antt-project.json` that the imports need. */
  mount: Record<string, string>;
}

interface Unavailable {
  publicRoute?: never;
  imports?: never;
  mount?: never;
}

interface Located extends Card {
  statement: string;
  module: string;
  path: string;

  /** The real path when `path` goes through a symbolic link. */
  sourcePath?: string;

  licence?: string | null;
  line: number;
}

/** A declaration in a Rattle source file. */
export type Upstream = Located &
  (
    | ({ kind: typeof Kind.RATTLE } & Importable)
    | ({ kind: typeof Kind.RATTLE_PRIVATE } & Unavailable)
  );

interface FamilyCard extends Card {
  /** The index of the source that reviewers selected. */
  witness: number | null;

  /** The lemma of this library that proves the same statement. */
  library?: string;

  /** A complete file that applies `declaration` to this statement. */
  demonstration?: string;
}

/** Evidence that several people proved the same statement. */
export type Family = FamilyCard &
  (
    | ({ kind: typeof Kind.LINK_ONLY } & Unavailable)
    | ({ kind: typeof Kind.RATTLE; declaration: string } & Unavailable)
    | ({ kind: typeof Kind.RATTLE_PRIVATE; declaration: string } & Unavailable)
  );

/** A lemma of this library. */
export interface Registry extends Card, Importable {
  kind: typeof Kind.RATTLE_LEMMAS;
  statement: string;
  module: string;
  line: number;

  /** The id of the evidence that led to this lemma. */
  family: string;

  copiedFrom?: string;
}

/** What it takes to write a proof into a file. */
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

/** A proof that stands on its own. */
export interface Tactic extends CheckedGoal {
  kind: typeof Kind.TACTIC;
  target?: never;
  publicRoute?: never;
}

/** A proof that applies a public lemma, its `target`. */
export interface Application extends CheckedGoal {
  kind: typeof Kind.RATTLE | typeof Kind.RATTLE_LEMMAS;
  target: string;
  publicRoute: Route;
}

export type Answer = Tactic | Application;
export type Lemma = Upstream | Family | Registry | Tactic;

export function isUpstream(card: Lemma | Application): card is Upstream {
  return 'path' in card;
}

export function isFamily(card: Lemma | Application): card is Family {
  return 'witness' in card;
}

/** Whether the card is a proof to paste, not a declaration to import. */
export function isAnswer(card: Lemma | Application): card is Answer {
  return 'proof' in card;
}

export function isTacticId(id: string): boolean {
  return id.startsWith(IdPrefix.TACTIC);
}

export function qualifiedName(card: Lemma | Application): string {
  return 'module' in card ? `${card.module}.${card.name}` : card.name;
}

/** Everything that reads the `applications` of a card goes through here. */
export function applicationsOf(card: Lemma): Application[] {
  return card.publicRoute ? (card.applications ?? []) : [];
}

/** The compiler's names when they are recorded, else the names as written. */
export function usesOf(card: Signature): string[] {
  return card.uses ?? card.names;
}

/** The declaration that a family is evidence for, if there is one. */
export function declarationOf(family: Family): string | undefined {
  return family.library ?? ('declaration' in family ? family.declaration : undefined);
}

/**
 * Describes a statement for the index.
 *
 * @param definitions - The qualified name of each definition that the file imports.
 */
export function signature(
  statement: string,
  definitions?: ReadonlyMap<string, string>,
): Signature & { statement: string } {
  const names = mentioned(normalize(statement)).map((name) => definitions?.get(name) ?? name);
  return { statement, names, fingerprint: fingerprint(statement, names) };
}

export function fingerprint(statement: string, names?: string[]): string {
  return sha256(fingerprintInput(statement, names));
}

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/** Several repositories of one owner count once. */
export function ownerCount(sources: Source[]): number {
  return new Set(sources.map(({ repo }) => repo.split('/')[0])).size;
}

/** The part of a card that decides its id. */
interface Identity {
  id: string;
  readonly fingerprint: string;
}

/**
 * Keeps `module.name` as the id while it is unique. Private helpers can repeat both a name and
 * a type, so the remaining ties are numbered in source order.
 */
export function disambiguate(cards: readonly Identity[]) {
  const counts = new Map<string, number>();
  for (const { id } of cards) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const used = new Set(counts.keys());
  for (const card of cards) {
    if (counts.get(card.id) === 1) continue;

    const base = `${card.id}~${card.fingerprint.slice(0, 10)}`;
    let id = base;
    for (let copy = 2; used.has(id); copy++) {
      id = `${base}-${copy}`;
    }

    card.id = id;
    used.add(id);
  }
}
