/**
 * Cards of every kind, with each optional field present in one card and absent from another.
 * The contract is read from their output, so it does not depend on what the index holds.
 * @module
 */

import { Kind, type Lemma, Licence, type Source } from '../../cli/catalog/card.mts';

const SOURCE: Source = {
  repo: 'a/b',
  commit: 'c',
  path: 'A.antt',
  line: 1,
  licence: Licence.MIT,
};
const LOCATION = { module: 'A', path: SOURCE.path, line: 1 };
const ROUTE = {
  publicRoute: { module: 'A', name: 'a' },
  imports: ['from Rattle.std.specs.Lemmas.Fs use a'],
  mount: { 'Rattle.std': 'std' },
};
const CONTEXT = {
  moduleParameters: '{l}',
  importFile: 'mod Consumer {l} where\nfrom A {l} use a',
  notice: 'As written',
};
const CARD = {
  name: 'a',
  statement: 'Bool',
  fingerprint: 'f',
  names: ['Bool'],
  area: 'A',
  checked: true,
  rattle: 'r',
  also_proved_by: 1,
  sources: [SOURCE, { ...SOURCE, licence: null }],
};
const RECIPE = { imports: [], parameters: [], proof: 'a', mount: {} };

/** The id that a rename leads to. */
export const RENAMED_ID = 'library';

export const SAMPLE_CARDS: Lemma[] = [
  { ...CARD, ...LOCATION, ...ROUTE, ...CONTEXT, id: 'parameterized', kind: Kind.RATTLE },
  { ...CARD, ...LOCATION, ...ROUTE, id: 'public', kind: Kind.RATTLE },
  { ...CARD, ...LOCATION, id: 'hidden', kind: Kind.RATTLE_PRIVATE },
  { ...CARD, ...LOCATION, ...ROUTE, id: RENAMED_ID, kind: Kind.RATTLE_LEMMAS, family: 'family' },
  {
    ...CARD,
    ...RECIPE,
    id: 'proof',
    kind: Kind.TACTIC,
    statement: 'True',
    copiedFrom: 'hidden',
    imports: ['from A use a'],
  },
  { ...CARD, ...LOCATION, id: 'private', kind: Kind.RATTLE_PRIVATE },
  {
    ...CARD,
    ...LOCATION,
    ...ROUTE,
    id: 'copy',
    kind: Kind.RATTLE_LEMMAS,
    family: 'other',
    copiedFrom: 'private',
  },
  { ...CARD, ...RECIPE, id: 'simple', kind: Kind.TACTIC },
  { ...CARD, id: 'restricted', kind: Kind.LINK_ONLY, witness: null, statement: null },
  {
    ...CARD,
    id: 'family',
    kind: Kind.RATTLE,
    declaration: 'public',
    demonstration: 'a',
    witness: 0,
  },
  {
    ...CARD,
    id: 'other',
    kind: Kind.RATTLE_PRIVATE,
    declaration: 'hidden',
    witness: 0,
    statement: 'True',
    fingerprint: 'g',
  },
  {
    ...CARD,
    id: 'closed',
    kind: Kind.RATTLE,
    declaration: 'public',
    witness: null,
    statement: null,
  },
];
