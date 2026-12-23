/**
 * What to show for a card. Evidence gives way to the declaration it supports, and a
 * declaration without a public import comes with a proof that users can take instead.
 * @module
 */

import {
  applicationsOf,
  declarationOf,
  type Family,
  isFamily,
  Kind,
  type Lemma,
} from '../catalog/card.mts';

export interface Resolution {
  readonly card: Lemma;

  /** The family that led to this declaration. */
  readonly evidence?: Family;

  /** A checked proof of the same statement. */
  readonly copy?: Lemma | undefined;

  /** The id of a checked proof whose premises or types differ from the evidence. */
  readonly related?: string | undefined;
}

export type Resolver = (card: Lemma) => Resolution;

export function createResolver(cards: readonly Lemma[]): Resolver {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const substituteFor = createSubstituteLookup(cards);

  return (card) => {
    const unchanged = { card, copy: substituteFor(card) };
    if (!isFamily(card)) return unchanged;

    const target = declarationOf(card);
    if (!target) return unchanged;

    const declaration = byId.get(target);
    if (!declaration) throw new Error(`Missing declaration ${target}`);

    const isPrivate = declaration.kind === Kind.RATTLE_PRIVATE;
    const copy = isPrivate ? substituteFor(card) : undefined;
    const related = copy ? undefined : substituteFor(declaration)?.id;
    return { card: declaration, evidence: card, copy, related };
  };
}

/** Finds the public proof that replaces a private declaration or a reviewed family. */
export function createSubstituteLookup(cards: readonly Lemma[]) {
  const usable = cards.filter((card) => card.checked && card.imports);
  const library = new Map(
    usable.filter((card) => card.kind === Kind.RATTLE_LEMMAS).map((card) => [card.id, card]),
  );
  const copies = new Map(usable.flatMap(copiesIn).map((copy) => [copy.original, copy]));

  return (card: Lemma): Lemma | undefined => {
    // A reviewed family link can use different definitions from its witness.
    if (isFamily(card) && card.library) return library.get(card.library);
    if (card.kind !== Kind.RATTLE_PRIVATE) return undefined;

    const copy = copies.get(isFamily(card) ? card.declaration : card.id);
    return copy?.fingerprint === card.fingerprint ? copy.card : undefined;
  };
}

/** A proof copied from a private declaration, with the card that offers it. */
interface Copy {
  readonly original: string;
  readonly fingerprint: string;
  readonly card: Lemma;
}

function copiesIn(card: Lemma): Copy[] {
  return [card, ...applicationsOf(card)].flatMap((proof) => {
    const original = 'copiedFrom' in proof && proof.checked ? proof.copiedFrom : undefined;
    return original ? [{ original, fingerprint: proof.fingerprint, card }] : [];
  });
}
