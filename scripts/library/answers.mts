import { join } from 'node:path';
import {
  type Answer,
  fingerprint,
  Kind,
  ownerCount,
  type Recipe,
  type Registry,
  signature,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { renamed } from '../../cli/catalog/renames.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { exampleFile, upstreamSource } from '../../cli/show/output.mts';
import { FamilyStatus, type Queued } from '../harvest/candidates.mts';
import { PERMISSIVE } from '../harvest/licence.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import { definitions, harvest } from '../index/declarations.mts';
import { areaOf } from '../index/index-ecosystem.mts';
import { checkAnswers } from './check-answers.mts';

const tactics = new Set(['grind', 'grind_qf', 'omega', 'simp', 'first_of (omega, grind)']);
const identifier = /^[\p{L}_][\p{L}\p{N}_?'!-]*$/u;

function upstreamMounts(imports: string[]) {
  const mount: Record<string, string> = {};
  for (const line of imports) {
    const match = /^from ([\w.]+) use (\S+(?: as \S+)?(?:, \S+(?: as \S+)?)*)$/.exec(line);
    const module = match?.[1] ?? '';
    const [name, crate, directory] = module.split('.');
    if (name === 'std') {
      mount.std = 'antt/lib';
    } else if (name === 'native') {
      mount.native = 'antt/lib/native';
    } else if (name === 'RattleGenerated') {
      mount.RattleGenerated = 'rattle/logic/generated';
    } else if (
      name === 'Rattle' &&
      ['core', 'alloc', 'std'].includes(crate) &&
      directory === 'specs'
    ) {
      mount[`Rattle.${crate}.specs`] = `rattle/library/${crate}/specs`;
    } else if (name !== 'Prim') {
      throw new Error(`Unexpected goal import: ${line}`);
    }
  }
  return mount;
}

function application(recipe: Recipe, target: Registry | Upstream) {
  if (!target.imports || recipe.imports.at(-1) !== target.imports[0]) return false;
  const prefix = `grind (${target.publicRoute.name}`;
  if (recipe.proof === `${prefix})`) return true;
  if (!recipe.proof.startsWith(`${prefix} `) || !recipe.proof.endsWith(')')) return false;
  const args = recipe.proof.slice(prefix.length + 1, -1).split(/[ ()[\]]+/);
  return args.every(
    (arg) => !arg || arg === '+' || /^\d+$/.test(arg) || recipe.parameters.includes(arg),
  );
}

// The review ledger preserves the exact import and proof recorded at discovery.
const moved = new Map([
  ['elem.is_found', 'rattle_lemmas.List.get_or-of-get_elem?'],
  ['elem.at_dropped', 'rattle_lemmas.Elem.get_elem?-drop'],
  ['elem.at_map', 'rattle_lemmas.Elem.get_elem?-map'],
  ['endian.joined_again', 'rattle_lemmas.Endian.of_little_endian-little_endian'],
  ['list.same_parts', 'std.List.append_inj'],
]);

function qualified(id: string) {
  return id.startsWith('rattle_lemmas.')
    ? id
    : `rattle_lemmas.${id[0].toUpperCase()}${id.slice(1)}`;
}

export function reviewedId(id: string) {
  const original = moved.get(id) ?? qualified(id);
  return renamed(original)?.new ?? original;
}

const bridge = ['from native.List use from_ℕ-length', 'from native.Bridge use to_ℕ-from_ℕ'];
function currentRecipe(recipe: Recipe, lemma: Registry | Upstream) {
  const { target, imports, proof, name } = recipe;
  if (!target || (!moved.has(target) && !renamed(qualified(target)))) return recipe;
  const [, area, old] = qualified(target).split('.');
  const module = `rattle_lemmas.${area}`;
  if (imports.at(-1) !== `from ${module} use ${old}` || proof !== `grind (${old})`) {
    throw new Error(`Unexpected historical proof for ${name}`);
  }
  const goal = imports.slice(0, -1);
  if (target === 'list.same_parts') {
    const args = name === 'snoc-eq' ? ' {s₁ = s} {s₂ = t} {t₁ = [ x ]} {t₂ = [ y ]}' : '';
    const parts = `append_inj${args} hyp5 (grind (from_ℕ-length, to_ℕ-from_ℕ))`;
    return {
      ...recipe,
      imports: [...goal, ...bridge, ...lemma.imports!],
      proof: name === 'snoc-eq' ? `grind (${parts})` : parts,
    };
  }
  return {
    ...recipe,
    imports: [...goal, ...lemma.imports!],
    proof: `grind (${lemma.publicRoute!.name})`,
  };
}

export function answerCard(row: Queued, targets: Map<string, Registry | Upstream>): Answer {
  const { answer, status, source, witnesses, statement, fingerprint, owners } = row;
  const sources = [source, ...witnesses];
  if (
    !answer ||
    !statement ||
    /[\r\n]/.test(statement) ||
    !PERMISSIVE.has(source.licence ?? '') ||
    owners < 2 ||
    owners !== ownerCount(sources)
  ) {
    throw new Error(`Invalid answer evidence for ${fingerprint}`);
  }
  const { imports, parameters, proof, name, target, unfold } = answer;
  if (
    !identifier.test(name) ||
    !parameters.every((p) => identifier.test(p)) ||
    (unfold !== undefined && !identifier.test(unfold))
  ) {
    throw new Error(`Invalid binder or name for ${name}`);
  }
  const goal = target ? imports.slice(0, -1) : imports;
  const mount = upstreamMounts(goal);
  const fact = signature(statement, definitions(goal.join('\n')));
  if (fingerprint !== fact.fingerprint) throw new Error(`Changed goal or definitions for ${name}`);
  const card = {
    id: status === FamilyStatus.TACTIC ? `tactic.${name}` : `answer.${fingerprint}`,
    name,
    area: areaOf(fact.names),
    ...fact,
    rattle: UPSTREAM,
    sources,
    also_proved_by: owners,
    checked: true,
    imports,
    parameters,
    proof,
  };
  if (status === FamilyStatus.TACTIC && !target && !unfold && tactics.has(proof)) {
    return { ...card, kind: status, mount };
  }
  const kind = status === FamilyStatus.REGISTRY ? Kind.RATTLE_LEMMAS : Kind.RATTLE;
  const id = target && status === FamilyStatus.REGISTRY ? reviewedId(target) : target;
  const lemma = id ? targets.get(id) : undefined;
  const current = lemma && currentRecipe(answer, lemma);
  if (
    !lemma?.imports ||
    !current ||
    (target !== 'list.same_parts' && (lemma.kind !== kind || !application(current, lemma)))
  ) {
    throw new Error(`Invalid tactic or public application for ${name}`);
  }
  return {
    ...card,
    imports: current.imports,
    proof: current.proof,
    kind: lemma.kind,
    target: lemma.id,
    publicRoute: lemma.publicRoute,
    mount: { ...upstreamMounts(current.imports.slice(0, -1)), ...lemma.mount },
    ...(unfold && { unfold }),
  };
}

export function scratchModule(card: Answer) {
  const text = `${exampleFile(card)}\n`;
  const heads = harvest(text);
  if (heads.length !== 1 || heads[0].statement !== card.statement) {
    throw new Error(`Changed probe for ${card.name}`);
  }
  return text;
}

// public.json doubles as the allocation record. A later review can appear
// anywhere in the ledger, including before the owner of an unsuffixed id.
export function assignTacticIds(
  cards: Answer[],
  issued: { tactics: Record<string, string>; definitions: Record<string, string> },
) {
  const prior = new Map<string, string>();
  const used = new Set(Object.keys(issued.tactics));
  const names = new Set<string>();
  for (const [id, statement] of Object.entries(issued.tactics)) {
    const base = id.split('~')[0];
    names.add(base);
    prior.set(`${base}:${fingerprint(statement, JSON.parse(issued.definitions[id]))}`, id);
  }
  for (const card of cards) {
    if (card.kind !== Kind.TACTIC) continue;
    const base = `tactic.${card.name}`;
    const existing = prior.get(`${base}:${card.fingerprint}`);
    if (existing) {
      card.id = existing;
      continue;
    }
    let id = base;
    if (names.has(base)) {
      const suffix = `${base}~${card.fingerprint.slice(0, 10)}`;
      id = suffix;
      for (let i = 2; used.has(id); i++) id = `${suffix}-${i}`;
    }
    names.add(base);
    used.add(id);
    card.id = id;
  }
}

export function checkedAnswers(declarations: Upstream[], registry: Registry[], library = ROOT) {
  const targets = new Map([...declarations, ...registry].map((card) => [card.id, card]));
  const standalone = new Map<string, string>();
  const local = new Map<string, string>();
  const cards = reviewedAnswers().map((row) => answerCard(row, targets));
  const replacements = readJson<Record<string, Recipe>>(join(ROOT, 'data/replacements.json'));
  for (const [id, recipe] of Object.entries(replacements)) {
    const original = targets.get(id);
    if (original?.kind !== Kind.RATTLE_PRIVATE) {
      throw new Error(`Missing private declaration ${id}`);
    }
    const { statement, also_proved_by, area, rattle } = original;
    const sources = [upstreamSource(original), ...original.sources];
    const fact = signature(statement, definitions(recipe.imports.join('\n')));
    if (original.fingerprint !== fact.fingerprint) throw new Error(`Changed definitions for ${id}`);
    const { name, proof, parameters, target } = recipe;
    const base = {
      ...fact,
      copiedFrom: id,
      area,
      name,
      proof,
      parameters,
      sources,
      also_proved_by,
      rattle,
      checked: true,
    };
    if (!target) {
      const imports = recipe.imports;
      cards.push({
        ...base,
        id: `tactic.${name}`,
        kind: Kind.TACTIC,
        imports,
        mount: upstreamMounts(imports),
      });
    } else {
      const id = renamed(target)?.new ?? target;
      const lemma = targets.get(id);
      if (!lemma?.imports) throw new Error(`Missing replacement ${target}`);
      const goal =
        target === 'std.List.append_inj' ? [...recipe.imports, ...bridge] : recipe.imports;
      cards.push({
        ...base,
        id: `answer.${fact.fingerprint}`,
        kind: lemma.kind,
        target: id,
        proof: proof.replace(target.split('.').at(-1)!, lemma.name),
        imports: [...goal, ...lemma.imports],
        publicRoute: lemma.publicRoute,
        mount: { ...upstreamMounts(goal), ...lemma.mount },
      });
    }
  }
  for (const card of cards) {
    const name = `Q${card.fingerprint}`;
    if (standalone.has(name) || local.has(name)) throw new Error(`Duplicate answer ${card.name}`);
    (card.kind === Kind.RATTLE_LEMMAS ? local : standalone).set(name, scratchModule(card));
  }
  assignTacticIds(cards, readJson(join(ROOT, 'public.json')));
  checkAnswers(standalone, false);
  checkAnswers(local, true, library);
  return cards;
}
