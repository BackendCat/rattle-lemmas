/**
 * Assembles the search index from its parts and writes the files in `data/index`.
 * @module
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type Answer,
  applicationsOf,
  declarationOf,
  type Family,
  isAnswer,
  isFamily,
  isUpstream,
  Kind,
  type Lemma,
  qualifiedName,
  type Recipe,
  type Registry,
  type Upstream,
  usesOf,
} from '../../cli/catalog/card.mts';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { exampleFile, upstreamSource } from '../../cli/show/output.mts';
import { plainName } from '../shared/declarations.mts';
import { writeJson } from '../shared/json.mts';
import {
  checkIndex,
  inspect,
  namesWithoutCard,
  PRELUDE,
  publicNames,
  usedNames,
} from './compiler.mts';
import type { Inventory } from './index-upstream.mts';

/** One file of the index. */
export type Area = [name: string, cards: Lemma[]];

/**
 * Adds to the cards what the checked answers show: the goals that a lemma closes, the
 * demonstration of a family and which lemmas were used in a proof.
 */
export function addExamples(
  declarations: Upstream[],
  families: Family[],
  registry: Registry[],
  answers: Answer[],
) {
  const targets = new Map([...declarations, ...registry].map((card) => [card.id, card]));
  attachApplications(targets, answers);
  addDemonstrations(targets, families);
  markChecked(declarations, answers);
}

/**
 * Records the compiler's names on the cards, writes the index and checks what it wrote. Reviewed
 * cards and the discovery ledger retain their original signatures.
 *
 * @returns the definition behind each public name, from the compiler.
 */
export function writeIndex(
  inventory: Inventory,
  families: Family[],
  registry: Registry[],
  answers: Answer[],
): Map<string, string> {
  const { cards: declarations, projects } = inventory;
  const tactics = answers.filter((answer) => answer.kind === Kind.TACTIC);
  const cards = [...declarations, ...families, ...registry, ...tactics];
  const lemmas = [...declarations, ...registry];
  const areas = groupByArea(cards);
  const directory = join(ROOT, 'data/index');
  const setup = Object.fromEntries(projects.map(({ name, ...config }) => [name, config]));

  const importable = declarations.filter((card) => card.kind === Kind.RATTLE).length;
  const hidden = declarations.length - importable;
  console.log(
    `${declarations.length} upstream lemmas, ${importable} importable, ${hidden} hidden,`,
    `${families.length} ecosystem families, ${registry.length} checked registry lemmas,`,
    `${answers.length} checked proof lines`,
  );

  const compilerFiles = mkdtempSync(join(tmpdir(), 'lemma-compiler-'));
  try {
    const compiler = inspect(compilerFiles, projects);
    const bindings = publicNames(compiler);
    const references = usedNames(compiler, lemmas);
    for (const card of lemmas) {
      const uses = references.get(card.id);
      if (uses) {
        card.uses = uses;
      }
    }
    const reexports = { ...inventory.reexports, ...compilerAliases(bindings) };

    writeAreas(directory, areas);
    writeJson(join(directory, 'reexports.json'), usedAliases(reexports, [...cards, ...answers]));
    writeJson(join(directory, 'names.json'), namesWithoutCard(bindings, declarations));
    writeJson(join(directory, 'projects.json'), setup);
    writeFileSync(join(directory, 'LEMMAS.md'), markdown(areas));

    checkIndex(compiler, bindings, references);
    return bindings;
  } finally {
    rmSync(compilerFiles, { recursive: true, force: true });
  }
}

function attachApplications(targets: Map<string, Upstream | Registry>, answers: Answer[]) {
  for (const answer of answers) {
    if (answer.kind === Kind.TACTIC) continue;
    const target = targets.get(answer.target);
    if (!target?.imports) throw new Error(`Missing declaration ${answer.target}`);
    target.applications ??= [];
    target.applications.push(answer);
  }
}

/**
 * These specializations accompany evidence only. They are checked in the
 * installed consumer project and do not enter the ranked goal corpus.
 */
function addDemonstrations(targets: Map<string, Upstream | Registry>, families: Family[]) {
  const recipes = readJson<Record<string, Recipe>>(
    join(ROOT, 'data/review/family-applications.json'),
  );
  for (const [id, recipe] of Object.entries(recipes)) {
    const family = families.find((candidate) => candidate.id === id);
    const target = family && targets.get(declarationOf(family) ?? '');
    if (!target?.imports || !family?.statement) {
      throw new Error(`Missing family application target ${id}`);
    }

    family.demonstration = exampleFile({
      ...recipe,
      imports: [...recipe.imports, ...target.imports],
      statement: family.statement,
      proof: recipe.proof.replace('@', target.publicRoute.name),
    });
  }
}

function markChecked(declarations: Upstream[], answers: Answer[]) {
  const checked = answers.filter((answer) => answer.checked);
  const exercised = new Set(checked.flatMap((answer) => answer.imports));
  for (const card of declarations) {
    if (card.kind === Kind.RATTLE && exercised.has(card.imports[0])) {
      card.checked = true;
    }
  }
}

