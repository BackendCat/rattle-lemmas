/**
 * Reads the lemmas of this library from `src/`, as AnTT accepts them, and connects each one
 * with the family of proofs that it was made for.
 * @module
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  type Family,
  IdPrefix,
  Kind,
  type Registry,
  type Source,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { signature } from '../../cli/catalog/fingerprint.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { upstreamSource } from '../../cli/show/output.mts';
import { isPermissive } from '../harvest/licence.mts';
import { checkImports, checkLibrary } from '../shared/antt.mts';
import { definitions, type Head, readHeads, stripComments } from '../shared/declarations.mts';
import { Check, record } from '../shared/results.mts';

/** Reviewed family numbers for copied proofs with no upstream declaration. */
const FAMILY_NUMBERS = new Map([
  ['drop_take_swap', 51],
  ['take-append-add', 78],
  ['take-append-take-drop', 82],
  ['take-le', 85],
  ['set-mid', 87],
  ['replicate-items', 93],
  ['get-front', 129],
  ['drop-split', 144],
  ['pow256', 149],
  ['same-elem', 176],
]);

/** Where the proofs in the library come from. */
interface RegistryEvidence {
  copiedDeclarations: Upstream[];
  promotedFamilies: Family[];
  families: Family[];
}

/** A file in `src/`, line by line, with and without its comments. */
interface LibraryFile {
  area: string;
  module: string;
  lines: string[];
  code: string[];
}

export function checkedCards(declarations: Upstream[], families: Family[], cwd = ROOT): Registry[] {
  const declared = checkLibrary(cwd);
  const promotedFamilies = families.filter(
    (family) => family.id.startsWith(IdPrefix.HARVEST) || family.id.startsWith(IdPrefix.ADAPTED),
  );
  const originals = declarations.filter(
    (card) => card.kind === Kind.RATTLE_PRIVATE && card.sources.length > 0,
  );
  const replacements = readJson<object>(join(ROOT, 'data/review/replacements.json'));
  const copiedDeclarations = originals.filter((card) => !(card.id in replacements));
  const evidence = { copiedDeclarations, promotedFamilies, families };

  const cards: Registry[] = [];
  const answered = new Set<string>();
  const directory = join(cwd, 'src');
  const files = readdirSync(directory).filter((file) => file.endsWith('.antt'));
  for (const name of files.sort()) {
    const area = basename(name, '.antt');
    const module = `rattle_lemmas.${area}`;
    const text = readFileSync(join(directory, name), 'utf8');
    const source = stripComments(text);
    const file = { area, module, lines: text.split('\n'), code: source.split('\n') };
    for (const head of readHeads(source)) {
      if (!head.exported) {
        continue;
      }
      if (!declared[module]?.includes(head.name)) {
        throw new Error(`Missing declaration for ${module}.${head.name}`);
      }
      const card = registryCard(file, head, evidence);
      if (answered.has(card.family)) throw new Error(`Duplicate family for ${card.id}`);
      answered.add(card.family);
      cards.push(card);
    }
  }

  requireComplete(cards, evidence);
  checkImports(
    cards.flatMap((card) => card.imports),
    cwd,
  );
  return cards;
}

/** Every proof that was chosen for the library has to be in it. */
function requireComplete(cards: Registry[], evidence: RegistryEvidence) {
  const answered = new Set(cards.flatMap((card) => [card.family, card.copiedFrom]));
  const expected = [
    ...evidence.copiedDeclarations.map((card) => card.id),
    ...[...FAMILY_NUMBERS.values()].map((number) => `${IdPrefix.FAMILY}${number}`),
    ...evidence.promotedFamilies.map((family) => family.id),
  ];
  const missing = expected.filter((id) => !answered.has(id));
  if (missing.length > 0) {
    throw new Error(`No library lemma for ${missing.join(', ')}`);
  }
}

