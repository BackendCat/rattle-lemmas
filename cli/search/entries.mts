/**
 * The statements that a search compares with the query. Every declaration of the index and
 * every checked example is one entry, read once when the program starts.
 * @module
 */

import {
  type Application,
  applicationsOf,
  declarationOf,
  isFamily,
  isUpstream,
  Kind,
  type Lemma,
  qualifiedName,
  usesOf,
} from '../catalog/card.mts';
import { isVariable, lastComponent, tokens } from '../catalog/syntax.mts';
import { describe, type Shape, shortName } from './shape.mts';

/** Follows a re-export to the name of the original definition. */
export type Origin = (name: string) => string;

/** A statement of the index, prepared for comparison. */
export interface Entry {
  /** What a result shows when this entry matches. */
  readonly declaration: Lemma;

  /** The example that the statement belongs to, or `undefined` for the declaration itself. */
  readonly application?: Application | undefined;

  /** Whichever of the two carries the statement. */
  readonly card: Lemma | Application;

  /** Missing when the licence keeps the statement out of the index. */
  readonly shape?: Shape | undefined;

  readonly qualifiedName: string;

  /** Short names of the definitions, for queries that omit the module. */
  readonly names: ReadonlySet<string>;

  /** The same definitions under their original qualified names. */
  readonly definitions: ReadonlySet<string>;
}

/** A reviewed family is evidence for a declaration and never becomes an entry itself. */
export function declarationsOf(cards: readonly Lemma[]): Lemma[] {
  return cards.filter((card) => !(isFamily(card) && declarationOf(card)));
}

export function createEntries(
  declarations: readonly Lemma[],
  vocabulary: ReadonlySet<string>,
  origin: Origin,
): Entry[] {
  return declarations.flatMap((declaration) => [
    createEntry(declaration, undefined, vocabulary, origin),
    ...applicationsOf(declaration).map((application) =>
      createEntry(declaration, application, vocabulary, origin),
    ),
  ]);
}

function createEntry(
  declaration: Lemma,
  application: Application | undefined,
  vocabulary: ReadonlySet<string>,
  origin: Origin,
): Entry {
  const card = application ?? declaration;
  const uses = usesOf(card);

  return {
    declaration,
    application,
    card,
    shape: card.statement ? describe(card.statement, vocabulary) : undefined,
    qualifiedName: qualifiedName(card),
    names: new Set(uses.filter(isDefinitionName).map(shortName)),
    definitions: new Set(uses.map(origin)),
  };
}

/** The names that the index can recognize in a pasted goal, both qualified and short. */
export function createVocabulary(
  declarations: readonly Lemma[],
  reexports: readonly string[],
  origin: Origin,
): Set<string> {
  const vocabulary = new Set<string>();
  for (const declaration of declarations) {
    addDefinitions(vocabulary, declaration);
    for (const application of applicationsOf(declaration)) {
      addDefinitions(vocabulary, application);
    }
  }
  for (const name of reexports) {
    if (vocabulary.has(origin(name))) {
      vocabulary.add(name);
    }
  }

  return vocabulary;
}

function addDefinitions(vocabulary: Set<string>, card: Lemma | Application) {
  if (!card.statement || card.kind === Kind.LINK_ONLY) return;

  // Without the compiler's names, a dotted word can be a variable of an enclosing proof.
  const writtenWords = new Set(card.uses ? [] : tokens(card.statement));
  for (const name of usesOf(card)) {
    const module = name.slice(0, Math.max(0, name.lastIndexOf('.')));
    if (!module || writtenWords.has(name) || !isDefinitionName(name)) continue;
    vocabulary.add(name);

    // A private abbreviation, such as a local `x`, cannot establish a global short name.
    const isPrivateHelper =
      card.kind === Kind.RATTLE_PRIVATE && isUpstream(card) && card.module === module;
    if (!isPrivateHelper) {
      vocabulary.add(shortName(name));
    }
  }
}

/**
 * Whether a name counts as shared vocabulary. Operators such as `std.Path.◌≡◌`
 * take part in shapes and fingerprints only.
 */
export function isDefinitionName(name: string): boolean {
  const last = lastComponent(name);
  return last !== 'Type' && !isVariable(last) && /\p{L}/u.test(last);
}

/** Whether a word is a hexadecimal literal, whose `x` and digits look like letters of a name. */
export function isHexLiteral(word: string): boolean {
  return /^0x[\da-f_]+$/i.test(word);
}

/**
 * Whether a word is an operator with a letter or number type attached, such as `*ℕ` or `∷ᴸ`.
 * Goals print it like that, and most of these have another name in the index.
 */
export function isSuffixedOperator(word: string): boolean {
  return /^[^\p{L}\p{N}\s_.]+(?:Nat|[\p{Lm}\p{No}ℕℤℚℝ]+)$/u.test(word);
}
