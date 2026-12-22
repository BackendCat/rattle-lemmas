import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Answer,
  type Family,
  Kind,
  type Lemma,
  type Recipe,
  type Registry,
} from '../../cli/catalog/card.mts';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { readJson, root, upstream } from '../../cli/paths.mts';
import { example } from '../../cli/show/output.mts';
import { importContext } from '../checks/audit-consumers.mts';
import { withCompiler } from './compiler.mts';
import type { indexUpstream } from './index-upstream.mts';

function code(value: string): string {
  return `\x60${value.replaceAll('|', '\\|')}\x60`;
}

function sourceLink(card: Lemma | Answer): string {
  if ('family' in card) {
    return `[${code(card.name)}](../../src/${card.area}.antt#L${card.line})`;
  }
  const source =
    'path' in card
      ? {
          repo: 'anthropics/rattle',
          commit: upstream,
          path: card.sourcePath ?? card.path,
          line: card.line,
        }
      : card.sources['witness' in card ? (card.witness ?? 0) : 0];
  const path = source.path.split('/').map(encodeURIComponent).join('/');
  const url = `https://github.com/${source.repo}/blob/${source.commit}/${path}`;
  return `[${code(card.name)}](${url}#L${source.line})`;
}

function groupByArea(cards: Lemma[]) {
  const areas = new Map<string, Lemma[]>();
  for (const card of cards) {
    if (!areas.has(card.area)) areas.set(card.area, []);
    areas.get(card.area)!.push(card);
  }
  return [...areas.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function markdown(areas: [string, Lemma[]][]): string {
  const lines = [
    '# Lemmas',
    '',
    `Rattle revision ${code(upstream)}.`,
    '',
    'AnTT checks library imports and examples. Rattle publishes other imports through its exports.',
    'Private lemmas have no public import.',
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
      const applications = 'applications' in card ? (card.applications ?? []) : [];
      for (const item of [card, ...applications]) {
        const steps =
          'proof' in item
            ? [...item.imports, ...(item.unfold ? [`unfolding ${item.unfold}`] : []), item.proof]
            : (item.imports ?? []);
        const target =
          'witness' in item && (item.library ?? ('declaration' in item && item.declaration));
        const route = target ? `Evidence for ${code(target)}` : steps.map(code).join('<br>') || '-';
        const statement = item.statement ? code(item.statement) : 'Link only';
        lines.push(
          '| ' +
            [sourceLink(item), item.kind, route, statement, item.also_proved_by].join(' | ') +
            ' |',
        );
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function writeIndex(
  inventory: ReturnType<typeof indexUpstream>,
  families: Family[],
  registry: Registry[],
  answers: Answer[],
) {
  const { cards: declarations, projects, named, reexports } = inventory;
  for (const [card, params] of named) Object.assign(card, importContext(card, params));
  const targets = new Map([...declarations, ...registry].map((card) => [card.id, card]));
  const cards: Lemma[] = [...declarations, ...families, ...registry];
  for (const answer of answers) {
    if (answer.kind === Kind.TACTIC) {
      cards.push(answer);
      continue;
    }
    const target = targets.get(answer.target);
    if (!target?.imports) throw new Error(`Missing declaration ${answer.target}`);
    target.applications ??= [];
    target.applications.push(answer);
  }
  // These specializations accompany evidence only. They are checked in the
  // installed consumer project and do not enter the ranked goal corpus.
  const recipes = readJson<Record<string, Recipe>>(join(root, 'data/family-applications.json'));
  for (const [id, recipe] of Object.entries(recipes)) {
    const family = families.find((f) => f.id === id);
    const target =
      family && targets.get(family.library ?? ('declaration' in family ? family.declaration : ''));
    if (!target?.imports || !family?.statement) {
      throw new Error(`Missing family application target ${id}`);
    }
    family.demonstration = example({
      ...recipe,
      imports: [...recipe.imports, ...target.imports],
      statement: family.statement,
      proof: recipe.proof.replace('@', target.publicRoute.name),
    });
  }
  const exercised = new Set(answers.flatMap((answer) => (answer.checked ? answer.imports : [])));
  for (const card of declarations) {
    if (card.kind === Kind.RATTLE && exercised.has(card.imports[0])) card.checked = true;
  }
  const areas = groupByArea(cards);
  const directory = join(root, 'data/index');
  const bindings = withCompiler(inventory, registry, () => writeAreas(directory, areas));
  const setup = Object.fromEntries(projects.map(({ name, ...config }) => [name, config]));
  // Follow chains once at build time. Keep only aliases of definitions
  // that occur in an indexed statement, including checked applications.
  const origin = (alias: string) => {
    const seen = new Set<string>();
    let name = alias;
    while (Object.hasOwn(reexports, name) && !seen.has(name)) {
      seen.add(name);
      name = reexports[name];
    }
    return name;
  };
  const used = new Set([...cards, ...answers].flatMap((c) => (c.uses ?? c.names).map(origin)));
  const aliases = Object.fromEntries(
    Object.keys(reexports)
      .map((key) => [key, origin(key)])
      .filter(
        ([key, value]) =>
          key !== value && (used.has(value) || key.startsWith('RattleGenerated.Prelude.')),
      ),
  );
  writeFileSync(join(directory, 'reexports.json'), `${JSON.stringify(aliases, null, 2)}\n`);
  writeFileSync(join(directory, 'projects.json'), `${JSON.stringify(setup, null, 2)}\n`);
  writeFileSync(join(directory, 'LEMMAS.md'), markdown(areas));
  const imports = declarations.filter((c) => c.kind === Kind.RATTLE).length;
  console.log(
    declarations.length,
    'upstream lemmas,',
    imports,
    'importable,',
    declarations.length - imports,
    'hidden,',
    families.length,
    'ecosystem families,',
    registry.length,
    'checked registry lemmas,',
    answers.length,
    'checked proof lines',
  );
  return bindings;
}

export function writeAreas(directory: string, areas: [string, Lemma[]][]) {
  const path = join(directory, 'areas.json');
  const previous = existsSync(path) ? Object.keys(readJson<object>(path)) : [];
  mkdirSync(directory, { recursive: true });
  for (const [area, cards] of areas) {
    writeRecords(join(directory, `${area}.jsonl`), cards);
  }
  const manifest = Object.fromEntries(areas.map(([area, cards]) => [area, cards.length]));
  for (const old of previous) {
    if (Object.hasOwn(manifest, old)) continue;
    if (!/^[A-Za-z][\w.-]*$/.test(old) || ['areas', 'counts', 'projects'].includes(old)) {
      throw new Error(`Invalid old area ${old}`);
    }
    rmSync(join(directory, `${old}.jsonl`), { force: true });
  }
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}
