/**
 * Turns the reviewed answers and replacements into cards, and has AnTT check every one of them
 * as the file that users will paste.
 * @module
 */

import { join } from 'node:path';
import {
  type Answer,
  IdPrefix,
  Kind,
  ownerCount,
  type Recipe,
  type Registry,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { fingerprint, signature } from '../../cli/catalog/fingerprint.mts';
import { renamed } from '../../cli/catalog/renames.mts';
import { ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { exampleFile, upstreamSource } from '../../cli/show/output.mts';
import { FamilyStatus, type Queued } from '../harvest/candidates.mts';
import { isPermissive } from '../harvest/licence.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import {
  APPEND_INJ,
  MOVED,
  qualified,
  reviewedId,
  SAME_PARTS,
} from '../harvest/reviewed-families.mts';
import { definitions, readHeads } from '../shared/declarations.mts';
import { checkAnswers } from './check-answers.mts';
import { areaOf } from './index-ecosystem.mts';

type Target = Registry | Upstream;
type PublicTarget = Exclude<Target, { kind: typeof Kind.RATTLE_PRIVATE }>;

const TACTICS = new Set(['grind', 'grind_qf', 'omega', 'simp', 'first_of (omega, grind)']);
const IDENTIFIER = /^[\p{L}_][\p{L}\p{N}_?'!-]*$/u;

/**
 * append_inj measures length in the numbers of std, and the goals that it proves
 * measure it in the native ones. These two lemmas convert between them.
 */
const LENGTH_BRIDGE = ['from native.List use from_ℕ-length', 'from native.Bridge use to_ℕ-from_ℕ'];
const BRIDGED_LENGTH = 'hyp5 (grind (from_ℕ-length, to_ℕ-from_ℕ))';

/** The answers recorded with SAME_PARTS, which has left the library. */
const PROOFS_BY_APPEND_INJ = new Map([
  ['append-same', `append_inj ${BRIDGED_LENGTH}`],
  ['snoc-eq', `grind (append_inj {s₁ = s} {s₂ = t} {t₁ = [ x ]} {t₂ = [ y ]} ${BRIDGED_LENGTH})`],
]);

export function checkedAnswers(
  declarations: Upstream[],
  registry: Registry[],
  library = ROOT,
): Answer[] {
  const targets = new Map([...declarations, ...registry].map((card) => [card.id, card]));
  const replacements = readJson<Record<string, Recipe>>(
    join(ROOT, 'data/review/replacements.json'),
  );
  const cards = [
    ...reviewedAnswers().map((row) => answerCard(row, targets)),
    ...Object.entries(replacements).map(([id, recipe]) => replacementCard(id, recipe, targets)),
  ];

  const standalone = new Map<string, string>();
  const local = new Map<string, string>();
  for (const card of cards) {
    const name = `Q${card.fingerprint}`;
    if (standalone.has(name) || local.has(name)) {
      throw new Error(`Duplicate answer ${card.name}`);
    }
    const modules = card.kind === Kind.RATTLE_LEMMAS ? local : standalone;
    modules.set(name, scratchModule(card));
  }

  assignTacticIds(cards, readJson(join(ROOT, 'public.json')));
  checkAnswers(standalone);
  checkAnswers(local, library);
  return cards;
}

export function answerCard(row: Queued, targets: Map<string, Target>): Answer {
  const { answer, status, source, witnesses, statement, fingerprint, owners } = row;
  const sources = [source, ...witnesses];
  if (
    !answer ||
    !statement ||
    /[\r\n]/.test(statement) ||
    !isPermissive(source.licence) ||
    owners < 2 ||
    owners !== ownerCount(sources)
  ) {
    throw new Error(`Invalid answer evidence for ${fingerprint}`);
  }

  const { imports, parameters, proof, name, target, unfold } = answer;
  const names = [name, ...parameters, ...(unfold === undefined ? [] : [unfold])];
  if (!names.every((word) => IDENTIFIER.test(word))) {
    throw new Error(`Invalid binder or name for ${name}`);
  }

  const goal = target ? imports.slice(0, -1) : imports;
  const mount = upstreamMounts(goal);
  const fact = signature(statement, definitions(goal.join('\n')));
  if (fingerprint !== fact.fingerprint) {
    throw new Error(`Changed goal or definitions for ${name}`);
  }

  const card = {
    id:
      status === FamilyStatus.TACTIC
        ? `${IdPrefix.TACTIC}${name}`
        : `${IdPrefix.ANSWER}${fingerprint}`,
    name,
    area: areaOf(fact.names),
    ...fact,
    rattle: UPSTREAM,
    sources,
    alsoProvedBy: owners,
    checked: true,
    imports,
    parameters,
    proof,
  };
  if (status === FamilyStatus.TACTIC) {
    if (target !== undefined || unfold !== undefined || !TACTICS.has(proof)) {
      throw invalidAnswer(name);
    }
    return { ...card, kind: Kind.TACTIC, mount };
  }
  if (status !== FamilyStatus.UPSTREAM && status !== FamilyStatus.REGISTRY) {
    throw invalidAnswer(name);
  }

  const isLibrary = status === FamilyStatus.REGISTRY;
  const id = target && isLibrary ? reviewedId(target) : target;
  const lemma = id ? targets.get(id) : undefined;
  if (!lemma || lemma.kind === Kind.RATTLE_PRIVATE) throw invalidAnswer(name);

  const current = currentRecipe(answer, lemma);
  // The two proofs by append_inj are written out above and use no library lemma.
  if (target !== SAME_PARTS) {
    const expectedKind = isLibrary ? Kind.RATTLE_LEMMAS : Kind.RATTLE;
    if (lemma.kind !== expectedKind || !isApplication(current, lemma)) {
      throw invalidAnswer(name);
    }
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

function invalidAnswer(name: string): Error {
  return new Error(`Invalid tactic or public application for ${name}`);
}

function upstreamMounts(imports: string[]): Record<string, string> {
  const mount: Record<string, string> = {};
  for (const line of imports) {
    const match = /^from ([\w.]+) use (\S+(?: as \S+)?(?:, \S+(?: as \S+)?)*)$/.exec(line);
    if (!match) throw new Error(`Unexpected goal import: ${line}`);

    const [name, crate, directory] = match[1].split('.');
    const isSpecs = ['core', 'alloc', 'std'].includes(crate) && directory === 'specs';
    if (name === 'std') {
      mount.std = 'antt/lib';
    } else if (name === 'native') {
      mount.native = 'antt/lib/native';
    } else if (name === 'RattleGenerated') {
      mount.RattleGenerated = 'rattle/logic/generated';
    } else if (name === 'Rattle' && isSpecs) {
      mount[`Rattle.${crate}.specs`] = `rattle/library/${crate}/specs`;
    } else if (name !== 'Prim') {
      throw new Error(`Unexpected goal import: ${line}`);
    }
  }

  return mount;
}

/** The recorded proof, rewritten when its lemma has moved since. */
function currentRecipe(recipe: Recipe, lemma: PublicTarget): Recipe {
  const { target, imports, proof, name } = recipe;
  if (!target || (!MOVED.has(target) && !renamed(qualified(target)))) return recipe;

  const [, area, oldName] = qualified(target).split('.');
  const oldImport = `from rattle_lemmas.${area} use ${oldName}`;
  if (imports.at(-1) !== oldImport || proof !== `grind (${oldName})`) {
    throw new Error(`Unexpected historical proof for ${name}`);
  }

  const goal = imports.slice(0, -1);
  if (target === SAME_PARTS) {
    const current = PROOFS_BY_APPEND_INJ.get(name);
    if (!current) throw new Error(`Missing current proof for ${name}`);
    return { ...recipe, imports: [...goal, ...LENGTH_BRIDGE, ...lemma.imports], proof: current };
  }

  return {
    ...recipe,
    imports: [...goal, ...lemma.imports],
    proof: `grind (${lemma.publicRoute.name})`,
  };
}

/** Whether the proof is one step with the lemma and arguments that the recipe declares. */
function isApplication({ imports, proof, parameters }: Recipe, target: PublicTarget): boolean {
  if (imports.at(-1) !== target.imports[0]) return false;

  const prefix = `grind (${target.publicRoute.name}`;
  if (proof === `${prefix})`) return true;
  if (!proof.startsWith(`${prefix} `) || !proof.endsWith(')')) return false;

  const words = proof.slice(prefix.length + 1, -1).split(/[ ()[\]]+/);
  const isPlain = (word: string) => !word || word === '+' || /^\d+$/.test(word);
  return words.every((word) => isPlain(word) || parameters.includes(word));
}

/** The answer that stands in for a private declaration. */
function replacementCard(id: string, recipe: Recipe, targets: Map<string, Target>): Answer {
  const original = targets.get(id);
  if (original?.kind !== Kind.RATTLE_PRIVATE) {
    throw new Error(`Missing private declaration ${id}`);
  }

  const { statement, alsoProvedBy, area, rattle } = original;
  const { name, proof, parameters, imports, target } = recipe;
  const fact = signature(statement, definitions(imports.join('\n')));
  if (original.fingerprint !== fact.fingerprint) {
    throw new Error(`Changed definitions for ${id}`);
  }

  const card = {
    ...fact,
    copiedFrom: id,
    area,
    name,
    proof,
    parameters,
    sources: [upstreamSource(original), ...original.sources],
    alsoProvedBy,
    rattle,
    checked: true,
  };
  if (!target) {
    const mount = upstreamMounts(imports);
    return { ...card, id: `${IdPrefix.TACTIC}${name}`, kind: Kind.TACTIC, imports, mount };
  }

  const targetId = renamed(target)?.new ?? target;
  const lemma = targets.get(targetId);
  if (!lemma || lemma.kind === Kind.RATTLE_PRIVATE) {
    throw new Error(`Missing replacement ${target}`);
  }

  const goal = target === APPEND_INJ ? [...imports, ...LENGTH_BRIDGE] : imports;
  const oldName = target.slice(target.lastIndexOf('.') + 1);
  return {
    ...card,
    id: `${IdPrefix.ANSWER}${fact.fingerprint}`,
    kind: lemma.kind,
    target: targetId,
    proof: proof.replace(oldName, lemma.name),
    imports: [...goal, ...lemma.imports],
    publicRoute: lemma.publicRoute,
    mount: { ...upstreamMounts(goal), ...lemma.mount },
  };
}

export function scratchModule(card: Answer) {
  const text = `${exampleFile(card)}\n`;
  const heads = readHeads(text);
  if (heads.length !== 1 || heads[0].statement !== card.statement) {
    throw new Error(`Changed probe for ${card.name}`);
  }
  return text;
}

/** The parts of `public.json` that record which id belongs to which statement. */
export interface IssuedTactics {
  tactics: Record<string, string>;
  definitions: Record<string, string>;
}

/**
 * public.json doubles as the allocation record. A later review can appear
 * anywhere in the ledger, including before the owner of an unsuffixed id.
 */
export function assignTacticIds(cards: Answer[], issued: IssuedTactics) {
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
    const base = `${IdPrefix.TACTIC}${card.name}`;
    const existing = prior.get(`${base}:${card.fingerprint}`);
    if (existing) {
      card.id = existing;
      continue;
    }

    const suffixed = `${base}~${card.fingerprint.slice(0, 10)}`;
    card.id = names.has(base) ? unusedId(suffixed, used) : base;
    names.add(base);
    used.add(card.id);
  }
}

function unusedId(base: string, used: Set<string>): string {
  let id = base;
  for (let i = 2; used.has(id); i++) {
    id = `${base}-${i}`;
  }
  return id;
}
