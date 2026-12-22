import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  type Family,
  Kind,
  type Registry,
  type Source,
  signature,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { readJson, root, upstream } from '../../cli/paths.mts';
import { upstreamSource } from '../../cli/show/output.mts';
import { checkImports, checkLibrary } from '../checks/antt.mts';
import { record } from '../checks/results.mts';
import { permissive } from '../harvest/licence.mts';
import { definitions, harvest, stripComments } from '../index/declarations.mts';

// Reviewed family numbers for proofs with no upstream declaration.
const recursive = new Map([
  ['drop_take_swap', 51],
  ['take-append-add', 78],
  ['take-append-take-drop', 82],
  ['take-le', 85],
  ['set-mid', 87],
  ['replicate-items', 93],
  ['get_elem?-append-singleton', 101],
  ['get-front', 129],
  ['drop-split', 144],
  ['pow256', 149],
  ['same-elem', 176],
  ['length-digits_within', 185],
]);

export function author(comment: string): Source | undefined {
  const match =
    /^-- Author: (\S+) ([a-f0-9]{40}(?:[a-f0-9]{24})?) (.+) \(line (\d+), ([\w.+-]+)\)$/.exec(
      comment,
    );
  if (!match || !permissive.has(match[5])) return;
  const [, repo, commit, path, line, licence] = match;
  return { repo, commit, path, line: Number(line), licence };
}

function sourcesOf(family: Family, original: Upstream | undefined, comment: string): Source[] {
  const source = original ? upstreamSource(original) : author(comment);
  if (!source) {
    if (family.witness !== null) throw new Error(`Missing attribution for ${family.id}`);
    return family.sources;
  }
  return [source, ...family.sources.filter((s) => !isDeepStrictEqual(s, source))];
}

// An older unresolved family and the promotion each keep their provenance.
// Redirect only when both identify the same goal over the same definitions.
export function linkPromotions(families: Family[], cards: Registry[]) {
  const promoted = new Map(
    cards.filter((c) => c.family === `harvest.${c.fingerprint}`).map((c) => [c.fingerprint, c]),
  );
  for (const family of families) {
    if (family.kind !== Kind.LINK_ONLY || family.library || !family.id.startsWith('family.')) {
      continue;
    }
    const card = promoted.get(family.fingerprint);
    if (!card) continue;
    if (!isDeepStrictEqual(new Set(family.names), new Set(card.names))) {
      throw new Error(`Changed definitions for ${family.id}`);
    }
    family.library = card.id;
  }
}

export function checkedCards(declarations: Upstream[], families: Family[], cwd = root): Registry[] {
  const checked = checkLibrary(cwd);
  const additions = families.filter((f) => f.id.startsWith('harvest.'));
  const originals = declarations.filter(
    (c) => c.kind === Kind.RATTLE_PRIVATE && c.sources.length > 0,
  );
  const replacements = readJson<object>(join(root, 'data/replacements.json'));
  const cards: Registry[] = [];
  const directory = join(cwd, 'src');
  for (const file of readdirSync(directory)
    .filter((f) => f.endsWith('.antt'))
    .sort()) {
    const area = file.slice(0, -5);
    const module = `rattle_lemmas.${area}`;
    const text = readFileSync(join(directory, file), 'utf8');
    const lines = text.split('\n');
    const source = stripComments(text);
    const code = source.split('\n');
    for (const { name, statement, line, exported } of harvest(source)) {
      if (!exported) continue;
      const id = `${module}.${name}`;
      if (!checked[module]?.includes(name)) throw new Error(`Missing declaration for ${id}`);
      // Imports in the final anonymous block apply only to its declarations.
      const prefix = code
        .slice(0, line - 1)
        .join('\n')
        .replace(/^ {2}/gm, '');
      const fact = signature(statement, definitions(prefix, module));
      const original = originals.find(
        (c) =>
          c.fingerprint === fact.fingerprint &&
          c.statement === statement &&
          !(c.id in replacements),
      );
      const added = additions.find((f) => f.id === `harvest.${fact.fingerprint}`);
      if (
        added &&
        (added.statement !== statement ||
          added.fingerprint !== fact.fingerprint ||
          !isDeepStrictEqual(author(lines[line - 2]?.trim()), added.sources[0]))
      ) {
        throw new Error(`Changed promotion for ${id}`);
      }
      const family =
        added ??
        (original
          ? families.find((f) => 'declaration' in f && f.declaration === original.id)
          : families.find(
              (f) => f.id === `family.${recursive.get(name)}` && f.kind === Kind.LINK_ONLY,
            ));
      if (!family || family.library) throw new Error(`Missing or duplicate family for ${id}`);
      family.library = id;
      cards.push({
        id,
        name,
        area,
        module,
        line,
        ...fact,
        rattle: upstream,
        kind: Kind.RATTLE_LEMMAS,
        family: family.id,
        ...(original && { copiedFrom: original.id }),
        publicRoute: { module, name },
        imports: [`from ${module} use ${name}`],
        mount: { rattle_lemmas: '.' },
        checked: true,
        sources: sourcesOf(family, original, lines[line - 2]?.trim()),
        also_proved_by: family.also_proved_by,
      });
    }
  }
  if (
    cards.length !==
    originals.length - Object.keys(replacements).length + recursive.size + additions.length
  ) {
    throw new Error('Incomplete registry');
  }
  checkImports(
    cards.flatMap((card) => card.imports),
    cwd,
  );
  linkPromotions(families, cards);
  return cards;
}

export function verifyCard(stored: Registry, actual: Registry) {
  if (stored.checked !== true) {
    throw new Error(`Registry card not accepted: ${actual.id}`);
  }
  if (!isDeepStrictEqual(stored, actual)) throw new Error(`Stale registry card: ${actual.id}`);
}

export function indexRegistry(declarations: Upstream[], families: Family[]) {
  const cards = checkedCards(declarations, families);
  const directory = join(root, 'data/cards');
  const total = readdirSync(directory).filter((f) => f.endsWith('.json')).length;
  let passed = 0;
  for (const card of cards) {
    verifyCard(readJson(join(directory, `${card.id}.json`)), card);
    passed++;
  }
  record('registry', { total, passed });
  return cards;
}
