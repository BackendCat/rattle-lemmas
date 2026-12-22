import {
  applicationsOf,
  declarationOf,
  type Family,
  isFamily,
  Kind,
  type Lemma,
  type Registry,
} from '../catalog/card.mts';

export interface Resolution {
  card: Lemma;
  evidence?: Family;
  copy?: Lemma;
  related?: string;
}

// Show a declaration in place of the evidence for it, and a checked copy
// or related proof where the declaration itself has no public import.
export function createResolver(cards: Lemma[]) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const substitute = createSubstituteLookup(cards);

  return (row: Lemma): Resolution => {
    const target = isFamily(row) ? declarationOf(row) : undefined;
    if (!isFamily(row) || !target) return { card: row, copy: substitute(row) };

    const card = byId.get(target);
    if (!card) throw new Error(`Missing declaration ${target}`);
    const copy = card.kind === Kind.RATTLE_PRIVATE ? substitute(row) : undefined;
    const related = copy ? undefined : substitute(card)?.id;
    return { card, evidence: row, copy, related };
  };
}

export function createSubstituteLookup(cards: Lemma[]) {
  const registry = new Map<string, Registry>();
  const copies = new Map<string, { target: Lemma; fingerprint: string }>();
  for (const card of cards) {
    if (!card.checked || !card.imports) continue;
    if (card.kind === Kind.RATTLE_LEMMAS) registry.set(card.id, card);
    for (const goal of [card, ...applicationsOf(card)]) {
      if ('copiedFrom' in goal && goal.copiedFrom && goal.checked) {
        copies.set(goal.copiedFrom, { target: card, fingerprint: goal.fingerprint });
      }
    }
  }

  return (card: Lemma) => {
    // A reviewed family link can use different definitions from its witness.
    if ('library' in card && card.library) return registry.get(card.library);
    if (card.kind !== Kind.RATTLE_PRIVATE) return;
    const copy = copies.get('declaration' in card ? card.declaration : card.id);
    if (copy?.fingerprint === card.fingerprint) return copy.target;
  };
}
