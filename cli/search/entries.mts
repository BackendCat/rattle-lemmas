import { type Application, applicationsOf, Kind, type Lemma, usesOf } from '../catalog/card.mts';
import { tokens } from '../query/syntax.mts';
import { describe, shortName } from './shape.mts';

// A statement prepared for comparison: a declaration or one of its examples.
export type Entry = ReturnType<typeof prepare>;

export type Origin = (name: string) => string;

export function createEntries(cards: Lemma[], origin: Origin, aliases: Iterable<string>) {
  // A reviewed family is evidence for a declaration, never an answer key.
  const declarations = cards.filter((card) => !('declaration' in card || 'library' in card));
  const known = vocabulary(declarations.flatMap((card) => [card, ...applicationsOf(card)]));
  for (const alias of aliases) {
    if (known.has(origin(alias))) known.add(alias);
  }

  const entries = declarations.flatMap((card) => [
    prepare(known, origin, card),
    ...applicationsOf(card).map((goal) => prepare(known, origin, card, goal)),
  ]);
  return { entries, known };
}

// signature() qualifies imports and local definitions. Raw tokens, including
// dotted field accesses, can instead be variables from enclosing proofs.
function vocabulary(cards: (Lemma | Application)[]) {
  const known = new Set<string>();

  for (const card of cards) {
    if (!card.statement || card.kind === Kind.LINK_ONLY) continue;
    const raw = new Set(tokens(card.statement));
    for (const name of usesOf(card)) {
      const dot = name.lastIndexOf('.');
      if (dot < 1 || (!card.uses && raw.has(name)) || !lexical(name)) continue;
      known.add(name);
      // A private abbreviation (e.g. a local x) cannot establish a global name.
      if (
        card.kind === Kind.RATTLE_PRIVATE &&
        'module' in card &&
        name.slice(0, dot) === card.module
      ) {
        continue;
      }
      known.add(shortName(name));
    }
  }

  return known;
}

function prepare(
  known: ReadonlySet<string>,
  origin: Origin,
  declaration: Lemma,
  application?: Application,
) {
  const card = application ?? declaration;
  const shape = card.statement ? describe(card.statement, known) : undefined;
  const names = new Set(usesOf(card).filter(lexical).map(shortName));
  const qualified = 'module' in card ? `${card.module}.${card.name}` : card.name;
  const definitions = new Set(usesOf(card).map(origin));
  return { card, declaration, application, shape, names, qualified, definitions };
}

// Operators participate in structural comparison and fingerprints only.
// Do not count e.g. std.Path.◌≡◌ as a shared definition in lexical search.
export function lexical(name: string) {
  const short = name.split('.').at(-1)!;
  return short !== 'Type' && !short.startsWith('$') && /\p{L}/u.test(short);
}