/** Exported for the tests. */
export function registryCard(file: LibraryFile, head: Head, evidence: RegistryEvidence): Registry {
  const { area, module, lines, code } = file;
  const { name, statement, line } = head;
  const id = `${module}.${name}`;

  // Imports in the final anonymous block apply only to its declarations.
  const scope = code
    .slice(0, line - 1)
    .join('\n')
    .replace(/^ {2}/gm, '');
  const fact = signature(statement, definitions(scope, module));
  const original = evidence.copiedDeclarations.find(
    (card) => card.fingerprint === fact.fingerprint && card.statement === statement,
  );

  // The Author line stands right above the declaration.
  const comment = lines[line - 2]?.trim();
  const source = original ? upstreamSource(original) : author(comment);
  if (!source || !isPermissive(source.licence)) {
    throw new Error(`No permissively licensed source for ${id}. Add lemmas with npm run promote`);
  }

  const added = evidence.promotedFamilies.find(
    (family) =>
      family.id === `${IdPrefix.HARVEST}${fact.fingerprint}` ||
      family.id === `${IdPrefix.ADAPTED}${fact.fingerprint}`,
  );
  if (added && !isUnchanged(added, statement, fact.fingerprint, comment)) {
    throw new Error(`Changed promotion for ${id}`);
  }
  const adapted = added?.id.startsWith(IdPrefix.ADAPTED);
  const phrases = adapted ? searchPhrases(lines[line - 3], id) : undefined;
  const family = added ?? familyOf(name, original, evidence.families);
  if (!family) throw new Error(`Missing family for ${id}`);

  return {
    id,
    name,
    area,
    module,
    line,
    ...fact,
    rattle: UPSTREAM,
    kind: Kind.RATTLE_LEMMAS,
    family: family.id,
    ...(phrases && { phrases }),
    ...(original && { copiedFrom: original.id }),
    publicRoute: { module, name },
    imports: [`from ${module} use ${name}`],
    mount: { rattle_lemmas: '.' },
    checked: true,
    sources: [source, ...family.sources.filter((other) => !isDeepStrictEqual(other, source))],
    alsoProvedBy: family.alsoProvedBy,
  };
}

function searchPhrases(comment: string, id: string): string[] {
  const phrases = comment?.match(/^-- Search: (.+)$/u)?.[1].split(' | ');
  if (!phrases?.length || phrases.some((phrase) => !phrase.trim().includes(' '))) {
    throw new Error(`Missing search phrases for ${id}`);
  }
  return phrases;
}

function isUnchanged(added: Family, statement: string, fingerprint: string, comment: string) {
  return (
    added.statement === statement &&
    added.fingerprint === fingerprint &&
    isDeepStrictEqual(author(comment), added.sources[0])
  );
}

function familyOf(name: string, original: Upstream | undefined, families: Family[]) {
  if (original) {
    return families.find((family) => 'declaration' in family && family.declaration === original.id);
  }

  const id = `${IdPrefix.FAMILY}${FAMILY_NUMBERS.get(name)}`;
  return families.find((family) => family.id === id && family.kind === Kind.LINK_ONLY);
}

/** Reads the credit above a copied proof, if its licence permits copying. */
export function author(comment: string): Source | undefined {
  const match =
    /^-- Author: (\S+) ([a-f0-9]{40}(?:[a-f0-9]{24})?) (.+) \(line (\d+), ([\w.+-]+)\)$/.exec(
      comment,
    );
  if (!match) return;

  const [, repo, commit, path, line, licence] = match;
  if (!isPermissive(licence)) return;
  return { repo, commit, path, line: Number(line), licence };
}

/** The comment that `author` reads. */
export function authorLine({ repo, commit, path, line, licence }: Source): string {
  return `-- Author: ${repo} ${commit} ${path} (line ${line}, ${licence})`;
}

/** Names on each family the lemma of the library that proves it. */
export function linkFamilies(families: Family[], cards: Registry[]) {
  const byFamily = new Map(cards.map((card) => [card.family, card]));
  for (const family of families) {
    const card = byFamily.get(family.id);
    if (card) {
      family.library = card.id;
    }
  }
  linkPromotions(families, cards);
}

/**
 * An older unresolved family and the promotion each keep their provenance.
 * Redirect only when both identify the same goal over the same definitions.
 */
export function linkPromotions(families: Family[], cards: Registry[]) {
  const promotions = cards.filter(
    (card) => card.family === `${IdPrefix.HARVEST}${card.fingerprint}`,
  );
  const promoted = new Map(promotions.map((card) => [card.fingerprint, card]));
  for (const family of families) {
    if (
      family.kind !== Kind.LINK_ONLY ||
      family.library ||
      !family.id.startsWith(IdPrefix.FAMILY)
    ) {
      continue;
    }
    const card = promoted.get(family.fingerprint);
    if (!card) {
      continue;
    }
    if (!isDeepStrictEqual(new Set(family.names), new Set(card.names))) {
      throw new Error(`Changed definitions for ${family.id}`);
    }
    family.library = card.id;
  }
}

export function verifyCard(stored: Registry, actual: Registry) {
  if (stored.checked !== true) {
    throw new Error(`Registry card not accepted: ${actual.id}`);
  }
  if (!isDeepStrictEqual(stored, actual)) {
    throw new Error(`Stale registry card: ${actual.id}. Run npm run regenerate`);
  }
}

export function indexRegistry(declarations: Upstream[], families: Family[]) {
  const cards = checkedCards(declarations, families);
  const directory = join(ROOT, 'data/cards');
  for (const card of cards) {
    verifyCard(readJson(join(directory, `${card.id}.json`)), card);
  }

  const stored = readdirSync(directory).filter((file) => file.endsWith('.json'));
  record(Check.REGISTRY, { total: stored.length, passed: cards.length });
  return cards;
}