function groupByArea(cards: Lemma[]): Area[] {
  const areas = new Map<string, Lemma[]>();
  for (const card of cards) {
    const listed = areas.get(card.area) ?? [];
    listed.push(card);
    areas.set(card.area, listed);
  }
  return [...areas].sort(([left], [right]) => (left < right ? -1 : 1));
}

/** Replaces the area files in the directory, and removes those of earlier areas. */
export function writeAreas(directory: string, areas: Area[]) {
  const path = join(directory, 'areas.json');
  const previous = existsSync(path) ? Object.keys(readJson<object>(path)) : [];
  mkdirSync(directory, { recursive: true });
  for (const [area, cards] of areas) {
    writeRecords(join(directory, `${area}.jsonl`), cards);
  }

  const manifest = Object.fromEntries(areas.map(([area, cards]) => [area, cards.length]));
  for (const old of previous) {
    if (Object.hasOwn(manifest, old)) {
      continue;
    }
    if (!/^[A-Za-z][\w.-]*$/.test(old) || ['areas', 'counts', 'names', 'projects'].includes(old)) {
      throw new Error(`Invalid old area ${old}`);
    }
    rmSync(join(directory, `${old}.jsonl`), { force: true });
  }
  writeJson(path, manifest);
}

/** The compiler's re-exports by the names that the index uses. */
function compilerAliases(bindings: Map<string, string>): Record<string, string> {
  const renamed = [...bindings].filter(([path, origin]) => path !== origin);
  return Object.fromEntries(renamed.map(([path, origin]) => [plainName(path), plainName(origin)]));
}

/**
 * Follow chains once at build time. Keep only aliases of indexed lemmas and of definitions
 * that occur in an indexed statement, including checked applications.
 */
function usedAliases(reexports: Record<string, string>, cards: (Lemma | Answer)[]) {
  const lemmas = cards.filter((card) => card.kind === Kind.RATTLE && 'publicRoute' in card);
  const used = new Set([
    ...cards.flatMap(usesOf).map((name) => originOf(name, reexports)),
    ...lemmas.map((card) => qualifiedName(card)),
  ]);
  const aliases = Object.keys(reexports)
    .map((alias) => [alias, originOf(alias, reexports)])
    .filter(([alias, origin]) => alias !== origin)
    .filter(([alias, origin]) => used.has(origin) || alias.startsWith(PRELUDE));
  return Object.fromEntries(aliases);
}

function originOf(alias: string, reexports: Record<string, string>): string {
  const seen = new Set<string>();
  let name = alias;
  while (Object.hasOwn(reexports, name) && !seen.has(name)) {
    seen.add(name);
    name = reexports[name];
  }
  return name;
}

function markdown(areas: Area[]): string {
  const lines = [
    '# Lemmas',
    '',
    `Rattle revision ${code(UPSTREAM)}.`,
    '',
    'AnTT checks library imports and examples. Rattle publishes other imports through its exports.',
    'Private entries have no standalone import here. An excerpt can depend on assumptions in the surrounding proof.',
    'See [Using the library](../../docs/USING.md) for setup.',
    '',
  ];
  for (const [area, cards] of areas) {
    lines.push(
      `## ${area}`,
      '',
      '| Name | Kind | Import or proof | Statement | Owners |',
      '|---|---|---|---|---:|',
    );
    for (const card of cards) {
      for (const item of [card, ...applicationsOf(card)]) {
        const target = isFamily(item) ? declarationOf(item) : undefined;
        const route = target
          ? `Evidence for ${code(target)}`
          : stepsOf(item).map(code).join('<br>') || '-';
        const statement = item.statement ? code(item.statement) : 'Link only';
        const guidance = item.notice ? [route, code(item.notice)].join('<br>') : route;
        const cells = [sourceLink(item), item.kind, guidance, statement, item.alsoProvedBy];
        lines.push(`| ${cells.join(' | ')} |`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

function stepsOf(item: Lemma | Answer): string[] {
  if (!isAnswer(item)) return item.imports ?? [];

  const unfolding = item.unfold ? [`unfolding ${item.unfold}`] : [];
  const binders = item.parameters.length > 0 ? [`Parameters: ${item.parameters.join(' ')}`] : [];
  return [...item.imports, ...unfolding, ...binders, item.proof];
}

function sourceLink(card: Lemma | Answer): string {
  if ('family' in card) {
    return `[${code(card.name)}](../../src/${card.area}.antt#L${card.line})`;
  }

  const witness = isFamily(card) ? (card.witness ?? 0) : 0;
  const source = isUpstream(card) ? upstreamSource(card) : card.sources[witness];
  if (source.repo === 'liubf21/rattle-lz4' || source.repo === 'liubf21/rattle-bpe') {
    return `${code(card.name)} (${source.repo}, no longer public)`;
  }
  const path = source.path.split('/').map(encodeURIComponent).join('/');
  const url = `https://github.com/${source.repo}/blob/${source.commit}/${path}`;
  return `[${code(card.name)}](${url}#L${source.line})`;
}

function code(text: string): string {
  return `\x60${text.replaceAll('|', '\\|')}\x60`;
}
